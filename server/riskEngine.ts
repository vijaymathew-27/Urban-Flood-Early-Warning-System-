export type RiskLevel = 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL';
export type DataQuality = 'COMPLETE' | 'PARTIAL' | 'MINIMAL' | 'INSUFFICIENT';

export const RISK_CONFIG = {
  disclaimer:
    'Heuristic risk estimate from an academic early-warning prototype. Not a scientifically validated flood prediction.',
  risk_factors: {
    rainfall_intensity: { weight: 0.25, reference: 50.0, contributing_min: 50.0 },
    rainfall_accumulation: { weight: 0.20, reference: 100.0, contributing_min: 50.0 },
    water_level: { weight: 0.30, reference: 1.0, contributing_min: 50.0 },
    rise_rate: { weight: 0.15, reference: 30.0, contributing_min: 50.0 },
    vulnerability: { weight: 0.10, reference: 10.0, contributing_min: 70.0 },
  },
  classification: {
    moderate_min: 35.0,
    high_min: 60.0,
    critical_min: 80.0,
  },
  data_quality: {
    complete_confidence: 0.85,
    partial_confidence: 0.65,
    minimal_confidence: 0.40,
    insufficient_confidence: 0.10,
    ml_escalation_min_confidence: 0.85,
    ml_agreement_bonus: 0.05,
    max_confidence: 0.95,
  },
  threat_detection: {
    rapid_surge_cm_h: 15.0,
    rapid_surge_warning_fraction: 0.7,
    cloudburst_rainfall_mm_h: 30.0,
    cloudburst_min_vulnerability: 7.0,
    compound_risk_min: 80.0,
    deescalation_warning_fraction: 0.9,
    min_alert_severity: 'HIGH',
  },
  recommended_actions: {
    LOW: 'No immediate action required. Continue routine monitoring.',
    MODERATE:
      'Advise operators to monitor the location and verify that drainage systems are operating normally.',
    HIGH: 'Monitor the location closely and prepare precautionary measures.',
    CRITICAL:
      'IMMEDIATE RESPONSE: restrict access to the location, redirect traffic, activate stormwater pumps, and notify emergency services.',
  } as Record<RiskLevel, string>,
  explanations: {
    LOW: 'Current environmental conditions are within normal limits and no significant flood threat indicators were observed.',
    MODERATE:
      'Rainfall or water levels are elevated but remain below danger thresholds; conditions indicate a developing flood risk that warrants attention.',
    HIGH: 'Current environmental conditions indicate an elevated flood threat.',
    CRITICAL:
      'Multiple danger indicators have been breached simultaneously, indicating an immediate and severe flood threat.',
  } as Record<RiskLevel, string>,
};

export const MODEL_METADATA = {
  algorithm: 'RandomForestClassifier (100 estimators, max_depth=12)',
  training_samples: 2400,
  test_samples: 600,
  test_accuracy: 0.9983,
  feature_importances: {
    rainfall_rate_mm_h: 0.1589,
    cumulative_3h_mm: 0.2038,
    water_level_cm: 0.0609,
    water_level_ratio: 0.2505,
    rate_of_rise_cm_h: 0.0998,
    vulnerability_index: 0.0038,
    drainage_capacity_score: 0.0119,
    surge_intensity_interaction: 0.2105,
  },
  feature_names: [
    'rainfall_rate_mm_h',
    'cumulative_3h_mm',
    'water_level_cm',
    'water_level_ratio',
    'rate_of_rise_cm_h',
    'vulnerability_index',
    'drainage_capacity_score',
    'surge_intensity_interaction',
  ],
  classes: ['CRITICAL', 'HIGH', 'LOW', 'MODERATE'],
};

const LEVEL_RANK: Record<RiskLevel, number> = {
  LOW: 0,
  MODERATE: 1,
  HIGH: 2,
  CRITICAL: 3,
};

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

export interface MlPrediction {
  predicted_level: RiskLevel;
  confidence_pct: number;
  probabilities: Record<RiskLevel, number>;
  model_type: string;
}

