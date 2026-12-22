package alarms

import (
	"testing"

	"github.com/divyansh/plant-os/scada-api/internal/config"
)

func TestAlarmHysteresisLifecycle(t *testing.T) {
	eng := NewEngine([]config.AlarmRule{
		{
			Code:           "ALM_TEMP_HIGH",
			MachineID:      "M-103",
			TagName:        "PLANT.Z01.M103.TANK.TEMPERATURE",
			Severity:       "HIGH",
			Condition:      "GT",
			Threshold:      7.0,
			ClearThreshold: 5.5,
			Message:        "High temp",
		},
	})

	// Trigger
	tr := eng.Evaluate(map[string]float64{"PLANT.Z01.M103.TANK.TEMPERATURE": 7.5})
	if len(tr) != 1 || tr[0].Type != "alarm.raised" {
		t.Fatalf("expected alarm.raised, got %+v", tr)
	}

	// Still in deadband (6.0 > 5.5): must NOT clear
	tr2 := eng.Evaluate(map[string]float64{"PLANT.Z01.M103.TANK.TEMPERATURE": 6.0})
	if len(tr2) != 0 {
		t.Fatalf("expected no transition inside hysteresis band, got %+v", tr2)
	}

	// Ack does not clear
	if _, ok := eng.Acknowledge(tr[0].Alarm.ID, "operator"); !ok {
		t.Fatalf("expected acknowledge to succeed")
	}
	if len(eng.ListActive()) != 1 {
		t.Fatalf("expected acknowledged alarm to remain active until cleared")
	}

	// Below clear threshold (5.0 <= 5.5): clears
	tr3 := eng.Evaluate(map[string]float64{"PLANT.Z01.M103.TANK.TEMPERATURE": 5.0})
	if len(tr3) != 1 || tr3[0].Type != "alarm.cleared" {
		t.Fatalf("expected alarm.cleared, got %+v", tr3)
	}
}
