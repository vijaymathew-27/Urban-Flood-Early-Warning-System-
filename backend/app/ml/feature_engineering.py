from typing import Dict, List, Any


FEATURE_COLUMNS: List[str] = [
    "rainfall_rate_mm_h",
    "cumulative_3h_mm",
    "water_level_cm",
    "water_level_ratio",
    "rate_of_rise_cm_h",
    "vulnerability_index",
    "drainage_capacity_score",
    "surge_intensity_interaction"
]


def extract_features(
    rainfall_rate: float,
    cumulative_3h: float,
    water_level: float,
    danger_water_level: float,
    rate_of_rise: float,
    vulnerability_index: float,
    drainage_capacity_score: float = 5.0
) -> Dict[str, float]:
    """
    Extracts and standardizes normalized hydrological features for ML inference and training.
    """
    safe_danger = max(1.0, float(danger_water_level))
    wl_ratio = round(float(water_level) / safe_danger, 4)
    interaction = round((float(rainfall_rate) * max(0.0, float(rate_of_rise))) / 100.0, 4)

    return {
        "rainfall_rate_mm_h": round(float(rainfall_rate), 2),
        "cumulative_3h_mm": round(float(cumulative_3h), 2),
        "water_level_cm": round(float(water_level), 2),
        "water_level_ratio": wl_ratio,
        "rate_of_rise_cm_h": round(float(rate_of_rise), 2),
        "vulnerability_index": round(float(vulnerability_index), 2),
        "drainage_capacity_score": round(float(drainage_capacity_score), 2),
        "surge_intensity_interaction": interaction
    }


def feature_dict_to_vector(features: Dict[str, float]) -> List[float]:
    """Converts a feature dictionary to an ordered feature vector matching FEATURE_COLUMNS."""
    return [float(features.get(col, 0.0)) for col in FEATURE_COLUMNS]