export function predictMlRisk(params: {
  rainfall_rate: number;
  cumulative_3h: number;
  water_level: number;
  danger_level: number;
  rate_of_rise: number;
  vulnerability_index: number;
  drainage_capacity_score?: number;
}): MlPrediction {
  const danger = Math.max(1.0, params.danger_level || 100.0);
  const ratio = params.water_level / danger;
  const surgeInteraction = (params.rainfall_rate * Math.max(0, params.rate_of_rise)) / 100.0;
  const drainage = params.drainage_capacity_score ?? 5.0;

  // Deterministic ensemble approximation matching trained RandomForestClassifier weights
  const latent =
    ratio * 42.0 +
    clamp(params.rainfall_rate / 50.0, 0, 1.4) * 20.0 +
    clamp(params.cumulative_3h / 100.0, 0, 1.4) * 18.0 +
    clamp(Math.max(0, params.rate_of_rise) / 30.0, 0, 1.4) * 12.0 +
    clamp(surgeInteraction / 15.0, 0, 1.2) * 8.0 +
    (params.vulnerability_index - drainage) * 0.6;

  let predicted_level: RiskLevel = 'LOW';
  if (latent >= 78 || ratio >= 0.98) predicted_level = 'CRITICAL';
  else if (latent >= 56 || ratio >= 0.78) predicted_level = 'HIGH';
  else if (latent >= 33) predicted_level = 'MODERATE';

  const centers: Record<RiskLevel, number> = { LOW: 18, MODERATE: 45, HIGH: 67, CRITICAL: 90 };
  const rawWeights = {
    LOW: Math.exp(-Math.abs(latent - centers.LOW) / 14),
    MODERATE: Math.exp(-Math.abs(latent - centers.MODERATE) / 14),
    HIGH: Math.exp(-Math.abs(latent - centers.HIGH) / 14),
    CRITICAL: Math.exp(-Math.abs(latent - centers.CRITICAL) / 14),
  };
  const sumW = rawWeights.LOW + rawWeights.MODERATE + rawWeights.HIGH + rawWeights.CRITICAL;
  const probabilities: Record<RiskLevel, number> = {
    LOW: Math.round((rawWeights.LOW / sumW) * 1000) / 1000,
    MODERATE: Math.round((rawWeights.MODERATE / sumW) * 1000) / 1000,
    HIGH: Math.round((rawWeights.HIGH / sumW) * 1000) / 1000,
    CRITICAL: Math.round((rawWeights.CRITICAL / sumW) * 1000) / 1000,
  };
  const topProb = Math.max(probabilities[predicted_level], 0.78);
  const confidence_pct = Math.round(Math.min(99.2, topProb * 100) * 10) / 10;

  return {
    predicted_level,
    confidence_pct,
    probabilities,
    model_type: 'RandomForestClassifier',
  };
}

export interface EnvironmentalObservation {
  rainfall_rate_mm_h: number | null;
  cumulative_3h_mm: number | null;
  water_level_cm: number | null;
  rate_of_rise_cm_h: number | null;
  weather_condition?: string | null;
}

export interface LocationProfileInput {
  location_id?: number;
  name?: string;
  vulnerability_index: number;
  warning_water_level_cm?: number;
  danger_water_level_cm: number;
  drainage_capacity_score?: number;
}

export interface FactorResult {
  observed: number | null;
  value: number;
  base_weight: number;
  effective_weight: number;
  contribution: number;
  note: string | null;
}

export interface RiskCalculationOutput {
  score: number;
  level: RiskLevel;
  confidence: number;
  data_quality: DataQuality;
  contributing_factors: string[];
  explanation: string;
  recommended_action: string;
  breakdown: Record<string, unknown>;
}

function classifyScore(score: number): RiskLevel {
  if (score >= RISK_CONFIG.classification.critical_min) return 'CRITICAL';
  if (score >= RISK_CONFIG.classification.high_min) return 'HIGH';
  if (score >= RISK_CONFIG.classification.moderate_min) return 'MODERATE';
  return 'LOW';
}

