# Flood Risk & Automatic Threat Detection Engine

**Status:** academic early-warning prototype.
**This engine is NOT a scientifically validated flood prediction system.** Every
result it produces carries an explicit disclaimer, and its "confidence" value
measures *how much sensor evidence an assessment is based on* — never the
probability that a flood will actually occur. Do not use it for operational
emergency management without independent hydrological validation.

---

## 1. Overview

The engine converts environmental observations for a monitored location into a
structured, explainable risk assessment and, when danger thresholds are
breached, into threat events and alert decisions. It lives in
`backend/app/risk_engine/` and is deliberately free of database and web-framework
dependencies so it can be unit-tested and reused in isolation.

| Component | File | Responsibility |
|---|---|---|
| `FloodRiskEngine` | `engine.py` | Weighted multi-factor scoring → `RiskAssessmentResult` |
| `RiskClassifier` | `classifier.py` | Score → risk level, explanation template, recommended action |
| `ThreatDetector` | `threat_detector.py` | Priority-ordered threshold rules → `ThreatDetectionResult` |
| `AlertDecisionService` | `alerts.py` | Threat detection → alert copy, severity gate, escalation state |
| Config loader | `config.py` | Loads `backend/risk_config.yaml` with safe built-in defaults |
| Data structures | `models.py` | Observations, profiles, results, enums, validation |

```
EnvironmentalObservation ─┐
                          ├─▶ FloodRiskEngine ──▶ RiskAssessmentResult
LocationProfile ──────────┘      │  (score, level, contributing factors,
                                 │   explanation, action, confidence,
                                 │   data quality, disclaimer)
                                 ▼ (risk_score)
EnvironmentalObservation ─┐
                          ├─▶ ThreatDetector ───▶ ThreatDetectionResult
LocationProfile ──────────┘      │  (threat type, severity, trigger reason)
                                 ▼
                    AlertDecisionService ──▶ AlertDecision
                       (issue alert? headline, message, action, escalation)
```

---

## 2. Inputs

### `EnvironmentalObservation` (per location, per timestamp)

All fields are optional — a sensor that did not report is passed as `None`,
**never assumed to be zero**:

| Field | Meaning |
|---|---|
| `rainfall_rate_mm_h` | Current rainfall intensity (mm/h) |
| `cumulative_3h_mm` | Rain accumulated over the trailing 3 hours (mm) |
| `water_level_cm` | Current water level (cm) |
| `rate_of_rise_cm_h` | Water-level rate of change (cm/h; negative = receding) |
| `weather_condition` | Free-text condition, appended to the explanation |
| `timestamp` | Reading time; defaults to now (UTC) |

Validation (`validate()`): numeric fields must be finite numbers; rainfall and
water level cannot be negative. Violations raise `InvalidObservationError`.

### `LocationProfile` (static properties)

| Field | Meaning | Default |
|---|---|---|
| `vulnerability_index` | 1–10 hotspot susceptibility | 5.0 |
| `drainage_capacity_score` | 1–10 drainage quality | 5.0 |
| `warning_water_level_cm` | Warning mark | 60.0 |
| `danger_water_level_cm` | Danger mark (must be > 0) | 100.0 |

Vulnerability/drainage must lie in 1–10; the danger mark must be positive.

---

## 3. Risk-scoring algorithm

### 3.1 Factor normalization

Each observed value is normalized against a configured **reference** value
(the magnitude that maps to a factor score of 100), then clamped to 0–100:

```
factor = clamp(0, 100, observed / reference × 100)
```

For `water_level` the "observed" value is the ratio of the current level to
that location's danger mark (`water_level_cm / danger_water_level_cm`), so the
same formula expresses "percent of danger".

A negative rise rate (falling water) contributes 0 — it never subtracts from
the score, but it does matter for threat de-escalation (§6).

### 3.2 Default weights and references

Configured in `risk_config.yaml` under `risk_factors`:

