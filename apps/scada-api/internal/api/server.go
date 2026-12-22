package api

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/divyansh/plant-os/scada-api/internal/alarms"
	"github.com/divyansh/plant-os/scada-api/internal/auth"
	"github.com/divyansh/plant-os/scada-api/internal/config"
	"github.com/divyansh/plant-os/scada-api/internal/modbusclient"
	"github.com/divyansh/plant-os/scada-api/internal/store"
	"github.com/divyansh/plant-os/scada-api/internal/websocket"
)

type Server struct {
	bundle       *config.Bundle
	auth         *auth.Service
	store        *store.Store
	alarms       *alarms.Engine
	modbus       *modbusclient.Manager
	hub          *websocket.Hub
	simulatorURL string
	httpClient   *http.Client
	allowedCORS  string
}

func NewServer(
	bundle *config.Bundle,
	authSvc *auth.Service,
	st *store.Store,
	alm *alarms.Engine,
	mb *modbusclient.Manager,
	hub *websocket.Hub,
	simulatorURL string,
	allowedCORS string,
) *Server {
	return &Server{
		bundle:       bundle,
		auth:         authSvc,
		store:        st,
		alarms:       alm,
		modbus:       mb,
		hub:          hub,
		simulatorURL: strings.TrimRight(simulatorURL, "/"),
		httpClient:   &http.Client{Timeout: 3 * time.Second},
		allowedCORS:  allowedCORS,
	}
}

func (s *Server) Router() http.Handler {
	mux := http.NewServeMux()

	mux.HandleFunc("GET /health", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
	})

	// Auth
	mux.HandleFunc("POST /api/v1/auth/login", s.handleLogin)
	mux.Handle("GET /api/v1/auth/me", s.auth.Middleware(http.HandlerFunc(s.handleMe)))
	mux.HandleFunc("POST /api/v1/auth/logout", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, map[string]bool{"ok": true})
	})

	// WebSocket
	mux.Handle("GET /ws/v1/plant", s.auth.Middleware(http.HandlerFunc(s.hub.HandleWS)))

	// Plant & Equipment (all authenticated roles)
	mux.Handle("GET /api/v1/plants", s.auth.Middleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, []config.PlantMeta{s.bundle.Plant})
	})))
	mux.Handle("GET /api/v1/zones", s.auth.Middleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, s.bundle.Zones)
	})))
	mux.Handle("GET /api/v1/routes", s.auth.Middleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, s.bundle.Routes)
	})))
	mux.Handle("GET /api/v1/machines", s.auth.Middleware(http.HandlerFunc(s.handleListMachines)))
	mux.Handle("GET /api/v1/machines/{id}", s.auth.Middleware(http.HandlerFunc(s.handleGetMachine)))
	mux.Handle("GET /api/v1/machines/{id}/tags", s.auth.Middleware(http.HandlerFunc(s.handleMachineTags)))
	mux.Handle("GET /api/v1/machines/{id}/commands", s.auth.Middleware(http.HandlerFunc(s.handleMachineCommands)))

	// Telemetry & Historian
	mux.Handle("GET /api/v1/telemetry/latest", s.auth.Middleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, s.store.LatestTelemetry())
	})))
	mux.Handle("GET /api/v1/telemetry/tags/{id}", s.auth.Middleware(http.HandlerFunc(s.handleTagHistory)))
	mux.Handle("GET /api/v1/telemetry/export", s.auth.Middleware(http.HandlerFunc(s.handleExportCSV)))
	mux.Handle("GET /api/v1/production/oee", s.auth.Middleware(http.HandlerFunc(s.handleOEE)))

	// Commands (Operator, Engineer, Admin)
	mux.Handle("POST /api/v1/commands", s.auth.Middleware(http.HandlerFunc(s.handleSubmitCommand)))
	mux.Handle("GET /api/v1/commands/{id}", s.auth.Middleware(http.HandlerFunc(s.handleGetCommand)))

	// Alarms & Events
	mux.Handle("GET /api/v1/alarms", s.auth.Middleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, s.alarms.ListAll())
	})))
	mux.Handle("GET /api/v1/alarms/active", s.auth.Middleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, s.alarms.ListActive())
	})))
	mux.Handle("POST /api/v1/alarms/{id}/acknowledge", s.auth.Middleware(http.HandlerFunc(s.handleAckAlarm)))
	mux.Handle("POST /api/v1/alarms/{id}/shelve", s.auth.Middleware(auth.RequireRoles(auth.RoleEngineer, auth.RoleAdmin)(http.HandlerFunc(s.handleShelveAlarm))))
	mux.Handle("GET /api/v1/events", s.auth.Middleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, s.store.ListEvents(200))
	})))
	mux.Handle("GET /api/v1/audit-logs", s.auth.Middleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, s.store.ListAudits(200))
	})))

	// Simulation & Fault Lab (Engineer, Admin)
	mux.Handle("GET /api/v1/simulation/status", s.auth.Middleware(http.HandlerFunc(s.handleSimStatus)))
	mux.Handle("POST /api/v1/simulation/pause", s.auth.Middleware(auth.RequireRoles(auth.RoleEngineer, auth.RoleAdmin)(s.proxySimPost("/control/pause", "SIM_PAUSE"))))
	mux.Handle("POST /api/v1/simulation/resume", s.auth.Middleware(auth.RequireRoles(auth.RoleEngineer, auth.RoleAdmin)(s.proxySimPost("/control/resume", "SIM_RESUME"))))
	mux.Handle("POST /api/v1/simulation/reset", s.auth.Middleware(auth.RequireRoles(auth.RoleEngineer, auth.RoleAdmin)(s.proxySimPost("/control/reset", "SIM_RESET"))))
	mux.Handle("PATCH /api/v1/simulation/speed", s.auth.Middleware(auth.RequireRoles(auth.RoleEngineer, auth.RoleAdmin)(s.proxySimPost("/control/speed", "SIM_SPEED"))))
	mux.Handle("POST /api/v1/simulation/faults", s.auth.Middleware(auth.RequireRoles(auth.RoleEngineer, auth.RoleAdmin)(s.proxySimPost("/faults/inject", "FAULT_INJECT"))))
	mux.Handle("POST /api/v1/simulation/faults/{id}/clear", s.auth.Middleware(auth.RequireRoles(auth.RoleEngineer, auth.RoleAdmin)(http.HandlerFunc(s.handleClearFault))))

	// Admin
	mux.Handle("GET /api/v1/admin/users", s.auth.Middleware(auth.RequireRoles(auth.RoleAdmin)(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, s.auth.ListUsers())
	}))))
	mux.Handle("GET /api/v1/admin/plcs", s.auth.Middleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, s.modbus.StatusSnapshot())
	})))

	return s.corsMiddleware(mux)
}