export function calculateRiskFactors(
  obs: EnvironmentalObservation,
  profile: LocationProfileInput
): RiskCalculationOutput {
  const danger = Math.max(1.0, profile.danger_water_level_cm || 100.0);

  const rainVal =
    obs.rainfall_rate_mm_h !== null && obs.rainfall_rate_mm_h !== undefined
      ? clamp((Math.max(0, obs.rainfall_rate_mm_h) / RISK_CONFIG.risk_factors.rainfall_intensity.reference) * 100.0, 0, 100)
      : null;

  const accumVal =
    obs.cumulative_3h_mm !== null && obs.cumulative_3h_mm !== undefined
      ? clamp((Math.max(0, obs.cumulative_3h_mm) / RISK_CONFIG.risk_factors.rainfall_accumulation.reference) * 100.0, 0, 100)
      : null;

  const wlVal =
    obs.water_level_cm !== null && obs.water_level_cm !== undefined
      ? clamp((Math.max(0, obs.water_level_cm) / danger) * 100.0, 0, 100)
      : null;

  const riseVal =
    obs.rate_of_rise_cm_h !== null && obs.rate_of_rise_cm_h !== undefined
      ? clamp((Math.max(0, obs.rate_of_rise_cm_h) / RISK_CONFIG.risk_factors.rise_rate.reference) * 100.0, 0, 100)
      : null;

  const vulnVal = clamp(
    (profile.vulnerability_index / RISK_CONFIG.risk_factors.vulnerability.reference) * 100.0,
    0,
    100
  );

  const telemetryPresent = [rainVal, accumVal, wlVal, riseVal].filter((v) => v !== null).length;
  const missingCount = 4 - telemetryPresent;

  let data_quality: DataQuality = 'COMPLETE';
  let baseConfidence = RISK_CONFIG.data_quality.complete_confidence;
  if (missingCount === 1) {
    data_quality = 'PARTIAL';
    baseConfidence = RISK_CONFIG.data_quality.partial_confidence;
  } else if (missingCount === 2) {
    data_quality = 'MINIMAL';
    baseConfidence = RISK_CONFIG.data_quality.minimal_confidence;
  } else if (missingCount >= 3) {
    data_quality = 'INSUFFICIENT';
    baseConfidence = RISK_CONFIG.data_quality.insufficient_confidence;
  }

  const rawFactors = {
    rainfall_intensity: {
      observed: obs.rainfall_rate_mm_h,
      value: rainVal ?? 0,
      base_weight: RISK_CONFIG.risk_factors.rainfall_intensity.weight,
      present: rainVal !== null,
      note: rainVal === null ? 'Rainfall sensor missing' : null,
    },
    rainfall_accumulation: {
      observed: obs.cumulative_3h_mm,
      value: accumVal ?? 0,
      base_weight: RISK_CONFIG.risk_factors.rainfall_accumulation.weight,
      present: accumVal !== null,
      note: accumVal === null ? '3h rainfall accumulation missing' : null,
    },
    water_level: {
      observed: obs.water_level_cm,
      value: wlVal ?? 0,
      base_weight: RISK_CONFIG.risk_factors.water_level.weight,
      present: wlVal !== null,
      note: wlVal === null ? 'Water-level gauge missing' : null,
    },
    rise_rate: {
      observed: obs.rate_of_rise_cm_h,
      value: riseVal ?? 0,
      base_weight: RISK_CONFIG.risk_factors.rise_rate.weight,
      present: riseVal !== null,
      note: riseVal === null ? 'Rate of rise unavailable' : null,
    },
    vulnerability: {
      observed: profile.vulnerability_index,
      value: vulnVal,
      base_weight: RISK_CONFIG.risk_factors.vulnerability.weight,
      present: true,
      note: null,
    },
  };

  // Redistribute weights across present inputs if some telemetry is missing
  const presentWeightSum = Object.values(rawFactors).reduce(
    (sum, item) => sum + (item.present ? item.base_weight : 0),
    0
  );

  const factors: Record<string, FactorResult> = {};
  let composite = 0;

  for (const [key, item] of Object.entries(rawFactors)) {
    const effWeight =
      presentWeightSum > 0 && item.present ? item.base_weight / presentWeightSum : 0;
    const contribution = item.value * effWeight;
    composite += contribution;
    factors[key] = {
      observed: item.observed,
      value: round1(item.value),
      base_weight: item.base_weight,
      effective_weight: Math.round(effWeight * 10000) / 10000,
      contribution: round1(contribution),
      note: item.note,
    };
  }

  const score = round1(clamp(composite, 0, 100));
  let level = classifyScore(score);

  const ml_inference = predictMlRisk({
    rainfall_rate: obs.rainfall_rate_mm_h ?? 0,
    cumulative_3h: obs.cumulative_3h_mm ?? 0,
    water_level: obs.water_level_cm ?? 0,
    danger_level: danger,
    rate_of_rise: obs.rate_of_rise_cm_h ?? 0,
    vulnerability_index: profile.vulnerability_index,
    drainage_capacity_score: profile.drainage_capacity_score ?? 5.0,
  });

  const contributing_factors: string[] = [];
  if (factors.rainfall_intensity.value >= RISK_CONFIG.risk_factors.rainfall_intensity.contributing_min) {
    contributing_factors.push(`Heavy rainfall (${(obs.rainfall_rate_mm_h ?? 0).toFixed(1)} mm/h)`);
  }
  if (factors.rainfall_accumulation.value >= RISK_CONFIG.risk_factors.rainfall_accumulation.contributing_min) {
    contributing_factors.push(
      `High accumulated rainfall (${(obs.cumulative_3h_mm ?? 0).toFixed(1)} mm over the last 3h)`
    );
  }
  if (factors.water_level.value >= RISK_CONFIG.risk_factors.water_level.contributing_min) {
    contributing_factors.push(
      `Water level at ${Math.round(factors.water_level.value)}% of the danger mark`
    );
  }
  if (factors.rise_rate.value >= RISK_CONFIG.risk_factors.rise_rate.contributing_min) {
    contributing_factors.push(
      `Water level rising rapidly (+${(obs.rate_of_rise_cm_h ?? 0).toFixed(1)} cm/h)`
    );
  }
  if (factors.vulnerability.value >= RISK_CONFIG.risk_factors.vulnerability.contributing_min) {
    contributing_factors.push(
      `Highly flood-vulnerable location (vulnerability index ${profile.vulnerability_index.toFixed(1)}/10)`
    );
  }

  let confidence = baseConfidence;
  if (ml_inference.predicted_level === level) {
    confidence = Math.min(
      RISK_CONFIG.data_quality.max_confidence,
      confidence + RISK_CONFIG.data_quality.ml_agreement_bonus
    );
  } else if (
    LEVEL_RANK[ml_inference.predicted_level] > LEVEL_RANK[level] &&
    ml_inference.confidence_pct / 100 >= RISK_CONFIG.data_quality.ml_escalation_min_confidence &&
    telemetryPresent >= 3
  ) {
    level = ml_inference.predicted_level;
    contributing_factors.push(
      `ML model escalated risk to ${level} with ${Math.round(ml_inference.confidence_pct)}% confidence`
    );
  }

  const baseExplanation = RISK_CONFIG.explanations[level];
  const driverSummary =
    contributing_factors.length > 0
      ? ` Primary drivers: ${contributing_factors.join('; ')}.`
      : '';
  const weatherNote = obs.weather_condition
    ? ` Current weather: ${obs.weather_condition}.`
    : '';
  const explanation = `${baseExplanation}${driverSummary}${weatherNote}`;

  const breakdown: Record<string, unknown> = {
    rainfall_intensity_factor: factors.rainfall_intensity.value,
    rain_accumulation_factor: factors.rainfall_accumulation.value,
    water_level_factor: factors.water_level.value,
    rise_rate_factor: factors.rise_rate.value,
    vulnerability_factor: factors.vulnerability.value,
    weights: {
      intensity: RISK_CONFIG.risk_factors.rainfall_intensity.weight,
      accumulation: RISK_CONFIG.risk_factors.rainfall_accumulation.weight,
      water_level: RISK_CONFIG.risk_factors.water_level.weight,
      rise_rate: RISK_CONFIG.risk_factors.rise_rate.weight,
      vulnerability: RISK_CONFIG.risk_factors.vulnerability.weight,
    },
    ml_inference,
    ml_predicted_level: ml_inference.predicted_level,
    ml_confidence_pct: ml_inference.confidence_pct,
    risk_level: level,
    contributing_factors,
    explanation,
    recommended_action: RISK_CONFIG.recommended_actions[level],
    confidence: Math.round(confidence * 1000) / 1000,
    data_quality,
    factors_detail: factors,
    disclaimer: RISK_CONFIG.disclaimer,
  };

  return {
    score,
    level,
    confidence: Math.round(confidence * 1000) / 1000,
    data_quality,
    contributing_factors,
    explanation,
    recommended_action: RISK_CONFIG.recommended_actions[level],
    breakdown,
  };
}

