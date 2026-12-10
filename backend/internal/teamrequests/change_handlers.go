package teamrequests

import (
	"errors"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"

	"github.com/fieldsync/backend/internal/auth"
	"github.com/fieldsync/backend/internal/db"
	"github.com/fieldsync/backend/internal/db/sqlcgen"
	"github.com/fieldsync/backend/internal/practicums"
)

type assignmentChangeInput struct {
	AgencyID           string `json:"agencyId" binding:"required,uuid"`
	FacultyID          string `json:"facultySupervisorId" binding:"required,uuid"`
	AgencySupervisorID string `json:"agencySupervisorId" binding:"required,uuid"`
	Reason             string `json:"reason" binding:"required,max=2000"`
}

func (h *Handler) requestAssignmentChange(c *gin.Context) {
	var req assignmentChangeInput
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	reason := strings.TrimSpace(req.Reason)
	if reason == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "describe the assignment change"})
		return
	}

	studentID, err := auth.CurrentUserID(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": err.Error()})
		return
	}
	agencyID, agencyErr := db.ParseUUID(req.AgencyID)
	facultyID, facultyErr := db.ParseUUID(req.FacultyID)
	supervisorID, supervisorErr := db.ParseUUID(req.AgencySupervisorID)
	if err := errors.Join(agencyErr, facultyErr, supervisorErr); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid assignment selection"})
		return
	}
	request, err := h.service.RequestAssignmentChange(c.Request.Context(), CreateRequestInput{
		StudentID: studentID, AgencyID: agencyID, FacultySupervisorID: facultyID, AgencySupervisorID: supervisorID,
	}, reason)
	if err != nil {
		respondChangeError(c, err)
		return
	}
	c.JSON(http.StatusCreated, assignmentChangeResponse(request))
}

func (h *Handler) listStudentAssignmentChanges(c *gin.Context) {
	id, err := auth.CurrentUserID(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": err.Error()})
		return
	}
	rows, err := h.service.StudentAssignmentChanges(c.Request.Context(), id)
	writeAssignmentChanges(c, rows, err)
}

func (h *Handler) listPendingAssignmentChanges(c *gin.Context) {
	id, err := auth.CurrentUserID(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": err.Error()})
		return
	}
	rows, err := h.service.PendingAssignmentChanges(c.Request.Context(), id)
	writeAssignmentChanges(c, rows, err)
}

func (h *Handler) reviewAssignmentChange(c *gin.Context) {
	var req struct {
		Decision string `json:"decision" binding:"required,oneof=approved rejected"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	id, err := db.ParseUUID(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid assignment change id"})
		return
	}
	adminID, err := auth.CurrentUserID(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": err.Error()})
		return
	}
	request, err := h.service.ReviewAssignmentChange(c.Request.Context(), id, adminID, sqlcgen.ReviewDecision(req.Decision))
	if err != nil {
		respondChangeError(c, err)
		return
	}
	c.JSON(http.StatusOK, assignmentChangeResponse(request))
}

func respondChangeError(c *gin.Context, err error) {
	switch {
	case errors.Is(err, ErrChangeNotFound):
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
	case errors.Is(err, ErrPendingChange), errors.Is(err, ErrChangeClosed), errors.Is(err, ErrUnchangedTeam), errors.Is(err, practicums.ErrNoActivePracticum):
		c.JSON(http.StatusConflict, gin.H{"error": err.Error()})
	default:
		respondServiceError(c, err)
	}
}

func writeAssignmentChanges(c *gin.Context, rows []sqlcgen.AssignmentChangeRequest, err error) {
	if err != nil {
		respondChangeError(c, err)
		return
	}
	response := make([]gin.H, len(rows))
	for i, row := range rows {
		response[i] = assignmentChangeResponse(row)
	}
	c.JSON(http.StatusOK, response)
}

func assignmentChangeResponse(row sqlcgen.AssignmentChangeRequest) gin.H {
	return gin.H{
		"id": db.UUIDToString(row.ID), "practicumId": db.UUIDToString(row.PracticumID),
		"agencyId": db.UUIDToString(row.AgencyID), "facultySupervisorId": db.UUIDToString(row.FacultySupervisorID),
		"agencySupervisorId": db.UUIDToString(row.AgencySupervisorID), "reason": row.Reason, "status": row.Status,
		"previousAgencyId": db.UUIDToStringPtr(row.PreviousAgencyID), "previousFacultySupervisorId": db.UUIDToStringPtr(row.PreviousFacultySupervisorID),
		"previousAgencySupervisorId": db.UUIDToStringPtr(row.PreviousAgencySupervisorID),
		"reviewedBy":                 db.UUIDToStringPtr(row.ReviewedBy), "reviewedAt": row.ReviewedAt, "createdAt": row.CreatedAt,
	}
}
