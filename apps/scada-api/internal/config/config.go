package config

import (
	"fmt"
	"os"
	"path/filepath"

	"gopkg.in/yaml.v3"
)

type PlantMeta struct {
	ID          string `yaml:"id" json:"id"`
	Name        string `yaml:"name" json:"name"`
	Description string `yaml:"description" json:"description"`
}

type Zone struct {
	ID          string `yaml:"id" json:"id"`
	Name        string `yaml:"name" json:"name"`
	Description string `yaml:"description" json:"description"`
	PLCID       string `yaml:"plc_id" json:"plc_id"`
}

type Machine struct {
	ID     string         `yaml:"id" json:"id"`
	Name   string         `yaml:"name" json:"name"`
	ZoneID string         `yaml:"zone_id" json:"zone_id"`
	PLCID  string         `yaml:"plc_id" json:"plc_id"`
	Type   string         `yaml:"type" json:"type"`
	Params map[string]any `yaml:"params" json:"params"`
}

type PLCConfig struct {
	ID     string `yaml:"id" json:"id"`
	Name   string `yaml:"name" json:"name"`
	ZoneID string `yaml:"zone_id" json:"zone_id"`
	Host   string `yaml:"host" json:"host"`
	Port   int    `yaml:"port" json:"port"`
	UnitID uint8  `yaml:"unit_id" json:"unit_id"`
}

type ModbusMapping struct {
	PLCID    string  `yaml:"plc_id" json:"plc_id"`
	Table    string  `yaml:"table" json:"table"`
	Address  uint16  `yaml:"address" json:"address"`
	Encoding string  `yaml:"encoding" json:"encoding"`
	Scale    float64 `yaml:"scale" json:"scale"`
	Offset   float64 `yaml:"offset" json:"offset"`
}

type Tag struct {
	ID          string        `yaml:"id" json:"id"`
	Name        string        `yaml:"name" json:"name"`
	MachineID   string        `yaml:"machine_id" json:"machine_id"`
	Description string        `yaml:"description" json:"description"`
	LogicalType string        `yaml:"logical_type" json:"logical_type"`
	DataType    string        `yaml:"data_type" json:"data_type"`
	Unit        string        `yaml:"unit" json:"unit"`
	ReadOnly    bool          `yaml:"read_only" json:"read_only"`
	MinValue    float64       `yaml:"min_value" json:"min_value"`
	MaxValue    float64       `yaml:"max_value" json:"max_value"`
	Modbus      ModbusMapping `yaml:"modbus" json:"modbus"`
}

type AlarmRule struct {
	Code           string  `yaml:"code" json:"code"`
	MachineID      string  `yaml:"machine_id" json:"machine_id"`
	TagName        string  `yaml:"tag_name" json:"tag_name"`
	Severity       string  `yaml:"severity" json:"severity"`
	Condition      string  `yaml:"condition" json:"condition"` // GT, LT, EQ
	Threshold      float64 `yaml:"threshold" json:"threshold"`
	ClearThreshold float64 `yaml:"clear_threshold" json:"clear_threshold"`
	Message        string  `yaml:"message" json:"message"`
}

type Route struct {
	ID                string  `yaml:"id" json:"id"`
	Source            string  `yaml:"source" json:"source"`
	Destination       string  `yaml:"destination" json:"destination"`
	NominalCapacity   float64 `yaml:"nominal_capacity_l_min" json:"nominal_capacity_l_min"`
	RouteType         string  `yaml:"route_type" json:"route_type"`
	Enabled           bool    `yaml:"enabled" json:"enabled"`
}

type Bundle struct {
	Plant      PlantMeta
	Zones      []Zone
	Machines   []Machine
	PLCs       []PLCConfig
	Tags       []Tag
	AlarmRules []AlarmRule
	Routes     []Route
}

func readYAML(path string, out any) error {
	raw, err := os.ReadFile(path)
	if err != nil {
		return fmt.Errorf("read %s: %w", path, err)
	}
	if err := yaml.Unmarshal(raw, out); err != nil {
		return fmt.Errorf("parse %s: %w", path, err)
	}
	return nil
}

func LoadBundle(configDir string) (*Bundle, error) {
	var plantDoc struct {
		Plant PlantMeta `yaml:"plant"`
		Zones []Zone    `yaml:"zones"`
	}
	if err := readYAML(filepath.Join(configDir, "plant.yaml"), &plantDoc); err != nil {
		return nil, err
	}

	var machinesDoc struct {
		Machines []Machine `yaml:"machines"`
	}
	if err := readYAML(filepath.Join(configDir, "machines", "machines.yaml"), &machinesDoc); err != nil {
		return nil, err
	}

	var plcDoc struct {
		PLCs []PLCConfig `yaml:"plcs"`
	}
	if err := readYAML(filepath.Join(configDir, "plc", "plcs.yaml"), &plcDoc); err != nil {
		return nil, err
	}

	var tagsDoc struct {
		Tags []Tag `yaml:"tags"`
	}
	if err := readYAML(filepath.Join(configDir, "tags", "tags.yaml"), &tagsDoc); err != nil {
		return nil, err
	}

	var alarmsDoc struct {
		Alarms []AlarmRule `yaml:"alarms"`
	}
	if err := readYAML(filepath.Join(configDir, "alarms", "alarms.yaml"), &alarmsDoc); err != nil {
		return nil, err
	}

	var routesDoc struct {
		Routes []Route `yaml:"routes"`
	}
	if err := readYAML(filepath.Join(configDir, "routes", "routes.yaml"), &routesDoc); err != nil {
		return nil, err
	}

	return &Bundle{
		Plant:      plantDoc.Plant,
		Zones:      plantDoc.Zones,
		Machines:   machinesDoc.Machines,
		PLCs:       plcDoc.PLCs,
		Tags:       tagsDoc.Tags,
		AlarmRules: alarmsDoc.Alarms,
		Routes:     routesDoc.Routes,
	}, nil
}