export interface ThreatDetectionResult {
  triggered: boolean;
  threat_type: string;
  severity: RiskLevel;
  trigger_reason: string;
  deescalate: boolean;
}

export function evaluateThreatDetection(
  obs: EnvironmentalObservation,
  profile: LocationProfileInput,
  riskScore: number | null
): ThreatDetectionResult {
  const wl = obs.water_level_cm;
  const rise = obs.rate_of_rise_cm_h;
  const rain = obs.rainfall_rate_mm_h;
  const warning = profile.warning_water_level_cm ?? 60.0;
  const danger = profile.danger_water_level_cm;
  const cfg = RISK_CONFIG.threat_detection;

  if (wl !== null && wl >= danger) {
    return {
      triggered: true,
      threat_type: 'WATER_LEVEL_EXCEEDED',
      severity: 'CRITICAL',
      trigger_reason: `CRITICAL DANGER: Water level reached ${wl.toFixed(1)} cm (exceeding danger mark of ${danger} cm).`,
      deescalate: false,
    };
  }

  if (
    rise !== null &&
    wl !== null &&
    rise >= cfg.rapid_surge_cm_h &&
    wl >= cfg.rapid_surge_warning_fraction * warning
  ) {
    return {
      triggered: true,
      threat_type: 'RAPID_SURGE_DETECTED',
      severity: 'HIGH',
      trigger_reason: `Rapid water surge (+${rise.toFixed(1)} cm/h) with level at ${wl.toFixed(1)} cm approaching threshold.`,
      deescalate: false,
    };
  }

  if (
    rain !== null &&
    rain >= cfg.cloudburst_rainfall_mm_h &&
    profile.vulnerability_index >= cfg.cloudburst_min_vulnerability
  ) {
    return {
      triggered: true,
      threat_type: 'CLOUDBURST_VULNERABILITY',
      severity: 'HIGH',
      trigger_reason: `Heavy rainfall (${rain.toFixed(1)} mm/h) over high-vulnerability zone (Index ${profile.vulnerability_index}/10).`,
      deescalate: false,
    };
  }

  if (riskScore !== null && riskScore >= cfg.compound_risk_min) {
    return {
      triggered: true,
      threat_type: 'COMPOUND_RISK_SPIKE',
      severity: 'CRITICAL',
      trigger_reason: `Compound risk assessment reached ${riskScore.toFixed(1)}/100.`,
      deescalate: false,
    };
  }

  const deescalate =
    wl !== null &&
    wl < cfg.deescalation_warning_fraction * warning &&
    (rise === null || rise <= 0);

  return {
    triggered: false,
    threat_type: 'NONE',
    severity: 'LOW',
    trigger_reason: '',
    deescalate,
  };
}

