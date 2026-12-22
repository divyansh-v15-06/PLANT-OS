package alarms

import (
	"fmt"
	"sync"
	"time"

	"github.com/divyansh/plant-os/scada-api/internal/config"
)

type Status string

const (
	StatusActive       Status = "ACTIVE"
	StatusAcknowledged Status = "ACKNOWLEDGED"
	StatusShelved      Status = "SHELVED"
	StatusCleared      Status = "CLEARED"
)

type Alarm struct {
	ID             string     `json:"id"`
	Code           string     `json:"code"`
	MachineID      string     `json:"machine_id"`
	TagName        string     `json:"tag_name"`
	Severity       string     `json:"severity"`
	Message        string     `json:"message"`
	TriggerValue   float64    `json:"trigger_value"`
	Threshold      float64    `json:"threshold"`
	Status         Status     `json:"status"`
	TriggeredAt    time.Time  `json:"triggered_at"`
	AcknowledgedAt *time.Time `json:"acknowledged_at,omitempty"`
	AcknowledgedBy string     `json:"acknowledged_by,omitempty"`
	ShelvedUntil   *time.Time `json:"shelved_until,omitempty"`
	ClearedAt      *time.Time `json:"cleared_at,omitempty"`
}

type Transition struct {
	Type  string // alarm.raised, alarm.acknowledged, alarm.cleared
	Alarm Alarm
}

type Engine struct {
	mu     sync.RWMutex
	rules  []config.AlarmRule
	alarms map[string]*Alarm // key: code (active/ack/shelved)
	seq    int
	history []Alarm
}

func NewEngine(rules []config.AlarmRule) *Engine {
	return &Engine{
		rules:  rules,
		alarms: make(map[string]*Alarm),
	}
}

func (e *Engine) Evaluate(tagValues map[string]float64) []Transition {
	e.mu.Lock()
	defer e.mu.Unlock()

	now := time.Now().UTC()
	var transitions []Transition

	for _, rule := range e.rules {
		val, ok := tagValues[rule.TagName]
		if !ok {
			continue
		}
		triggered := evalCond(rule.Condition, val, rule.Threshold)
		cleared := !evalCond(rule.Condition, val, rule.ClearThreshold)

		existing, exists := e.alarms[rule.Code]
		if exists && existing.Status != StatusCleared {
			if existing.Status == StatusShelved && existing.ShelvedUntil != nil && now.After(*existing.ShelvedUntil) {
				existing.Status = StatusActive
				existing.ShelvedUntil = nil
			}
			if cleared {
				existing.Status = StatusCleared
				existing.ClearedAt = &now
				cp := *existing
				e.history = append(e.history, cp)
				delete(e.alarms, rule.Code)
				transitions = append(transitions, Transition{Type: "alarm.cleared", Alarm: cp})
			}
			continue
		}

		if triggered {
			e.seq++
			alm := &Alarm{
				ID:           fmt.Sprintf("alm_%05d", e.seq),
				Code:         rule.Code,
				MachineID:    rule.MachineID,
				TagName:      rule.TagName,
				Severity:     rule.Severity,
				Message:      rule.Message,
				TriggerValue: val,
				Threshold:    rule.Threshold,
				Status:       StatusActive,
				TriggeredAt:  now,
			}
			e.alarms[rule.Code] = alm
			transitions = append(transitions, Transition{Type: "alarm.raised", Alarm: *alm})
		}
	}
	return transitions
}

func evalCond(cond string, val, threshold float64) bool {
	switch cond {
	case "GT":
		return val > threshold
	case "LT":
		return val < threshold
	case "EQ":
		return val == threshold
	default:
		return false
	}
}

func (e *Engine) ListActive() []Alarm {
	e.mu.RLock()
	defer e.mu.RUnlock()
	out := make([]Alarm, 0, len(e.alarms))
	for _, a := range e.alarms {
		out = append(out, *a)
	}
	return out
}

func (e *Engine) ListAll() []Alarm {
	e.mu.RLock()
	defer e.mu.RUnlock()
	out := make([]Alarm, 0, len(e.alarms)+len(e.history))
	for _, a := range e.alarms {
		out = append(out, *a)
	}
	out = append(out, e.history...)
	return out
}

func (e *Engine) Acknowledge(id, username string) (Alarm, bool) {
	e.mu.Lock()
	defer e.mu.Unlock()
	now := time.Now().UTC()
	for _, a := range e.alarms {
		if a.ID == id {
			a.Status = StatusAcknowledged
			a.AcknowledgedAt = &now
			a.AcknowledgedBy = username
			return *a, true
		}
	}
	return Alarm{}, false
}

func (e *Engine) Shelve(id string, minutes int) (Alarm, bool) {
	e.mu.Lock()
	defer e.mu.Unlock()
	until := time.Now().UTC().Add(time.Duration(minutes) * time.Minute)
	for _, a := range e.alarms {
		if a.ID == id {
			a.Status = StatusShelved
			a.ShelvedUntil = &until
			return *a, true
		}
	}
	return Alarm{}, false
}
