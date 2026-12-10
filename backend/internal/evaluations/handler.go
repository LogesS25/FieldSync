package evaluations

import (
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"slices"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/fieldsync/backend/internal/auth"
	"github.com/fieldsync/backend/internal/db"
	"github.com/fieldsync/backend/internal/db/sqlcgen"
)

type Handler struct{ service *Service }

func NewHandler(service *Service) *Handler { return &Handler{service: service} }

func (h *Handler) RegisterRoutes(router gin.IRouter, secret string) {
	policy := router.Group("/institutions/:institutionId/evaluation-policy", auth.RequireAuth(secret), auth.RequireRole("administrator"))
	policy.GET("", h.getPolicy)
	policy.PUT("", h.savePolicy)
	router.GET("/evaluations/me/:stage", auth.RequireAuth(secret), auth.RequireRole("student"), h.myStage)
	assigned := router.Group("/practicums/:practicumId/evaluations/:stage", auth.RequireAuth(secret), auth.RequireRole("agency_supervisor", "faculty_supervisor"))
	assigned.GET("", h.getStage)
	assigned.POST("/marks", h.recordMark)
}

type policyInput struct {
	InterimAfterDays *int32   `json:"interimAfterDays" binding:"required,min=0,max=36500"`
	MinimumScore     *float64 `json:"minimumScore" binding:"required"`
	MaximumScore     *float64 `json:"maximumScore" binding:"required"`
	AgencyWeight     *float64 `json:"agencyWeight" binding:"required,min=0,max=100"`
	FacultyWeight    *float64 `json:"facultyWeight" binding:"required,min=0,max=100"`
	EvidenceTypes    []string `json:"evidenceTypes" binding:"omitempty,max=50,dive,max=160"`
}

var standardEvidence = []string{
	"Daily report", "Client assessment record", "Supervisor observation", "Intervention report", "Intervention plan",
}

func (h *Handler) savePolicy(c *gin.Context) {
	admin, institution, ok := pathScope(c, "institutionId")
	if !ok {
		return
	}
	var input policyInput
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if *input.MinimumScore >= *input.MaximumScore {
		c.JSON(http.StatusBadRequest, gin.H{"error": "the minimum score must be lower than the maximum score"})
		return
	}
	types := cleanTypes(input.EvidenceTypes)
	if input.EvidenceTypes == nil {
		types = standardEvidence
	}
	if len(types) == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "provide at least one supporting evidence type"})
		return
	}
	result, err := h.service.SavePolicy(c.Request.Context(), sqlcgen.SaveEvaluationPolicyParams{
		AdminID: admin, InstitutionID: institution, InterimAfterDays: *input.InterimAfterDays,
		MinimumScore: numeric(*input.MinimumScore), MaximumScore: numeric(*input.MaximumScore),
		AgencyWeight: numeric(*input.AgencyWeight), FacultyWeight: numeric(*input.FacultyWeight), EvidenceTypes: types,
	})
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, policyResponse(result))
}

func (h *Handler) getPolicy(c *gin.Context) {
	admin, institution, ok := pathScope(c, "institutionId")
	if !ok {
		return
	}
	result, err := h.service.Policy(c.Request.Context(), sqlcgen.GetEvaluationPolicyParams{AdminID: admin, InstitutionID: institution})
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, policyResponse(result))
}

func (h *Handler) myStage(c *gin.Context) {
	student, err := auth.CurrentUserID(c)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": err.Error()})
		return
	}
	stage, ok := parseStage(c)
	if !ok {
		return
	}
	row, err := h.service.MyStage(c.Request.Context(), student, stage)
	writeStage(c, row, err)
}

func (h *Handler) getStage(c *gin.Context) {
	actor, practicum, ok := pathScope(c, "practicumId")
	if !ok {
		return
	}
	stage, ok := parseStage(c)
	if !ok {
		return
	}
	row, err := h.service.Stage(c.Request.Context(), sqlcgen.GetEvaluationStageParams{ActorID: actor, PracticumID: practicum, Stage: stage})
	writeStage(c, row, err)
}