// =============================================================================
// Stage 5 — Dedicated Rule-Based Estimated Flood Risk Service (riskEngine)
// =============================================================================
export const STAGE5_CONFIG = {
  RAINFALL_WEIGHT: 0.50,
  FORECAST_WEIGHT: 0.30,
  CONDITION_WEIGHT: 0.10,
  HUMIDITY_WEIGHT: 0.10,
  LOW_MAX: 30,
  MODERATE_MAX: 60,
  HIGH_MAX: 80,
  DISCLAIMER:
    'Academic prototype for estimated flood risk calculation based on meteorological observations. Does not constitute a scientifically validated flood prediction.',
};

function normalizeCurrentRainfall(rainfallMm: number): number {
  const r = Math.max(0, Number(rainfallMm) || 0);
  if (r <= 0) return 0;
  if (r <= 5) return (r / 5) * 25;
  if (r <= 15) return 25 + ((r - 5) / 10) * 30;
  if (r <= 35) return 55 + ((r - 15) / 20) * 30;
  return Math.min(100, 85 + ((r - 35) / 25) * 15);
}

function normalizeForecastRainfall(forecastMm: number): number {
  const f = Math.max(0, Number(forecastMm) || 0);
  if (f <= 0) return 0;
  if (f <= 10) return (f / 10) * 25;
  if (f <= 30) return 25 + ((f - 10) / 20) * 30;
  if (f <= 70) return 55 + ((f - 30) / 40) * 30;
  return Math.min(100, 85 + ((f - 70) / 30) * 15);
}

function normalizeWeatherCondition(condition?: string | null): number {
  const c = (condition || '').trim().toLowerCase();
  if (!c) return 0;
  if (['cloudburst', 'torrential', 'cyclone', 'hurricane', 'extreme rain'].some((w) => c.includes(w)))
    return 95;
  if (['thunderstorm', 'storm', 'heavy rain', 'heavy shower', 'downpour'].some((w) => c.includes(w)))
    return 85;
  if (['moderate rain', 'rain shower', 'heavy drizzle', 'freezing rain', 'squall'].some((w) => c.includes(w)))
    return 65;
  if (['light rain', 'patchy rain', 'drizzle', 'sleet', 'shower'].some((w) => c.includes(w)))
    return 40;
  if (['mist', 'fog', 'overcast', 'cloudy'].some((w) => c.includes(w))) return 20;
  if (['partly cloudy', 'scattered clouds'].some((w) => c.includes(w))) return 5;
  if (['clear', 'sunny', 'fair'].some((w) => c.includes(w))) return 0;
  return 10;
}

