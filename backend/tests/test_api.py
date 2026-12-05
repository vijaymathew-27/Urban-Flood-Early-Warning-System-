import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.core.database import init_db

# Ensure tables and seed data exist
init_db()
client = TestClient(app)


def test_top_level_health():
    response = client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "healthy"
    assert data["backend"] == "UP"
    assert data["database"] == "UP"
    assert data["demo_mode"] is True


def test_api_v1_health():
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "healthy"
    assert data["components"]["database"]["status"] == "UP"


def test_get_locations():
    response = client.get("/api/v1/locations")
    assert response.status_code == 200
    locations = response.json()
    assert len(locations) >= 6
    underpass = next((loc for loc in locations if "Underpass" in loc["name"]), None)
    assert underpass is not None
    assert underpass["vulnerability_index"] >= 8.0


def test_get_dashboard_summary():
    response = client.get("/api/v1/dashboard/summary")
    assert response.status_code == 200
    summary = response.json()
    assert summary["is_demo_dataset"] is True
    assert "DEMO / SIMULATED" in summary["dataset_notice"]
    assert summary["monitored_locations_count"] >= 6
    assert "risk_distribution" in summary
    assert "active_threats" in summary
    assert "recent_alerts" in summary
    assert "recent_trends" in summary


def test_calculate_what_if_risk_with_ml():
    payload = {
        "rainfall_rate_mm_h": 65.0,
        "cumulative_3h_mm": 85.0,
        "water_level_cm": 125.0,
        "danger_water_level_cm": 100.0,
        "rate_of_rise_cm_h": 32.0,
        "vulnerability_index": 8.5
    }
    response = client.post("/api/v1/risk/calculate", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["calculated_risk_score"] >= 80.0
    assert data["risk_level"] == "CRITICAL"
    assert "breakdown" in data
    # Verify Scikit-Learn ML inference was attached
    breakdown = data["breakdown"]
    assert "ml_inference" in breakdown
    assert breakdown["ml_predicted_level"] == "CRITICAL"
    assert breakdown["ml_confidence_pct"] >= 80.0


def test_get_ml_model_info():
    response = client.get("/api/v1/risk/model-info")
    assert response.status_code == 200
    data = response.json()
    assert data["success"] is True
    meta = data["data"]
    assert "algorithm" in meta
    assert "RandomForest" in meta["algorithm"]
    assert meta["has_trained_weights"] is True
    assert meta["test_accuracy"] >= 0.90
    assert "feature_importances" in meta


def test_simulation_scenarios_list():
    response = client.get("/api/v1/simulation/scenarios")
    assert response.status_code == 200
    scenarios = response.json()
    assert len(scenarios) >= 4
    scenario_ids = [s["id"] for s in scenarios]
    assert "monsoon_cloudburst" in scenario_ids
    assert "moderate_storm" in scenario_ids
    assert "receding_water" in scenario_ids
    assert "reset_baseline" in scenario_ids


def test_simulation_inject_cloudburst_and_reset():
    # 1. Trigger Cloudburst
    payload = {"scenario": "monsoon_cloudburst"}
    resp = client.post("/api/v1/simulation/scenario", json=payload)
    assert resp.status_code == 200
    result = resp.json()
    assert result["success"] is True
    assert result["data"]["risk_level"] == "CRITICAL"
    assert result["data"]["active_threat_triggered"] is True

    # 2. Check Dashboard reflects active threat
    dash_resp = client.get("/api/v1/dashboard/summary")
    dash = dash_resp.json()
    assert dash["active_threats_count"] >= 1

    # 3. Reset to dry baseline
    reset_resp = client.post("/api/v1/simulation/reset")
    assert reset_resp.status_code == 200
    reset_data = reset_resp.json()
    assert reset_data["success"] is True

    # 4. Check Dashboard reflects resolved threats
    dash_after = client.get("/api/v1/dashboard/summary").json()
    assert dash_after["active_threats_count"] == 0
