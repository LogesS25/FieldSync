package readiness

import (
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/fieldsync/backend/internal/auth"
	"github.com/fieldsync/backend/internal/db"
	"github.com/fieldsync/backend/internal/db/sqlcgen"
)

type Handler struct{ service *Service }

func NewHandler(service *Service) *Handler { return &Handler{service: service} }

func (h *Handler) RegisterRoutes(router gin.IRouter, secret string) {
	router.GET("/readiness/me", auth.RequireAuth(secret), auth.RequireRole("student"), h.progress)
	policy := router.Group("/institutions/:institutionId/readiness-policy", auth.RequireAuth(secret), auth.RequireRole("administrator"))
	policy.GET("", h.policy)
	policy.PUT("", h.savePolicy)
	schedule := router.Group("/practicums/:practicumId/scheduled-sessions", auth.RequireAuth(secret), auth.RequireRole("administrator"))
	schedule.GET("", h.schedule)
	schedule.PUT("/:date/:session", h.updateSession)
	schedule.DELETE("/:date/:session", h.updateSession)
}

func (h *Handler) progress(c *gin.Context) {
	actor, err := auth.CurrentUserID(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": err.Error()})
		return
	}
	result, err := h.service.myProgress(c.Request.Context(), actor)
	respond(c, result, err)
}

func (h *Handler) policy(c *gin.Context) {
	admin, id, ok := scope(c, "institutionId")
	if !ok {
		return
	}
	result, err := h.service.queries.GetReadinessPolicy(c.Request.Context(), sqlcgen.GetReadinessPolicyParams{AdminID: admin, InstitutionID: id})
	respond(c, policyResponse(result), err)
}

func (h *Handler) savePolicy(c *gin.Context) {
	admin, id, ok := scope(c, "institutionId")
	if !ok {
		return
	}
	var input struct {
		Attendance   *float64 `json:"minimumAttendancePercent" binding:"omitempty,min=0,max=100"`
		Reports      *int32   `json:"minimumDailyReports" binding:"omitempty,min=0"`
		Competencies *int32   `json:"minimumCompetencies" binding:"omitempty,min=0"`
	}
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	params := sqlcgen.SaveReadinessPolicyParams{AdminID: admin, InstitutionID: id}
	if input.Attendance != nil {
		_ = params.MinimumAttendancePercent.Scan(strconv.FormatFloat(*input.Attendance, 'f', -1, 64))
	}
	if input.Reports != nil {
		params.MinimumDailyReports = pgtype.Int4{Int32: *input.Reports, Valid: true}
	}
	if input.Competencies != nil {
		params.MinimumCompetencies = pgtype.Int4{Int32: *input.Competencies, Valid: true}
	}
	result, err := h.service.queries.SaveReadinessPolicy(c.Request.Context(), params)
	respond(c, policyResponse(result), err)
}

func policyResponse(result sqlcgen.UniversityReadinessPolicy) gin.H {
	return gin.H{"minimumAttendancePercent": result.MinimumAttendancePercent, "minimumDailyReports": result.MinimumDailyReports, "minimumCompetencies": result.MinimumCompetencies}
}

func (h *Handler) schedule(c *gin.Context) {
	admin, id, ok := scope(c, "practicumId")
	if !ok {
		return
	}
	result, err := h.service.queries.GetScheduledSessions(c.Request.Context(), sqlcgen.GetScheduledSessionsParams{AdminID: admin, PracticumID: id})
	respond(c, json.RawMessage(result), err)
}

func (h *Handler) updateSession(c *gin.Context) {
	admin, id, ok := scope(c, "practicumId")
	if !ok {
		return
	}
	date, err := db.ParseDate(c.Param("date"))
	session := sqlcgen.AttendanceSession(c.Param("session"))
	if err != nil || (session != sqlcgen.AttendanceSessionMorning && session != sqlcgen.AttendanceSessionEvening) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "provide a valid date and a morning or evening session"})
		return
	}
	ctx := c.Request.Context()
	params := sqlcgen.SetScheduledSessionParams{AdminID: admin, PracticumID: id, AttendanceDate: date, Session: session}
	if c.Request.Method == http.MethodDelete {
		_, err = h.service.queries.RemoveScheduledSession(ctx, sqlcgen.RemoveScheduledSessionParams{AdminID: admin, PracticumID: id, AttendanceDate: date, Session: session})
	} else {
		_, err = h.service.queries.SetScheduledSession(ctx, params)
	}
	if err != nil {
		respond(c, nil, err)
		return
	}
	c.Status(http.StatusNoContent)
}

func scope(c *gin.Context, param string) (actor, id pgtype.UUID, ok bool) {
	actor, err := auth.CurrentUserID(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": err.Error()})
		return actor, id, false
	}
	id, err = db.ParseUUID(c.Param(param))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid record id"})
	}
	return actor, id, err == nil
}

func respond(c *gin.Context, result any, err error) {
	switch {
	case err == nil:
		c.JSON(http.StatusOK, result)
	case errors.Is(err, pgx.ErrNoRows):
		c.JSON(http.StatusNotFound, gin.H{"error": "practicum or configuration not found"})
	default:
		slog.Error("readiness request failed", "error", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not complete the readiness request"})
	}
}