func (h *Handler) recordMark(c *gin.Context) {
	actor, practicum, ok := pathScope(c, "practicumId")
	if !ok {
		return
	}
	stage, ok := parseStage(c)
	if !ok {
		return
	}
	var input struct {
		CompetencyID  string   `json:"competencyId" binding:"required,uuid"`
		Score         *float64 `json:"score" binding:"required"`
		Feedback      string   `json:"feedback" binding:"required,max=4000"`
		EvidenceTypes []string `json:"evidenceTypes" binding:"omitempty,max=50,dive,max=160"`
	}
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	id, err := db.ParseUUID(input.CompetencyID)
	feedback, types := strings.TrimSpace(input.Feedback), cleanTypes(input.EvidenceTypes)
	if err != nil || feedback == "" || (stage == sqlcgen.EvaluationStageFinal && len(types) == 0) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "provide a competency, narrative feedback, and supporting evidence for final assessment"})
		return
	}
	if err := h.service.RecordMark(c.Request.Context(), sqlcgen.RecordEvaluationMarkParams{
		PracticumID: practicum, SupervisorID: actor, Stage: stage, CompetencyID: id,
		Score: numeric(*input.Score), Feedback: feedback, EvidenceTypes: types,
	}); err != nil {
		respondError(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}

func pathScope(c *gin.Context, param string) (actor, id pgtype.UUID, ok bool) {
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

func parseStage(c *gin.Context) (sqlcgen.EvaluationStage, bool) {
	stage := sqlcgen.EvaluationStage(c.Param("stage"))
	if stage != sqlcgen.EvaluationStageInterim && stage != sqlcgen.EvaluationStageFinal {
		c.JSON(http.StatusBadRequest, gin.H{"error": "stage must be interim or final"})
		return stage, false
	}
	return stage, true
}

func numeric(value float64) pgtype.Numeric {
	// JSON has already validated the finite number.
	var number pgtype.Numeric
	_ = number.Scan(strconv.FormatFloat(value, 'f', -1, 64))
	return number
}

func cleanTypes(values []string) []string {
	types := make([]string, 0, len(values))
	for _, value := range values {
		value = strings.TrimSpace(value)
		if value != "" && !slices.Contains(types, value) {
			types = append(types, value)
		}
	}
	return types
}

func writeStage(c *gin.Context, stage sqlcgen.GetEvaluationStageRow, err error) {
	if err != nil {
		respondError(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"availability": stage.Availability, "opensOn": db.DateToStringPtr(stage.OpensOn),
		"minimumScore": stage.MinimumScore, "maximumScore": stage.MaximumScore,
		"agencyWeight": stage.AgencyWeight, "facultyWeight": stage.FacultyWeight,
		"evidenceTypes": stage.EvidenceTypes, "criteria": json.RawMessage(stage.Criteria),
	})
}

func policyResponse(policy sqlcgen.UniversityEvaluationPolicy) gin.H {
	return gin.H{
		"interimAfterDays": policy.InterimAfterDays, "minimumScore": policy.MinimumScore,
		"maximumScore": policy.MaximumScore, "agencyWeight": policy.AgencyWeight,
		"facultyWeight": policy.FacultyWeight, "evidenceTypes": policy.EvidenceTypes,
	}
}

func respondError(c *gin.Context, err error) {
	var pgErr *pgconn.PgError
	switch {
	case errors.Is(err, pgx.ErrNoRows):
		c.JSON(http.StatusNotFound, gin.H{"error": "evaluation or configuration not found"})
	case errors.Is(err, ErrMarkUnavailable):
		c.JSON(http.StatusConflict, gin.H{"error": err.Error()})
	case errors.As(err, &pgErr) && pgErr.Code == "23514":
		c.JSON(http.StatusBadRequest, gin.H{"error": "agency and faculty weights must add up to 100"})
	default:
		slog.Error("evaluation request failed", "error", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not complete the evaluation request"})
	}
}
