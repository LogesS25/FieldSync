package attendance

import (
	"errors"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/fieldsync/backend/internal/auth"
	"github.com/fieldsync/backend/internal/db"
	"github.com/fieldsync/backend/internal/db/sqlcgen"
	"github.com/fieldsync/backend/internal/practicums"
)

type Handler struct {
	service *Service
}

func NewHandler(service *Service) *Handler {
	return &Handler{service: service}
}

func (h *Handler) RegisterRoutes(r gin.IRouter, jwtSecret string) {
	r.POST("/attendance", auth.RequireAuth(jwtSecret), auth.RequireRole("student"), h.create)
	r.POST("/attendance/:id/resubmit", auth.RequireAuth(jwtSecret), auth.RequireRole("student"), h.resubmit)
	r.GET("/attendance", auth.RequireAuth(jwtSecret), auth.RequireRole("student"), h.list)
	r.GET("/attendance/pending", auth.RequireAuth(jwtSecret), auth.RequireRole("faculty_supervisor", "agency_supervisor"), h.listPending)
	r.POST("/attendance/:id/agency-review", auth.RequireAuth(jwtSecret), auth.RequireRole("agency_supervisor"), h.agencyReview)
	r.POST("/attendance/:id/faculty-review", auth.RequireAuth(jwtSecret), auth.RequireRole("faculty_supervisor"), h.facultyReview)
}

type createRequest struct {
	AttendanceDate string     `json:"attendanceDate" binding:"required"`
	Session        string     `json:"session" binding:"required,oneof=morning evening"`
	SignedInAt     *time.Time `json:"signedInAt"`
	SignedOutAt    *time.Time `json:"signedOutAt"`
	Hours          *float64   `json:"hours" binding:"omitempty,gte=0.01,lte=24"`
}

func (h *Handler) create(c *gin.Context) {
	in, err := bindAttendance(c, false)
	if err != nil {
		return
	}

	record, err := h.service.Create(c.Request.Context(), in.CreateInput)
	if err != nil {
		respondServiceError(c, err)
		return
	}

	c.JSON(http.StatusCreated, toResponse(record))
}

type submission struct {
	CreateInput
	Revision int32
}

