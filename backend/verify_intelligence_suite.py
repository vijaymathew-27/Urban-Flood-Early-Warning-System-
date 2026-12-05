import sys
sys.path.insert(0, 'backend')

from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

def test_endpoints():
    print("Testing /health ...")
    r = client.get("/health")
    assert r.status_code == 200, f"Health check failed: {r.text}"
    print("✓ /health passed")

    print("Testing /api/v1/dashboard/summary ...")
    r = client.get("/api/v1/dashboard/summary")
    assert r.status_code == 200, f"Dashboard summary failed: {r.text}"
    print("✓ /api/v1/dashboard/summary passed")

    print("Testing /api/v1/intelligence/twin/topology ...")
    r = client.get("/api/v1/intelligence/twin/topology?location_id=1")
    assert r.status_code == 200, f"Digital Twin topology failed: {r.text}"
    data = r.json()
    assert "buildings" in data and len(data["buildings"]) > 0, "No buildings returned"
    print(f"✓ /api/v1/intelligence/twin/topology passed with {len(data['buildings'])} extruded buildings")

    print("Testing /api/v1/intelligence/simulation/what-if ...")
    payload = {
        "rainfall_intensity_mmh": 65.0,
        "rainfall_duration_hours": 2.0,
        "drainage_blockage_pct": 50.0,
        "initial_water_level_m": 2.2
    }
    r = client.post("/api/v1/intelligence/simulation/what-if", json=payload)
    assert r.status_code == 200, f"What-If simulation failed: {r.text}"
    sim = r.json()
    assert "predicted_risk_score" in sim, "Missing predicted risk score"
    print(f"✓ What-If simulation passed. Risk: {sim['risk_category']} ({sim['predicted_risk_score']}/100)")

    print("Testing /api/v1/intelligence/assistant/query ...")
    r = client.post("/api/v1/intelligence/assistant/query", json={"query": "Is my location at risk of flooding?"})
    assert r.status_code == 200, f"AI Assistant query failed: {r.text}"
    ans = r.json()
    assert "response" in ans and len(ans["response"]) > 10, "Invalid AI response"
    print("✓ Gemini AI Assistant reasoning query passed")

    print("Testing /api/v1/intelligence/satellite/scenes ...")
    r = client.get("/api/v1/intelligence/satellite/scenes")
    assert r.status_code == 200, f"Satellite scenes failed: {r.text}"
    scenes = r.json()
    assert len(scenes) > 0, "No satellite scenes found"
    print(f"✓ Satellite scenes passed with {len(scenes)} scenes")

    print("Testing /api/v1/intelligence/community/reports ...")
    r = client.get("/api/v1/intelligence/community/reports")
    assert r.status_code == 200, f"Community reports failed: {r.text}"
    print("✓ Community reports passed")

    print("Testing /api/v1/intelligence/emergency/intelligence ...")
    r = client.get("/api/v1/intelligence/emergency/intelligence?lat=12.9716&lon=77.5946")
    assert r.status_code == 200, f"Emergency logistics failed: {r.text}"
    emerg = r.json()
    assert "safe_route" in emerg and "hospitals" in emerg, "Missing emergency route data"
    print("✓ Emergency response and safe routes passed")

    print("Testing /api/v1/intelligence/hotspots ...")
    r = client.get("/api/v1/intelligence/hotspots")
    assert r.status_code == 200, f"Hotspots failed: {r.text}"
    print("✓ Hotspots ranking passed")

    print("Testing /api/v1/intelligence/admin/system-overview ...")
    r = client.get("/api/v1/intelligence/admin/system-overview")
    assert r.status_code == 200, f"Admin overview failed: {r.text}"
    print("✓ Admin system overview passed")

    print("\nALL BACKEND & INTELLIGENCE TESTS PASSED SUCCESSFULLY!")

if __name__ == "__main__":
    test_endpoints()