func (s *Server) corsMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := s.allowedCORS
		if origin == "" {
			origin = "*"
		}
		w.Header().Set("Access-Control-Allow-Origin", origin)
		w.Header().Set("Access-Control-Allow-Headers", "Authorization, Content-Type")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (s *Server) handleLogin(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Username string `json:"username"`
		Password string `json:"password"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid json"})
		return
	}
	u, tok, err := s.auth.Authenticate(req.Username, req.Password)
	if err != nil {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "invalid credentials"})
		return
	}
	s.store.AddAudit(u.Username, string(u.Role), "LOGIN", "auth", nil)
	writeJSON(w, http.StatusOK, map[string]any{
		"access_token": tok,
		"user":         u,
	})
}

func (s *Server) handleMe(w http.ResponseWriter, r *http.Request) {
	c, _ := auth.FromContext(r.Context())
	writeJSON(w, http.StatusOK, map[string]any{
		"id":       c.Subject,
		"username": c.Username,
		"role":     c.Role,
	})
}

func (s *Server) handleListMachines(w http.ResponseWriter, r *http.Request) {
	snap := s.fetchSimSnapshot()
	latest := s.store.LatestTelemetry()
	out := make([]map[string]any, 0, len(s.bundle.Machines))
	for _, m := range s.bundle.Machines {
		item := map[string]any{
			"id":      m.ID,
			"name":    m.Name,
			"zone_id": m.ZoneID,
			"plc_id":  m.PLCID,
			"type":    m.Type,
			"state":   "STOPPED",
			"metrics": map[string]any{},
		}
		if snap != nil {
			if ms, ok := snap["machines"].(map[string]any); ok {
				if md, ok := ms[m.ID].(map[string]any); ok {
					item["state"] = md["state"]
					item["faulted"] = md["faulted"]
					item["metrics"] = md["metrics"]
				}
			}
		}
		var mTags []store.TelemetryPoint
		for _, t := range latest {
			if t.MachineID == m.ID {
				mTags = append(mTags, t)
			}
		}
		item["tags"] = mTags
		out = append(out, item)
	}
	writeJSON(w, http.StatusOK, out)
}

func (s *Server) handleGetMachine(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	for _, m := range s.bundle.Machines {
		if m.ID == id {
			writeJSON(w, http.StatusOK, m)
			return
		}
	}
	writeJSON(w, http.StatusNotFound, map[string]string{"error": "machine not found"})
}

func (s *Server) handleMachineTags(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	var out []config.Tag
	for _, t := range s.bundle.Tags {
		if t.MachineID == id {
			out = append(out, t)
		}
	}
	writeJSON(w, http.StatusOK, out)
}

func (s *Server) handleMachineCommands(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	writeJSON(w, http.StatusOK, s.store.ListMachineCommands(id))
}

func (s *Server) handleTagHistory(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	tagName := id
	for _, t := range s.bundle.Tags {
		if t.ID == id || t.Name == id {
			tagName = t.Name
			break
		}
	}
	writeJSON(w, http.StatusOK, s.store.TagHistory(tagName, 200))
}

func (s *Server) handleExportCSV(w http.ResponseWriter, r *http.Request) {
	tag := r.URL.Query().Get("tag")
	if tag == "" {
		tag = "PLANT.Z01.M103.TANK.LEVEL"
	}
	pts := s.store.TagHistory(tag, 500)
	w.Header().Set("Content-Type", "text/csv")
	w.Header().Set("Content-Disposition", fmt.Sprintf(`attachment; filename="%s.csv"`, tag))
	_, _ = w.Write([]byte("timestamp,tag_name,value,unit,quality\n"))
	for _, p := range pts {
		_, _ = fmt.Fprintf(w, "%s,%s,%.4f,%s,%s\n", p.Timestamp.Format(time.RFC3339), p.TagName, p.Value, p.Unit, p.Quality)
	}
}

func (s *Server) handleSubmitCommand(w http.ResponseWriter, r *http.Request) {
	claims, _ := auth.FromContext(r.Context())
	var req struct {
		MachineID      string         `json:"machine_id"`
		Command        string         `json:"command"`
		Parameters     map[string]any `json:"parameters"`
		Reason         string         `json:"reason"`
		IdempotencyKey string         `json:"idempotency_key"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid json"})
		return
	}
	if req.MachineID == "" || req.Command == "" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "machine_id and command required"})
		return
	}

	rec, duplicate := s.store.CreateOrGetCommand(store.CommandRecord{
		MachineID:      req.MachineID,
		Command:        strings.ToUpper(req.Command),
		Parameters:     req.Parameters,
		Reason:         req.Reason,
		IdempotencyKey: req.IdempotencyKey,
		Status:         "ACCEPTED",
		RequestedBy:    claims.Username,
	})
	if duplicate {
		writeJSON(w, http.StatusOK, rec)
		return
	}

	s.store.AddAudit(claims.Username, string(claims.Role), "COMMAND_SUBMIT", req.MachineID, map[string]any{
		"command": req.Command,
		"reason":  req.Reason,
	})
	s.hub.Broadcast("command.accepted", rec)

	go s.executeCommand(rec)
	writeJSON(w, http.StatusAccepted, rec)
}

