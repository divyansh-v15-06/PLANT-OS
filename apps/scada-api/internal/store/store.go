package store

import (
	"context"
	"encoding/json"
	"fmt"
	"sync"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

type TelemetryPoint struct {
	TagID     string    `json:"tag_id"`
	TagName   string    `json:"tag_name"`
	MachineID string    `json:"machine_id"`
	Value     float64   `json:"value"`
	Unit      string    `json:"unit"`
	Quality   string    `json:"quality"`
	Timestamp time.Time `json:"timestamp"`
}

type EventRecord struct {
	ID        string    `json:"id"`
	EventType string    `json:"event_type"`
	MachineID string    `json:"machine_id,omitempty"`
	Severity  string    `json:"severity"`
	Message   string    `json:"message"`
	CreatedAt time.Time `json:"created_at"`
}

type AuditRecord struct {
	ID        string         `json:"id"`
	Username  string         `json:"username"`
	Role      string         `json:"role"`
	Action    string         `json:"action"`
	Resource  string         `json:"resource"`
	Details   map[string]any `json:"details,omitempty"`
	CreatedAt time.Time      `json:"created_at"`
}

type CommandRecord struct {
	ID             string         `json:"command_id"`
	MachineID      string         `json:"machine_id"`
	Command        string         `json:"command"`
	Parameters     map[string]any `json:"parameters"`
	Reason         string         `json:"reason"`
	IdempotencyKey string         `json:"idempotency_key"`
	Status         string         `json:"status"`
	RequestedBy    string         `json:"requested_by"`
	ErrorMessage   string         `json:"error_message,omitempty"`
	CreatedAt      time.Time      `json:"created_at"`
	CompletedAt    *time.Time     `json:"completed_at,omitempty"`
}

type Store struct {
	mu          sync.RWMutex
	db          *pgxpool.Pool
	latest      map[string]TelemetryPoint
	history     map[string][]TelemetryPoint
	events      []EventRecord
	audits      []AuditRecord
	commands    map[string]*CommandRecord
	idemIndex   map[string]string
	seq         int
}

func NewStore(ctx context.Context, databaseURL string) *Store {
	s := &Store{
		latest:    make(map[string]TelemetryPoint),
		history:   make(map[string][]TelemetryPoint),
		commands:  make(map[string]*CommandRecord),
		idemIndex: make(map[string]string),
	}
	if databaseURL != "" {
		pool, err := pgxpool.New(ctx, databaseURL)
		if err == nil {
			if err := pool.Ping(ctx); err == nil {
				s.db = pool
			} else {
				pool.Close()
			}
		}
	}
	return s
}

func (s *Store) Close() {
	if s.db != nil {
		s.db.Close()
	}
}

func (s *Store) RecordTelemetry(pts []TelemetryPoint, persistHistorian bool) {
	s.mu.Lock()
	for _, p := range pts {
		s.latest[p.TagName] = p
		if persistHistorian {
			hist := append(s.history[p.TagName], p)
			if len(hist) > 1000 {
				hist = hist[len(hist)-1000:]
			}
			s.history[p.TagName] = hist
		}
	}
	s.mu.Unlock()

	if persistHistorian && s.db != nil {
		go func(batch []TelemetryPoint) {
			ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
			defer cancel()
			for _, p := range batch {
				_, _ = s.db.Exec(ctx,
					`INSERT INTO telemetry (tag_id, value, unit, quality, sim_timestamp) VALUES ($1, $2, $3, $4, $5)`,
					p.TagID, p.Value, p.Unit, p.Quality, p.Timestamp,
				)
			}
		}(pts)
	}
}

func (s *Store) LatestTelemetry() map[string]TelemetryPoint {
	s.mu.RLock()
	defer s.mu.RUnlock()
	out := make(map[string]TelemetryPoint, len(s.latest))
	for k, v := range s.latest {
		out[k] = v
	}
	return out
}

func (s *Store) TagHistory(tagName string, limit int) []TelemetryPoint {
	s.mu.RLock()
	defer s.mu.RUnlock()
	h := s.history[tagName]
	if limit > 0 && len(h) > limit {
		return append([]TelemetryPoint(nil), h[len(h)-limit:]...)
	}
	return append([]TelemetryPoint(nil), h...)
}

func (s *Store) AddEvent(eventType, machineID, severity, message string) EventRecord {
	s.mu.Lock()
	s.seq++
	ev := EventRecord{
		ID:        fmt.Sprintf("evt_%05d", s.seq),
		EventType: eventType,
		MachineID: machineID,
		Severity:  severity,
		Message:   message,
		CreatedAt: time.Now().UTC(),
	}
	s.events = append(s.events, ev)
	if len(s.events) > 500 {
		s.events = s.events[len(s.events)-500:]
	}
	s.mu.Unlock()

	if s.db != nil {
		go func(e EventRecord) {
			ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
			defer cancel()
			_, _ = s.db.Exec(ctx,
				`INSERT INTO events (event_type, machine_id, severity, message) VALUES ($1, $2, $3, $4)`,
				e.EventType, e.MachineID, e.Severity, e.Message,
			)
		}(ev)
	}
	return ev
}

func (s *Store) ListEvents(limit int) []EventRecord {
	s.mu.RLock()
	defer s.mu.RUnlock()
	n := len(s.events)
	if limit > 0 && n > limit {
		return append([]EventRecord(nil), s.events[n-limit:]...)
	}
	return append([]EventRecord(nil), s.events...)
}

func (s *Store) AddAudit(username, role, action, resource string, details map[string]any) AuditRecord {
	s.mu.Lock()
	s.seq++
	aud := AuditRecord{
		ID:        fmt.Sprintf("aud_%05d", s.seq),
		Username:  username,
		Role:      role,
		Action:    action,
		Resource:  resource,
		Details:   details,
		CreatedAt: time.Now().UTC(),
	}
	s.audits = append(s.audits, aud)
	if len(s.audits) > 500 {
		s.audits = s.audits[len(s.audits)-500:]
	}
	s.mu.Unlock()

	if s.db != nil {
		go func(a AuditRecord) {
			ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
			defer cancel()
			raw, _ := json.Marshal(a.Details)
			_, _ = s.db.Exec(ctx,
				`INSERT INTO audit_logs (username, role, action, resource, details) VALUES ($1, $2, $3, $4, $5)`,
				a.Username, a.Role, a.Action, a.Resource, string(raw),
			)
		}(aud)
	}
	return aud
}

func (s *Store) ListAudits(limit int) []AuditRecord {
	s.mu.RLock()
	defer s.mu.RUnlock()
	n := len(s.audits)
	if limit > 0 && n > limit {
		return append([]AuditRecord(nil), s.audits[n-limit:]...)
	}
	return append([]AuditRecord(nil), s.audits...)
}

func (s *Store) CreateOrGetCommand(rec CommandRecord) (CommandRecord, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if existingID, ok := s.idemIndex[rec.IdempotencyKey]; ok && rec.IdempotencyKey != "" {
		return *s.commands[existingID], true
	}
	s.seq++
	rec.ID = fmt.Sprintf("cmd_%05d", s.seq)
	rec.CreatedAt = time.Now().UTC()
	cp := rec
	s.commands[rec.ID] = &cp
	if rec.IdempotencyKey != "" {
		s.idemIndex[rec.IdempotencyKey] = rec.ID
	}
	if s.db != nil {
		go func(c CommandRecord) {
			ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
			defer cancel()
			raw, _ := json.Marshal(c.Parameters)
			_, _ = s.db.Exec(ctx,
				`INSERT INTO commands (id, machine_id, command, parameters, reason, idempotency_key, status, requested_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (id) DO NOTHING`,
				c.ID, c.MachineID, c.Command, string(raw), c.Reason, c.IdempotencyKey, c.Status, c.RequestedBy,
			)
		}(cp)
	}
	return cp, false
}

func (s *Store) UpdateCommandStatus(id, status, errMsg string) (CommandRecord, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	c, ok := s.commands[id]
	if !ok {
		return CommandRecord{}, false
	}
	c.Status = status
	c.ErrorMessage = errMsg
	if status == "SUCCEEDED" || status == "FAILED" || status == "REJECTED" || status == "TIMED_OUT" {
		now := time.Now().UTC()
		c.CompletedAt = &now
	}
	return *c, true
}

func (s *Store) GetCommand(id string) (CommandRecord, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	c, ok := s.commands[id]
	if !ok {
		return CommandRecord{}, false
	}
	return *c, true
}

func (s *Store) ListMachineCommands(machineID string) []CommandRecord {
	s.mu.RLock()
	defer s.mu.RUnlock()
	var out []CommandRecord
	for _, c := range s.commands {
		if machineID == "" || c.MachineID == machineID {
			out = append(out, *c)
		}
	}
	return out
}
