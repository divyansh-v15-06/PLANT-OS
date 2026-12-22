package modbusclient

import (
	"fmt"
	"math"
	"os"
	"sync"
	"time"

	"github.com/divyansh/plant-os/scada-api/internal/config"
	"github.com/divyansh/plant-os/scada-api/internal/store"
	"github.com/simonvetter/modbus"
)

type PLCStatus struct {
	ID        string    `json:"id"`
	Name      string    `json:"name"`
	Host      string    `json:"host"`
	Port      int       `json:"port"`
	Connected bool      `json:"connected"`
	LastError string    `json:"last_error,omitempty"`
	LastSeen  time.Time `json:"last_seen,omitempty"`
}

type Manager struct {
	mu      sync.Mutex
	plcs    map[string]config.PLCConfig
	clients map[string]*modbus.ModbusClient
	status  map[string]PLCStatus
	tags    []config.Tag
}

func NewManager(plcs []config.PLCConfig, tags []config.Tag) *Manager {
	hostOverride := os.Getenv("PLC_HOST")
	plcMap := make(map[string]config.PLCConfig, len(plcs))
	statMap := make(map[string]PLCStatus, len(plcs))
	for _, p := range plcs {
		if hostOverride != "" {
			p.Host = hostOverride
		}
		plcMap[p.ID] = p
		statMap[p.ID] = PLCStatus{ID: p.ID, Name: p.Name, Host: p.Host, Port: p.Port, Connected: false}
	}
	return &Manager{
		plcs:    plcMap,
		clients: make(map[string]*modbus.ModbusClient),
		status:  statMap,
		tags:    tags,
	}
}

func (m *Manager) getClient(plcID string) (*modbus.ModbusClient, error) {
	if c, ok := m.clients[plcID]; ok {
		return c, nil
	}
	cfg, ok := m.plcs[plcID]
	if !ok {
		return nil, fmt.Errorf("unknown plc %s", plcID)
	}
	c, err := modbus.NewClient(&modbus.ClientConfiguration{
		URL:     fmt.Sprintf("tcp://%s:%d", cfg.Host, cfg.Port),
		Timeout: 1 * time.Second,
	})
	if err != nil {
		return nil, err
	}
	_ = c.SetUnitId(cfg.UnitID)
	if err := c.Open(); err != nil {
		return nil, err
	}
	m.clients[plcID] = c
	return c, nil
}

func (m *Manager) PollAll() ([]store.TelemetryPoint, map[string]PLCStatus) {
	m.mu.Lock()
	defer m.mu.Unlock()

	now := time.Now().UTC()
	var pts []store.TelemetryPoint

	for _, tag := range m.tags {
		if !tag.ReadOnly && tag.LogicalType == "DO" {
			continue
		}
		plcID := tag.Modbus.PLCID
		c, err := m.getClient(plcID)
		st := m.status[plcID]
		if err != nil {
			st.Connected = false
			st.LastError = err.Error()
			m.status[plcID] = st
			pts = append(pts, store.TelemetryPoint{
				TagID:     tag.ID,
				TagName:   tag.Name,
				MachineID: tag.MachineID,
				Value:     0,
				Unit:      tag.Unit,
				Quality:   "COMMUNICATION_LOST",
				Timestamp: now,
			})
			continue
		}

		val, err := m.readTag(c, tag)
		if err != nil {
			_ = c.Close()
			delete(m.clients, plcID)
			st.Connected = false
			st.LastError = err.Error()
			m.status[plcID] = st
			pts = append(pts, store.TelemetryPoint{
				TagID:     tag.ID,
				TagName:   tag.Name,
				MachineID: tag.MachineID,
				Value:     0,
				Unit:      tag.Unit,
				Quality:   "COMMUNICATION_LOST",
				Timestamp: now,
			})
			continue
		}

		st.Connected = true
		st.LastError = ""
		st.LastSeen = now
		m.status[plcID] = st

		pts = append(pts, store.TelemetryPoint{
			TagID:     tag.ID,
			TagName:   tag.Name,
			MachineID: tag.MachineID,
			Value:     val,
			Unit:      tag.Unit,
			Quality:   "GOOD",
			Timestamp: now,
		})
	}

	outStatus := make(map[string]PLCStatus, len(m.status))
	for k, v := range m.status {
		outStatus[k] = v
	}
	return pts, outStatus
}

func (m *Manager) StatusSnapshot() []PLCStatus {
	m.mu.Lock()
	defer m.mu.Unlock()
	out := make([]PLCStatus, 0, len(m.status))
	for _, v := range m.status {
		out = append(out, v)
	}
	return out
}

func (m *Manager) readTag(c *modbus.ModbusClient, tag config.Tag) (float64, error) {
	switch tag.Modbus.Table {
	case "coil":
		b, err := c.ReadCoil(tag.Modbus.Address)
		if err != nil {
			return 0, err
		}
		if b {
			return 1, nil
		}
		return 0, nil
	case "discrete_input":
		b, err := c.ReadDiscreteInput(tag.Modbus.Address)
		if err != nil {
			return 0, err
		}
		if b {
			return 1, nil
		}
		return 0, nil
	case "holding_register":
		raw, err := c.ReadRegister(tag.Modbus.Address, modbus.HOLDING_REGISTER)
		if err != nil {
			return 0, err
		}
		return decodeReg(raw, tag.Modbus.Encoding, tag.Modbus.Scale, tag.Modbus.Offset), nil
	case "input_register":
		raw, err := c.ReadRegister(tag.Modbus.Address, modbus.INPUT_REGISTER)
		if err != nil {
			return 0, err
		}
		return decodeReg(raw, tag.Modbus.Encoding, tag.Modbus.Scale, tag.Modbus.Offset), nil
	default:
		return 0, fmt.Errorf("unsupported table %s", tag.Modbus.Table)
	}
}

func (m *Manager) WriteTag(tag config.Tag, value float64) error {
	if tag.ReadOnly {
		return fmt.Errorf("tag %s is read-only", tag.Name)
	}
	m.mu.Lock()
	defer m.mu.Unlock()

	c, err := m.getClient(tag.Modbus.PLCID)
	if err != nil {
		return err
	}
	switch tag.Modbus.Table {
	case "coil":
		return c.WriteCoil(tag.Modbus.Address, value >= 0.5)
	case "holding_register":
		raw := encodeReg(value, tag.Modbus.Encoding, tag.Modbus.Scale, tag.Modbus.Offset)
		return c.WriteRegister(tag.Modbus.Address, raw)
	default:
		return fmt.Errorf("cannot write to table %s", tag.Modbus.Table)
	}
}

func decodeReg(raw uint16, encoding string, scale, offset float64) float64 {
	if encoding == "int16" {
		signed := float64(int16(raw))
		return signed*scale + offset
	}
	return float64(raw)*scale + offset
}

func encodeReg(value float64, encoding string, scale, offset float64) uint16 {
	scaled := value
	if scale != 0 {
		scaled = (value - offset) / scale
	}
	r := math.Round(scaled)
	if encoding == "int16" {
		if r < -32768 {
			r = -32768
		} else if r > 32767 {
			r = 32767
		}
		return uint16(int16(r))
	}
	if r < 0 {
		r = 0
	} else if r > 65535 {
		r = 65535
	}
	return uint16(r)
}