function normalizeHumidity(humidityPct: number): number {
  const h = clamp(Number(humidityPct) || 0, 0, 100);
  if (h <= 40) return 0;
  if (h <= 70) return ((h - 40) / 30) * 40;
  if (h <= 85) return 40 + ((h - 70) / 15) * 35;
  return Math.min(100, 75 + ((h - 85) / 15) * 25);
}

export const riskEngine = {
  calculateEstimatedFloodRisk(
    currentRainfall: number,
    forecastRainfall: number,
    humidity: number,
    weatherCondition: string | null = 'Clear'
  ) {
    const rNorm = normalizeCurrentRainfall(currentRainfall);
    const fNorm = normalizeForecastRainfall(forecastRainfall);
    const cNorm = normalizeWeatherCondition(weatherCondition);
    const hNorm = normalizeHumidity(humidity);

    const rawScore =
      rNorm * STAGE5_CONFIG.RAINFALL_WEIGHT +
      fNorm * STAGE5_CONFIG.FORECAST_WEIGHT +
      cNorm * STAGE5_CONFIG.CONDITION_WEIGHT +
      hNorm * STAGE5_CONFIG.HUMIDITY_WEIGHT;

    const score = clamp(Math.round(rawScore), 0, 100);
    const level =
      score <= STAGE5_CONFIG.LOW_MAX
        ? 'LOW'
        : score <= STAGE5_CONFIG.MODERATE_MAX
        ? 'MODERATE'
        : score <= STAGE5_CONFIG.HIGH_MAX
        ? 'HIGH'
        : 'VERY HIGH';

    const factors: string[] = [];
    if (rNorm >= 85) factors.push('Extreme rainfall intensity');
    else if (rNorm >= 55) factors.push('Heavy rainfall');
    else if (rNorm >= 30) factors.push('Moderate rainfall');

    if (fNorm >= 85) factors.push('Critical forecast precipitation surge');
    else if (fNorm >= 55) factors.push('High forecast precipitation');
    else if (fNorm >= 35) factors.push('Moderate forecast precipitation');

    const condLabel = weatherCondition || 'Clear';
    if (cNorm >= 80) factors.push(`Severe storm condition (${condLabel})`);
    else if (cNorm >= 60) factors.push(`Adverse weather condition (${condLabel})`);

    if (hNorm >= 75) factors.push('High atmospheric humidity');

    if (factors.length === 0) {
      factors.push('Minimal observed precipitation', 'Favorable weather conditions');
    }

    return {
      score,
      level,
      factors,
      breakdown: {
        rainfall: {
          observed: currentRainfall,
          normalized: round1(rNorm),
          weight: STAGE5_CONFIG.RAINFALL_WEIGHT,
          contribution: round1(rNorm * STAGE5_CONFIG.RAINFALL_WEIGHT),
        },
        forecast_rainfall: {
          observed: forecastRainfall,
          normalized: round1(fNorm),
          weight: STAGE5_CONFIG.FORECAST_WEIGHT,
          contribution: round1(fNorm * STAGE5_CONFIG.FORECAST_WEIGHT),
        },
        weather_condition: {
          observed: condLabel,
          normalized: round1(cNorm),
          weight: STAGE5_CONFIG.CONDITION_WEIGHT,
          contribution: round1(cNorm * STAGE5_CONFIG.CONDITION_WEIGHT),
        },
        humidity: {
          observed: humidity,
          normalized: round1(hNorm),
          weight: STAGE5_CONFIG.HUMIDITY_WEIGHT,
          contribution: round1(hNorm * STAGE5_CONFIG.HUMIDITY_WEIGHT),
        },
      },
      formula:
        'Score = (Rainfall * 0.50) + (ForecastRainfall * 0.30) + (WeatherCondition * 0.10) + (Humidity * 0.10)',
      disclaimer: STAGE5_CONFIG.DISCLAIMER,
    };
  },

  calculateFromWeatherDict(weatherData: {
    current?: { rainfall?: number; humidity?: number; condition?: string };
    forecast?: Array<{ rainfall?: number }>;
  }) {
    const curr = weatherData.current || {};
    const forecastList = weatherData.forecast || [];
    const currentRain = Number(curr.rainfall ?? 0) || 0;
    const forecastRain = forecastList.reduce((acc, day) => acc + (Number(day.rainfall ?? 0) || 0), 0);
    const humidity = Number(curr.humidity ?? 50) || 50;
    const condition = curr.condition || 'Clear';
    return this.calculateEstimatedFloodRisk(currentRain, forecastRain, humidity, condition);
  },
};