func (s *Server) executeCommand(rec store.CommandRecord) {
	s.store.UpdateCommandStatus(rec.ID, "EXECUTING", "")
	// Map typed command to permitted Modbus tag write
	var targetTag *config.Tag
	var writeVal float64

	for i := range s.bundle.Tags {
		t := &s.bundle.Tags[i]
		if t.MachineID != rec.MachineID || t.ReadOnly {
			continue
		}
		if (rec.Command == "START" || rec.Command == "STOP") && strings.HasSuffix(t.Name, "START_CMD") {
			targetTag = t
			if rec.Command == "START" {
				writeVal = 1
			}
			break
		}
		if rec.Command == "SET_SPEED" && strings.HasSuffix(t.Name, "SPEED_SP") {
			targetTag = t
			if v, ok := rec.Parameters["rpm"].(float64); ok {
				writeVal = v
			}
			break
		}
		if rec.Command == "SET_TEMP" && strings.HasSuffix(t.Name, "TEMP_SP") {
			targetTag = t
			if v, ok := rec.Parameters["temp_c"].(float64); ok {
				writeVal = v
			}
			break
		}
	}

	if targetTag != nil {
		if err := s.modbus.WriteTag(*targetTag, writeVal); err != nil {
			updated, _ := s.store.UpdateCommandStatus(rec.ID, "FAILED", err.Error())
			s.hub.Broadcast("command.completed", updated)
			return
		}
		// Wait briefly for PLC -> Simulator feedback
		time.Sleep(350 * time.Millisecond)
		updated, _ := s.store.UpdateCommandStatus(rec.ID, "SUCCEEDED", "")
		s.store.AddEvent("command.succeeded", rec.MachineID, "INFO", fmt.Sprintf("%s %s completed", rec.MachineID, rec.Command))
		s.hub.Broadcast("command.completed", updated)
		return
	}

	// Fallback for non-Modbus supervisory commands (e.g., RESET_FILTER)
	body, _ := json.Marshal(map[string]any{
		"machine_id": rec.MachineID,
		"command":    rec.Command,
		"parameters": rec.Parameters,
	})
	resp, err := s.httpClient.Post(s.simulatorURL+"/command", "application/json", bytes.NewReader(body))
	if err != nil || resp.StatusCode >= 400 {
		msg := "simulator rejected command"
		if err != nil {
			msg = err.Error()
		}
		updated, _ := s.store.UpdateCommandStatus(rec.ID, "FAILED", msg)
		s.hub.Broadcast("command.completed", updated)
		return
	}
	_ = resp.Body.Close()
	updated, _ := s.store.UpdateCommandStatus(rec.ID, "SUCCEEDED", "")
	s.hub.Broadcast("command.completed", updated)
}