func bindAttendance(c *gin.Context, resubmitting bool) (submission, error) {
	var req struct {
		createRequest
		Revision int32 `json:"revision" binding:"omitempty,min=1"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return submission{}, err
	}
	if resubmitting && req.Revision == 0 {
		err := errors.New("revision is required")
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return submission{}, err
	}

	attendanceDate, err := db.ParseDate(req.AttendanceDate)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "attendanceDate must be YYYY-MM-DD"})
		return submission{}, err
	}

	studentID, err := auth.CurrentUserID(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": err.Error()})
		return submission{}, err
	}

	return submission{Revision: req.Revision, CreateInput: CreateInput{
		StudentID:      studentID,
		AttendanceDate: attendanceDate,
		Session:        sqlcgen.AttendanceSession(req.Session),
		Hours:          req.Hours,
		SignedInAt:     req.SignedInAt, SignedOutAt: req.SignedOutAt,
	}}, nil
}

func (h *Handler) resubmit(c *gin.Context) {
	recordID, err := db.ParseUUID(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid record id"})
		return
	}
	in, err := bindAttendance(c, true)
	if err != nil {
		return
	}
	record, err := h.service.Resubmit(c.Request.Context(), recordID, in.Revision, in.CreateInput)
	if err != nil {
		respondServiceError(c, err)
		return
	}
	c.JSON(http.StatusOK, toResponse(record))
}

func (h *Handler) list(c *gin.Context) {
	studentID, err := auth.CurrentUserID(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": err.Error()})
		return
	}

	records, err := h.service.ListForStudent(c.Request.Context(), studentID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not list attendance"})
		return
	}

	response := make([]gin.H, len(records))
	for i, record := range records {
		response[i] = toResponse(record)
	}
	c.JSON(http.StatusOK, response)
}

func (h *Handler) listPending(c *gin.Context) {
	supervisorID, err := auth.CurrentUserID(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": err.Error()})
		return
	}

	records, err := h.service.ListPendingForSupervisor(c.Request.Context(), supervisorID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not list pending attendance"})
		return
	}

	response := make([]gin.H, len(records))
	for i, record := range records {
		response[i] = toResponse(record)
	}
	c.JSON(http.StatusOK, response)
}

type reviewRequest struct {
	Decision string `json:"decision" binding:"required,oneof=approved rejected"`
	Comment  string `json:"comment" binding:"max=2000"`
	Revision int32  `json:"revision" binding:"omitempty,min=1"`
}

func (r reviewRequest) input() ReviewInput {
	if r.Revision == 0 {
		r.Revision = 1
	}
	return ReviewInput{Approve: r.Decision == "approved", Comment: r.Comment, Revision: r.Revision}
}

func (h *Handler) agencyReview(c *gin.Context) {
	var req reviewRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	recordID, err := db.ParseUUID(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid record id"})
		return
	}
	supervisorID, err := auth.CurrentUserID(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": err.Error()})
		return
	}

	record, err := h.service.AgencyReview(c.Request.Context(), recordID, supervisorID, req.input())
	if err != nil {
		respondServiceError(c, err)
		return
	}
	c.JSON(http.StatusOK, toResponse(record))
}

func (h *Handler) facultyReview(c *gin.Context) {
	var req reviewRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	recordID, err := db.ParseUUID(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid record id"})
		return
	}
	supervisorID, err := auth.CurrentUserID(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": err.Error()})
		return
	}

	record, err := h.service.FacultyReview(c.Request.Context(), recordID, supervisorID, req.input())
	if err != nil {
		respondServiceError(c, err)
		return
	}
	c.JSON(http.StatusOK, toResponse(record))
}

func respondServiceError(c *gin.Context, err error) {
	var pgErr *pgconn.PgError
	switch {
	case errors.Is(err, ErrRecordNotFound):
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
	case errors.Is(err, ErrNotAssignedSupervisor), errors.Is(err, ErrNotYourRecord):
		c.JSON(http.StatusForbidden, gin.H{"error": err.Error()})
	case errors.Is(err, ErrAgencyReviewFirst), errors.Is(err, ErrAlreadyReviewedByRole),
		errors.Is(err, ErrNotRejected), errors.Is(err, ErrRevisionChanged),
		errors.Is(err, practicums.ErrNoActivePracticum):
		c.JSON(http.StatusConflict, gin.H{"error": err.Error()})
	case errors.Is(err, ErrCorrectionRequired), errors.Is(err, ErrInvalidTimestamps):
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
	case errors.As(err, &pgErr) && pgErr.ConstraintName == "attendance_records_student_date_session_key":
		c.JSON(http.StatusConflict, gin.H{"error": "attendance already recorded for that date and session"})
	default:
		c.JSON(http.StatusInternalServerError, gin.H{"error": "an unexpected error occurred"})
	}
}

func toResponse(record sqlcgen.AttendanceRecord) gin.H {
	var hours *float64
	if record.HoursLogged.Valid {
		h := db.NumericToFloat64(record.HoursLogged)
		hours = &h
	}
	return gin.H{
		"id":               db.UUIDToString(record.ID),
		"practicumId":      db.UUIDToString(record.PracticumID),
		"attendanceDate":   db.DateToStringPtr(record.AttendanceDate),
		"session":          record.Session,
		"hours":            hours,
		"signedInAt":       utcTimestamp(record.SignedInAt),
		"signedOutAt":      utcTimestamp(record.SignedOutAt),
		"agencyStatus":     record.AgencyStatus,
		"facultyStatus":    record.FacultyStatus,
		"revision":         record.Revision,
		"rejectionComment": db.TextToStringPtr(record.RejectionComment),
	}
}

func utcTimestamp(timestamp pgtype.Timestamptz) *time.Time {
	if !timestamp.Valid {
		return nil
	}
	value := timestamp.Time.UTC()
	return &value
}
