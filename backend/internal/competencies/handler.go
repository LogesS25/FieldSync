package competencies

import (
	"errors"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/fieldsync/backend/internal/auth"
	"github.com/fieldsync/backend/internal/db"
	"github.com/fieldsync/backend/internal/db/sqlcgen"
	"github.com/fieldsync/backend/internal/practicums"
)

type Handler struct{ service *Service }

func NewHandler(service *Service) *Handler { return &Handler{service: service} }

func (h *Handler) RegisterRoutes(r gin.IRouter, secret string) {
	catalog := r.Group("/institutions/:institutionId/competencies", auth.RequireAuth(secret), auth.RequireRole("administrator"))
	catalog.POST("", h.createDefinition)
	catalog.GET("", h.listDefinitions)
	catalog.PATCH("/:id", h.updateDefinition)

	student := auth.RequireRole("student")
	supervisor := auth.RequireRole("agency_supervisor", "faculty_supervisor")
	r.GET("/competencies/mine", auth.RequireAuth(secret), student, h.studentDefinitions)
	demos := r.Group("/competency-demonstrations", auth.RequireAuth(secret))
	demos.POST("", student, h.submit)
	demos.GET("", student, h.listMine)
	demos.GET("/pending", supervisor, h.pending)
	demos.POST("/:id/review", supervisor, h.review)
	demos.POST("/:id/resubmit", student, h.resubmit)
	demos.GET("/:id/history", student, h.history)
}

type definitionInput struct {
	Name        string `json:"name" binding:"required,max=160"`
	Description string `json:"description" binding:"max=2000"`
}

func (h *Handler) createDefinition(c *gin.Context) {
	admin, institution, ok := catalogScope(c)
	if !ok {
		return
	}
	var in definitionInput
	if !bind(c, &in) {
		return
	}
	in.Name = strings.TrimSpace(in.Name)
	if in.Name == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "competency name is required"})
		return
	}
	row, err := h.service.CreateDefinition(c.Request.Context(), sqlcgen.CreateCompetencyParams{
		AdminID: admin, InstitutionID: institution, Name: in.Name, Description: strings.TrimSpace(in.Description),
	})
	writeResult(c, http.StatusCreated, definitionResponse(row), err)
}

func (h *Handler) updateDefinition(c *gin.Context) {
	admin, institution, ok := catalogScope(c)
	if !ok {
		return
	}
	id, ok := routeUUID(c, "id")
	if !ok {
		return
	}
	var in struct {
		Name        *string `json:"name" binding:"omitempty,max=160"`
		Description *string `json:"description" binding:"omitempty,max=2000"`
		Active      *bool   `json:"active"`
	}
	if !bind(c, &in) {
		return
	}
	name, description := optionalText(in.Name), optionalText(in.Description)
	if (name.Valid && name.String == "") || (in.Name == nil && in.Description == nil && in.Active == nil) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "supply at least one field and use a nonblank name"})
		return
	}
	active := pgtype.Bool{}
	if in.Active != nil {
		active = pgtype.Bool{Bool: *in.Active, Valid: true}
	}
	row, err := h.service.UpdateDefinition(c.Request.Context(), sqlcgen.UpdateCompetencyParams{
		ID: id, AdminID: admin, InstitutionID: institution, Name: name, Description: description, Active: active,
	})
	writeResult(c, http.StatusOK, definitionResponse(row), err)
}

func (h *Handler) listDefinitions(c *gin.Context) {
	admin, institution, ok := catalogScope(c)
	if !ok {
		return
	}
	rows, err := h.service.DefinitionsForAdmin(c.Request.Context(), sqlcgen.ListCompetenciesForAdminParams{AdminID: admin, InstitutionID: institution})
	writeResult(c, http.StatusOK, responses(rows, definitionResponse), err)
}

func (h *Handler) studentDefinitions(c *gin.Context) {
	id, ok := actor(c)
	if !ok {
		return
	}
	rows, err := h.service.DefinitionsForStudent(c.Request.Context(), id)
	writeResult(c, http.StatusOK, responses(rows, definitionResponse), err)
}

type demonstrationInput struct {
	DemonstratedOn string `json:"demonstratedOn" binding:"required"`
	Evidence       string `json:"evidence" binding:"max=4000"`
}

func (h *Handler) submit(c *gin.Context) {
	id, ok := actor(c)
	if !ok {
		return
	}
	var in struct {
		demonstrationInput
		CompetencyID string `json:"competencyId" binding:"required,uuid"`
	}
	if !bind(c, &in) {
		return
	}
	competencyID, err := db.ParseUUID(in.CompetencyID)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid competency id"})
		return
	}
	date, ok := bindDate(c, in.DemonstratedOn)
	if !ok {
		return
	}
	row, err := h.service.Submit(c.Request.Context(), sqlcgen.CreateCompetencyDemonstrationParams{
		StudentID: id, CompetencyID: competencyID, DemonstratedOn: date, Evidence: strings.TrimSpace(in.Evidence),
	})
	writeResult(c, http.StatusCreated, demonstrationResponse(row), err)
}

func (h *Handler) listMine(c *gin.Context) {
	id, ok := actor(c)
	if !ok {
		return
	}
	rows, err := h.service.ListForStudent(c.Request.Context(), id)
	writeResult(c, http.StatusOK, responses(rows, demonstrationResponse), err)
}

func (h *Handler) pending(c *gin.Context) {
	id, ok := actor(c)
	if !ok {
		return
	}
	rows, err := h.service.PendingForSupervisor(c.Request.Context(), id)
	writeResult(c, http.StatusOK, responses(rows, demonstrationResponse), err)
}