| Factor | Weight | Reference (→ factor 100) | Listed as contributing when factor ≥ |
|---|---|---|---|
| `rainfall_intensity` | 0.25 | 50 mm/h | 60 |
| `rainfall_accumulation` | 0.20 | 100 mm / 3 h | 50 |
| `water_level` | 0.30 | 1.0 × danger mark | 60 |
| `rise_rate` | 0.15 | 30 cm/h | 50 |
| `vulnerability` | 0.10 | 10 (index) | 70 |

### 3.3 Composite score

```
risk_score = Σ (weightᵢ × factorᵢ)      clamped to 0–100, rounded to 0.1
```

Weights sum to 1.0 when all telemetry reports.

**Worked example (all sensors reporting, vulnerability 5/10, danger 100 cm):**
rain 20 mm/h, accum 30 mm, level 50 cm, rise 6 cm/h →

| Factor | Normalized | × Weight | Contribution |
|---|---|---|---|
| rain 20/50 | 40 | 0.25 | 10.0 |
| accum 30/100 | 30 | 0.20 | 6.0 |
| level 50/100 | 50 | 0.30 | 15.0 |
| rise 6/30 | 20 | 0.15 | 3.0 |
| vulnerability 5/10 | 50 | 0.10 | 5.0 |
| **Total** | | | **39.0 → MODERATE** |

### 3.4 Missing data: quality tiers and weight renormalization

The engine never treats a missing sensor as zero. Instead:

1. **Data-quality tier** is derived from how many of the four telemetry
   factors (rain intensity, accumulation, level, rise) are missing:

   | Missing | Tier | Base confidence |
   |---|---|---|
   | 0 | `COMPLETE` | 0.85 |
   | 1 | `PARTIAL` | 0.65 |
   | 2 | `MINIMAL` | 0.40 |
   | 3–4 | `INSUFFICIENT` | 0.10 |

2. **Weight renormalization** — when 2 or 3 telemetry factors reported, the
   missing factors' weight is redistributed across the *reported* telemetry
   factors only (scaling them so their combined weight equals the original
   telemetry pool of 0.90). Vulnerability, being static and always known, keeps
   its raw weight.

   ```
   scale = 0.90 / Σ base_weight(reported telemetry)
   effective_weightᵢ = base_weightᵢ × scale     (reported telemetry only)
   ```

   This lets a location still be assessed from partial data while marking the
   result's quality tier accordingly. When **fewer than two** telemetry inputs
   reported, renormalization is skipped (raw weights kept) — redistributing
   0.90 onto a single sensor would over-trust it.

3. **`INSUFFICIENT` data** (≤ 1 telemetry input) yields very low confidence,
   the ML model is skipped entirely, and the explanation states that the result
   reflects very limited evidence.

### 3.5 Classification

| Score | Level |
|---|---|
| ≥ 80 | `CRITICAL` |
| ≥ 60 | `HIGH` |
| ≥ 35 | `MODERATE` |
| < 35 | `LOW` |

Cutoffs are configurable (`classification:` in `risk_config.yaml`).

### 3.6 Confidence indicator

The `confidence` field is **evidence completeness, not prediction accuracy**:

* Starts at the data-quality base (§3.4), capped at 0.95.
* If the optional ML model **agrees** with the rule-based level: +0.05.
* If the ML model **escalates** the level (§3.7): confidence becomes the
  greater of the base and the ML model's own reported confidence.

### 3.7 ML hybrid layer (optional)

`FloodRiskEngine` accepts any callable `ml_predictor(features_dict) -> dict`
returning at least `{"predicted_level": str, "confidence": float}`. The engine
maps the observation onto the 8 feature keys used by the bundled Random Forest
(`app/ml/feature_engineering.FEATURE_COLUMNS`).

* ML inference is skipped when data quality is `INSUFFICIENT` or the predictor
  raises / returns garbage — the rule-based result stands and is never corrupted.
* **Escalation rule** (matches `ARCHITECTURE.md` §7.4): if the ML level ranks
  above the rule-based level **and** its confidence ≥ 0.85, the final level is
  raised. The escalation is disclosed in `contributing_factors`
  ("ML model escalated risk to …"). ML can escalate but never silently lower
  the rule-based level.