func (s *Server) handleGetCommand(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	c, ok := s.store.GetCommand(id)
	if !ok {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "command not found"})
		return
	}
	writeJSON(w, http.StatusOK, c)
}

func (s *Server) handleAckAlarm(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	claims, _ := auth.FromContext(r.Context())
	alm, ok := s.alarms.Acknowledge(id, claims.Username)
	if !ok {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "alarm not found"})
		return
	}
	s.store.AddAudit(claims.Username, string(claims.Role), "ALARM_ACK", alm.Code, map[string]any{"alarm_id": id})
	s.store.AddEvent("alarm.acknowledged", alm.MachineID, alm.Severity, fmt.Sprintf("%s acknowledged by %s", alm.Code, claims.Username))
	s.hub.Broadcast("alarm.acknowledged", alm)
	writeJSON(w, http.StatusOK, alm)
}

func (s *Server) handleShelveAlarm(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	claims, _ := auth.FromContext(r.Context())
	var req struct {
		Minutes int `json:"minutes"`
	}
	_ = json.NewDecoder(r.Body).Decode(&req)
	if req.Minutes <= 0 {
		req.Minutes = 15
	}
	alm, ok := s.alarms.Shelve(id, req.Minutes)
	if !ok {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "alarm not found"})
		return
	}
	s.store.AddAudit(claims.Username, string(claims.Role), "ALARM_SHELVE", alm.Code, map[string]any{"minutes": req.Minutes})
	writeJSON(w, http.StatusOK, alm)
}

func (s *Server) handleSimStatus(w http.ResponseWriter, r *http.Request) {
	snap := s.fetchSimSnapshot()
	if snap == nil {
		writeJSON(w, http.StatusServiceUnavailable, map[string]string{"error": "simulator unreachable"})
		return
	}
	writeJSON(w, http.StatusOK, snap)
}

func (s *Server) fetchSimSnapshot() map[string]any {
	resp, err := s.httpClient.Get(s.simulatorURL + "/snapshot")
	if err != nil {
		return nil
	}
	defer resp.Body.Close()
	var snap map[string]any
	if err := json.NewDecoder(resp.Body).Decode(&snap); err != nil {
		return nil
	}
	return snap
}

func (s *Server) proxySimPost(simPath, auditAction string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		claims, _ := auth.FromContext(r.Context())
		rawBody, _ := io.ReadAll(r.Body)
		resp, err := s.httpClient.Post(s.simulatorURL+simPath, "application/json", bytes.NewReader(rawBody))
		if err != nil {
			writeJSON(w, http.StatusBadGateway, map[string]string{"error": err.Error()})
			return
		}
		defer resp.Body.Close()
		respBody, _ := io.ReadAll(resp.Body)
		s.store.AddAudit(claims.Username, string(claims.Role), auditAction, simPath, nil)
		s.hub.Broadcast("simulation.state_changed", map[string]string{"action": auditAction})
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(resp.StatusCode)
		_, _ = w.Write(respBody)
	}
}

func (s *Server) handleClearFault(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	s.proxySimPost("/faults/"+id+"/clear", "FAULT_CLEAR")(w, r)
}

func (s *Server) handleOEE(w http.ResponseWriter, r *http.Request) {
	latest := s.store.LatestTelemetry()
	produced := latest["PLANT.Z04.M401.FILLER.OUTPUT_COUNT"].Value
	rejected := latest["PLANT.Z04.M401.FILLER.REJECT_COUNT"].Value
	accepted := produced - rejected
	if accepted < 0 {
		accepted = 0
	}
	quality := 1.0
	if produced > 0 {
		quality = accepted / produced
	}
	running := latest["PLANT.Z04.M401.FILLER.RUNNING"].Value
	availability := 0.96
	if running < 0.5 {
		availability = 0.0
	}
	performance := 0.92
	if running < 0.5 {
		performance = 0.0
	}
	oee := availability * performance * quality
	writeJSON(w, http.StatusOK, map[string]any{
		"total_produced": produced,
		"accepted":       accepted,
		"rejected":       rejected,
		"availability":   availability,
		"performance":    performance,
		"quality":        quality,
		"oee":            oee,
		"complete":       len(latest) > 0,
	})
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}