func (h *Handler) review(c *gin.Context) {
	id, supervisor, ok := recordScope(c)
	if !ok {
		return
	}
	var in struct {
		Decision string `json:"decision" binding:"required,oneof=approved rejected"`
		Revision int32  `json:"revision" binding:"required,min=1"`
		Comment  string `json:"comment" binding:"max=2000"`
	}
	if !bind(c, &in) {
		return
	}
	role, _ := auth.CurrentUserRole(c)
	row, err := h.service.Review(c.Request.Context(), sqlcgen.ReviewCompetencyDemonstrationParams{
		ID: id, SupervisorID: supervisor, Decision: sqlcgen.ReviewDecision(in.Decision), Revision: in.Revision,
	}, role, in.Comment)
	writeResult(c, http.StatusOK, demonstrationResponse(row), err)
}

func (h *Handler) resubmit(c *gin.Context) {
	id, student, ok := recordScope(c)
	if !ok {
		return
	}
	var in struct {
		demonstrationInput
		Revision int32 `json:"revision" binding:"required,min=1"`
	}
	if !bind(c, &in) {
		return
	}
	date, ok := bindDate(c, in.DemonstratedOn)
	if !ok {
		return
	}
	row, err := h.service.Resubmit(c.Request.Context(), sqlcgen.ResubmitCompetencyDemonstrationParams{
		ID: id, StudentID: student, Revision: in.Revision, DemonstratedOn: date, Evidence: strings.TrimSpace(in.Evidence),
	})
	writeResult(c, http.StatusOK, demonstrationResponse(row), err)
}

func (h *Handler) history(c *gin.Context) {
	id, student, ok := recordScope(c)
	if !ok {
		return
	}
	rows, err := h.service.History(c.Request.Context(), id, student)
	writeResult(c, http.StatusOK, responses(rows, func(row sqlcgen.CompetencyRejection) gin.H {
		return gin.H{"revision": row.Revision, "demonstratedOn": db.DateToStringPtr(row.DemonstratedOn),
			"evidence": row.Evidence, "comment": row.Comment, "reviewedAt": row.ReviewedAt}
	}), err)
}

func actor(c *gin.Context) (pgtype.UUID, bool) {
	id, err := auth.CurrentUserID(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": err.Error()})
	}
	return id, err == nil
}

func routeUUID(c *gin.Context, param string) (pgtype.UUID, bool) {
	id, err := db.ParseUUID(c.Param(param))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid record id"})
	}
	return id, err == nil
}

func catalogScope(c *gin.Context) (admin, institution pgtype.UUID, ok bool) {
	admin, ok = actor(c)
	if ok {
		institution, ok = routeUUID(c, "institutionId")
	}
	return
}

func recordScope(c *gin.Context) (record, user pgtype.UUID, ok bool) {
	user, ok = actor(c)
	if ok {
		record, ok = routeUUID(c, "id")
	}
	return
}

func bind(c *gin.Context, input any) bool {
	if err := c.ShouldBindJSON(input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return false
	}
	return true
}

func optionalText(value *string) pgtype.Text {
	if value == nil {
		return pgtype.Text{}
	}
	return pgtype.Text{String: strings.TrimSpace(*value), Valid: true}
}

func bindDate(c *gin.Context, value string) (pgtype.Date, bool) {
	date, err := db.ParseDate(value)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "demonstratedOn must be a valid YYYY-MM-DD date"})
	}
	return date, err == nil
}

func writeResult(c *gin.Context, status int, result any, err error) {
	if err == nil {
		c.JSON(status, result)
		return
	}
	var pgErr *pgconn.PgError
	switch {
	case errors.Is(err, pgx.ErrNoRows):
		c.JSON(http.StatusNotFound, gin.H{"error": "record not found"})
	case errors.Is(err, ErrNotAssigned):
		c.JSON(http.StatusForbidden, gin.H{"error": err.Error()})
	case errors.Is(err, ErrComment), errors.Is(err, ErrUnavailable):
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
	case errors.Is(err, ErrAgencyFirst), errors.Is(err, ErrConflict), errors.Is(err, practicums.ErrNoActivePracticum):
		c.JSON(http.StatusConflict, gin.H{"error": err.Error()})
	case errors.As(err, &pgErr) && pgErr.ConstraintName == "competencies_university_name":
		c.JSON(http.StatusConflict, gin.H{"error": "this university already has a competency with that name"})
	default:
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not complete the competency request"})
	}
}

func definitionResponse(row sqlcgen.Competency) gin.H {
	return gin.H{"id": db.UUIDToString(row.ID), "name": row.Name, "description": row.Description, "active": row.Active}
}

func demonstrationResponse(row sqlcgen.CompetencyDemonstration) gin.H {
	return gin.H{"id": db.UUIDToString(row.ID), "practicumId": db.UUIDToString(row.PracticumID),
		"competencyId": db.UUIDToString(row.CompetencyID), "competencyName": row.CompetencyName,
		"demonstratedOn": db.DateToStringPtr(row.DemonstratedOn), "evidence": row.Evidence,
		"revision": row.Revision, "agencyStatus": row.AgencyStatus, "facultyStatus": row.FacultyStatus,
		"rejectionComment": db.TextToStringPtr(row.RejectionComment)}
}

func responses[T any](rows []T, response func(T) gin.H) []gin.H {
	result := make([]gin.H, len(rows))
	for i, row := range rows {
		result[i] = response(row)
	}
	return result
}