### 3.8 Contributing factors and explanation

Every factor whose normalized score reaches its `contributing_min` is listed
with a human-readable label from config, e.g.:

* "Heavy rainfall (65.0 mm/h)"
* "Water level at 125% of the danger mark"
* "Water level rising rapidly (+32.0 cm/h)"
* "Highly flood-vulnerable location (vulnerability index 8.5/10)" — only for
  genuinely high-risk sites (index ≥ 7)

The `explanation` combines: the level's explanation template → "Primary
drivers: …" (the contributing factors) → "Unavailable inputs: …" (missing
sensors) → reported weather condition. Each level has a configurable
recommended action, e.g. HIGH → *"Monitor the location closely and prepare
precautionary measures."*

---

## 4. Structured result (`RiskAssessmentResult`)

`assess()` returns a dataclass; `to_dict()` gives the JSON-safe form:

```json
{
  "location": "Central Underpass",
  "timestamp": "2026-10-06T12:00:00+00:00",
  "risk_score": 92.0,
  "risk_level": "CRITICAL",
  "contributing_factors": ["Water level at 125% of the danger mark", "..."],
  "explanation": "Multiple danger indicators have been breached simultaneously, ...",
  "recommended_action": "IMMEDIATE RESPONSE: ...",
  "confidence": 0.85,
  "data_quality": "COMPLETE",
  "factors": { "water_level": {"observed": 125.0, "value": 100.0, "effective_weight": 0.3, ...} },
  "ml_inference": { "predicted_level": "CRITICAL", "confidence": 0.97, ... },
  "disclaimer": "Heuristic risk estimate from an academic early-warning prototype. ..."
}
```

---

## 5. Invalid data policy

* **Structurally invalid** input (negative values, non-numeric types, `NaN`/
  `inf`, danger mark ≤ 0, vulnerability out of 1–10) raises
  `InvalidObservationError` immediately — bad data never becomes a fake
  "everything is fine" score.
* **Absent** sensors (`None`) are legitimate: they lower the quality tier and
  confidence, and are listed as unavailable in the explanation.

---

## 6. Automatic threat detection (`ThreatDetector`)

Rules are evaluated in priority order; the **first** match wins. A missing
reading simply cannot trigger its rule — it never invalidates the others.
Thresholds come from `threat_detection:` in `risk_config.yaml`.

| Priority | Threat type | Condition | Severity |
|---|---|---|---|
| 1 | `WATER_LEVEL_EXCEEDED` | level ≥ danger mark | CRITICAL |
| 2 | `RAPID_SURGE_DETECTED` | rise ≥ 15 cm/h **and** level ≥ 0.7 × warning mark | HIGH |
| 3 | `CLOUDBURST_VULNERABILITY` | rain ≥ 30 mm/h **and** vulnerability ≥ 7 | HIGH |
| 4 | `COMPOUND_RISK_SPIKE` | composite risk score ≥ 80 | CRITICAL |

**De-escalation:** when no rule fires but the level has receded below
0.9 × warning mark **and** the rise rate ≤ 0, the result carries
`deescalate=True` with a reason — the integration layer uses this to
auto-resolve active threats and alerts.

