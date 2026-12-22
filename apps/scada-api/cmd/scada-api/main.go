package main

import (
	"context"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/divyansh/plant-os/scada-api/internal/alarms"
	"github.com/divyansh/plant-os/scada-api/internal/api"
	"github.com/divyansh/plant-os/scada-api/internal/auth"
	"github.com/divyansh/plant-os/scada-api/internal/config"
	"github.com/divyansh/plant-os/scada-api/internal/modbusclient"
	"github.com/divyansh/plant-os/scada-api/internal/store"
	"github.com/divyansh/plant-os/scada-api/internal/websocket"
)

func envOr(k, fallback string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return fallback
}

func main() {
	configDir := envOr("CONFIG_DIR", "/app/configs")
	apiPort := envOr("PORT", envOr("API_PORT", "8080"))
	dbURL := os.Getenv("DATABASE_URL")
	simURL := envOr("SIMULATOR_URL", "http://simulator:8090")
	jwtSecret := os.Getenv("JWT_SECRET")
	corsOrigin := envOr("CORS_ORIGIN", "*")

	bundle, err := config.LoadBundle(configDir)
	if err != nil {
		log.Fatalf("failed to load config bundle: %v", err)
	}

	ctx, cancel := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer cancel()

	st := store.NewStore(ctx, dbURL)
	defer st.Close()

	authSvc := auth.NewService(jwtSecret)
	almEngine := alarms.NewEngine(bundle.AlarmRules)
	mbMgr := modbusclient.NewManager(bundle.PLCs, bundle.Tags)
	hub := websocket.NewHub()

	// Background Modbus poller (2 Hz) + Historian (1 Hz) + Alarm evaluator
	go func() {
		ticker := time.NewTicker(500 * time.Millisecond)
		defer ticker.Stop()
		tickCount := 0
		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				tickCount++
				pts, _ := mbMgr.PollAll()
				persist := tickCount%2 == 0 // 1 Hz historian
				st.RecordTelemetry(pts, persist)

				tagVals := make(map[string]float64, len(pts))
				for _, p := range pts {
					if p.Quality == "GOOD" {
						tagVals[p.TagName] = p.Value
					}
					hub.Broadcast("telemetry.update", p)
				}

				for _, tr := range almEngine.Evaluate(tagVals) {
					st.AddEvent(tr.Type, tr.Alarm.MachineID, tr.Alarm.Severity, tr.Alarm.Message)
					hub.Broadcast(tr.Type, tr.Alarm)
				}
			}
		}
	}()

	srv := api.NewServer(bundle, authSvc, st, almEngine, mbMgr, hub, simURL, corsOrigin)
	httpSrv := &http.Server{
		Addr:    ":" + apiPort,
		Handler: srv.Router(),
	}

	go func() {
		log.Printf("PLANT//OS SCADA API listening on :%s", apiPort)
		if err := httpSrv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatalf("server error: %v", err)
		}
	}()

	<-ctx.Done()
	shutCtx, shutCancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer shutCancel()
	_ = httpSrv.Shutdown(shutCtx)
}