The `conditions` dict reports the boolean outcome of **all four** rules for
transparency, and `trigger_reason` explains the breach in plain language
(e.g. *"Water level reached 125.0 cm, strictly breaching the danger mark
(100.0 cm)."*).

---

## 7. Alert decisions (`AlertDecisionService`)

`decide_for_detection(detection, location, previous_severity)` produces:

* `should_alert` — only severities ≥ `min_alert_severity` (default **HIGH**)
  issue alerts; MODERATE/LOW detections are recorded but not alerted.
* `headline` — `"AUTOMATIC THREAT WARNING: {location} [{SEVERITY}]"`.
* `message` / `recommended_action` — the trigger reason and the level's
  configured action text.
* `escalation` — `NEW` (no previous threat), `ONGOING` (same or lower
  severity than before), or `ESCALATED` (severity rank increased), enabling
  operators to distinguish fresh alerts from continuing ones.

---

## 8. Configuration

All thresholds live in **`backend/risk_config.yaml`** (documented inline).
Resolution order: `RISK_CONFIG_PATH` env var → `backend/risk_config.yaml` →
built-in defaults. A missing, malformed, or partially-specified file never
breaks the app — unspecified keys fall back to defaults and the loader logs a
warning. Every tunable has a matching field in `RiskEngineConfig`:

| YAML section | Controls |
|---|---|
| `risk_factors.<name>.{weight, reference, contributing_min}` | Scoring (§3.2–3.3) |
| `classification.{moderate_min, high_min, critical_min}` | Level cutoffs (§3.5) |
| `data_quality.*` | Confidence per tier, ML escalation min confidence, agreement bonus, cap (§3.6–3.7) |
| `threat_detection.*` | All rule thresholds + `min_alert_severity` (§6–7) |
| `recommended_actions` / `explanations` / `contributing_factor_labels` | Message templates (supports `{observed}`, `{percent}`, `{level}`, `{confidence_pct}` placeholders) |
| `disclaimer` | Attached to every result |

---

## 9. Integration with the existing app

The engine is wired into the existing service layer — no database migration and
no UI change were required:

* **`app/services/risk_service.py`** — builds an engine singleton wired to the
  bundled ML model (`ml_predictor.predict_risk`). `calculate_risk_factors()`
  keeps its legacy `(score, level, breakdown)` contract for `POST /api/v1/risk/calculate`
  (existing UI keys preserved) while adding the new structured keys
  (`contributing_factors`, `explanation`, `recommended_action`, `confidence`,
  `data_quality`, `factors_detail`, `disclaimer`). `evaluate_location_risk()`
  passes `None` for silent sensors and persists the enriched breakdown in the
  existing `factors_json` column.
* **`app/services/threat_service.py`** — the periodic scan delegates rule
  evaluation to `ThreatDetector`, feeds the latest risk score into
  `COMPOUND_RISK_SPIKE`, honors `deescalate` to auto-resolve, and guards DB
  writes when readings are missing.
* **`app/services/alert_service.py`** — `create_alert_from_threat()` uses
  `AlertDecisionService` for severity, headline and recommended action
  (headline format unchanged).

---

## 10. Tests

`backend/tests/test_risk_engine.py` — 37 isolated unit tests (no DB, no
sklearn), covering the required scenarios and more:

* LOW (13.5) / MODERATE (39.0) / HIGH (61.0) / CRITICAL (92.0) reference scenarios
* Missing data — each quality tier, renormalized scoring, INSUFFICIENT blocking ML
* Invalid data — negative rainfall/level, non-finite, non-numeric, bad location bounds
* Rapidly rising water level — score escalation and `RAPID_SURGE_DETECTED`
* Rapidly increasing rainfall — factor capping and `CLOUDBURST_VULNERABILITY`
* Boundaries (exact 35/60/80 cutoffs), falling water, negative rise, ML
  escalation/agreement/skip/failure-safety, de-escalation, alert gating and
  escalation states, YAML loading and fallback to defaults

Run with the project venv:

```bash
cd backend && ./venv/Scripts/python.exe -m pytest tests/ -q
```

---

## 11. Known limitations

* The weighted-sum heuristic and its weights are **engineering judgment, not
  calibrated hydrology** — no historical-flood fitting, no return periods, no
  uncertainty intervals.
* "Confidence" reflects sensor completeness and ML agreement only; it is not a
  probability of flooding.
* The bundled Random Forest is trained on synthetic demo data
  (`is_demo_dataset = true` throughout the app).
* Single-point observations: no spatial interpolation, forecast horizon, or
  drainage-network modeling.
* Suitable for coursework, demos and dashboard prototyping — **not** for
  operational emergency decision-making.
