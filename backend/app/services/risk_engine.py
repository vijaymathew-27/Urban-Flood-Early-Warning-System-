"""Stage 5 — Dedicated Flood Risk Calculation Engine (riskEngine).

Transparent, rule-based estimated flood-risk calculation using weather information.
Academic prototype — does NOT claim scientifically validated flood prediction.
Result terminology: ESTIMATED FLOOD RISK.

Score & Classification:
  0–30   LOW
  31–60  MODERATE
  61–80  HIGH
  81–100 VERY HIGH

Weighting:
  Current Rainfall:  50% (0.50)
  Forecast Rainfall: 30% (0.30)
  Weather Condition: 10% (0.10)
  Humidity:          10% (0.10)
"""

from dataclasses import dataclass
from typing import Dict, Any, List, Optional


@dataclass(frozen=True)
class RiskEngineWeightsConfig:
    """Clearly documented weighting configuration for Estimated Flood Risk.

    Academic prototype weights:
    - Current Rainfall:  50%
    - Forecast Rainfall: 30%
    - Weather Condition: 10%
    - Humidity:          10%
    Total = 100%
    """
    RAINFALL_WEIGHT: float = 0.50
    FORECAST_WEIGHT: float = 0.30
    CONDITION_WEIGHT: float = 0.10
    HUMIDITY_WEIGHT: float = 0.10

    # Score Classification Thresholds
    LOW_MAX: int = 30
    MODERATE_MAX: int = 60
    HIGH_MAX: int = 80
    VERY_HIGH_MAX: int = 100

    DISCLAIMER: str = (
        "Academic prototype for estimated flood risk calculation based on meteorological observations. "
        "Does not constitute a scientifically validated flood prediction."
    )


# Active singleton config
CONFIG = RiskEngineWeightsConfig()


class RiskEngineService:
    """Dedicated rule-based estimated flood risk service."""

    def __init__(self, config: RiskEngineWeightsConfig = CONFIG):
        self.config = config

    def normalize_current_rainfall(self, rainfall_mm: float) -> float:
        """Normalizes current rainfall (mm or mm/h) to 0-100 scale.

        Piecewise mapping:
        - 0 mm: 0
        - 0-5 mm: 0 - 25 (light)
        - 5-15 mm: 25 - 55 (moderate)
        - 15-35 mm: 55 - 85 (heavy)
        - >35 mm: 85 - 100 (extreme/cloudburst)
        """
        r = max(0.0, float(rainfall_mm or 0.0))
        if r <= 0.0:
            return 0.0
        elif r <= 5.0:
            return (r / 5.0) * 25.0
        elif r <= 15.0:
            return 25.0 + ((r - 5.0) / 10.0) * 30.0
        elif r <= 35.0:
            return 55.0 + ((r - 15.0) / 20.0) * 30.0
        else:
            return min(100.0, 85.0 + ((r - 35.0) / 25.0) * 15.0)

    def normalize_forecast_rainfall(self, forecast_mm: float) -> float:
        """Normalizes forecast precipitation (cumulative mm) to 0-100 scale.

        Piecewise mapping:
        - 0 mm: 0
        - 0-10 mm: 0 - 25
        - 10-30 mm: 25 - 55
        - 30-70 mm: 55 - 85
        - >70 mm: 85 - 100
        """
        f = max(0.0, float(forecast_mm or 0.0))
        if f <= 0.0:
            return 0.0
        elif f <= 10.0:
            return (f / 10.0) * 25.0
        elif f <= 30.0:
            return 25.0 + ((f - 10.0) / 20.0) * 30.0
        elif f <= 70.0:
            return 55.0 + ((f - 30.0) / 40.0) * 30.0
        else:
            return min(100.0, 85.0 + ((f - 70.0) / 30.0) * 15.0)

    def normalize_weather_condition(self, condition: Optional[str]) -> float:
        """Normalizes weather condition description to 0-100 severity scale."""
        c = (condition or "").strip().lower()
        if not c:
            return 0.0

        if any(w in c for w in ("cloudburst", "torrential", "cyclone", "hurricane", "extreme rain")):
            return 95.0
        elif any(w in c for w in ("thunderstorm", "storm", "heavy rain", "heavy shower", "downpour")):
            return 85.0
        elif any(w in c for w in ("moderate rain", "rain shower", "heavy drizzle", "freezing rain", "squall")):
            return 65.0
        elif any(w in c for w in ("light rain", "patchy rain", "drizzle", "sleet", "shower")):
            return 40.0
        elif any(w in c for w in ("mist", "fog", "overcast", "cloudy")):
            return 20.0
        elif any(w in c for w in ("partly cloudy", "scattered clouds")):
            return 5.0
        elif any(w in c for w in ("clear", "sunny", "fair")):
            return 0.0
        return 10.0

    def normalize_humidity(self, humidity_pct: float) -> float:
        """Normalizes relative humidity percentage to 0-100 moisture saturation scale."""
        h = max(0.0, min(100.0, float(humidity_pct or 0.0)))
        if h <= 40.0:
            return 0.0
        elif h <= 70.0:
            return ((h - 40.0) / 30.0) * 40.0
        elif h <= 85.0:
            return 40.0 + ((h - 70.0) / 15.0) * 35.0
        else:
            return min(100.0, 75.0 + ((h - 85.0) / 15.0) * 25.0)

    def classify_score(self, score: int) -> str:
        """Maps composite risk score to required discrete level:

        0–30   LOW
        31–60  MODERATE
        61–80  HIGH
        81–100 VERY HIGH
        """
        if score <= self.config.LOW_MAX:
            return "LOW"
        elif score <= self.config.MODERATE_MAX:
            return "MODERATE"
        elif score <= self.config.HIGH_MAX:
            return "HIGH"
        else:
            return "VERY HIGH"

    def identify_contributing_factors(
        self,
        rainfall_factor: float,
        forecast_factor: float,
        condition_factor: float,
        humidity_factor: float,
        raw_rainfall: float,
        raw_forecast: float,
        condition_text: str,
    ) -> List[str]:
        """Identifies the major factors contributing significantly to the estimated risk score."""
        factors: List[str] = []

        # Current Rainfall factor
        if rainfall_factor >= 85.0:
            factors.append("Extreme rainfall intensity")
        elif rainfall_factor >= 55.0:
            factors.append("Heavy rainfall")
        elif rainfall_factor >= 30.0:
            factors.append("Moderate rainfall")

        # Forecast Rainfall factor
        if forecast_factor >= 85.0:
            factors.append("Critical forecast precipitation surge")
        elif forecast_factor >= 55.0:
            factors.append("High forecast precipitation")
        elif forecast_factor >= 35.0:
            factors.append("Moderate forecast precipitation")

        # Weather Condition factor
        if condition_factor >= 80.0:
            factors.append(f"Severe storm condition ({condition_text})")
        elif condition_factor >= 60.0:
            factors.append(f"Adverse weather condition ({condition_text})")

        # Humidity factor
        if humidity_factor >= 75.0:
            factors.append("High atmospheric humidity")

        # Fallback if no strong aggravating factor
        if not factors:
            factors.append("Minimal observed precipitation")
            factors.append("Favorable weather conditions")

        return factors

    def calculate_estimated_flood_risk(
        self,
        current_rainfall: float,
        forecast_rainfall: float,
        humidity: float,
        weather_condition: Optional[str] = "Clear",
    ) -> Dict[str, Any]:
        """Calculates the Estimated Flood Risk based on meteorological inputs.

        Returns:
        {
          "score": 72,
          "level": "HIGH",
          "factors": [
            "Heavy rainfall",
            "High forecast precipitation"
          ],
          "breakdown": { ... },
          "disclaimer": "..."
        }
        """
        r_norm = self.normalize_current_rainfall(current_rainfall)
        f_norm = self.normalize_forecast_rainfall(forecast_rainfall)
        c_norm = self.normalize_weather_condition(weather_condition)
        h_norm = self.normalize_humidity(humidity)

        raw_score = (
            (r_norm * self.config.RAINFALL_WEIGHT) +
            (f_norm * self.config.FORECAST_WEIGHT) +
            (c_norm * self.config.CONDITION_WEIGHT) +
            (h_norm * self.config.HUMIDITY_WEIGHT)
        )
        score = max(0, min(100, round(raw_score)))
        level = self.classify_score(score)

        factors = self.identify_contributing_factors(
            rainfall_factor=r_norm,
            forecast_factor=f_norm,
            condition_factor=c_norm,
            humidity_factor=h_norm,
            raw_rainfall=current_rainfall,
            raw_forecast=forecast_rainfall,
            condition_text=weather_condition or "Clear",
        )

        return {
            "score": score,
            "level": level,
            "factors": factors,
            "breakdown": {
                "rainfall": {
                    "observed": current_rainfall,
                    "normalized": round(r_norm, 1),
                    "weight": self.config.RAINFALL_WEIGHT,
                    "contribution": round(r_norm * self.config.RAINFALL_WEIGHT, 1),
                },
                "forecast_rainfall": {
                    "observed": forecast_rainfall,
                    "normalized": round(f_norm, 1),
                    "weight": self.config.FORECAST_WEIGHT,
                    "contribution": round(f_norm * self.config.FORECAST_WEIGHT, 1),
                },
                "weather_condition": {
                    "observed": weather_condition,
                    "normalized": round(c_norm, 1),
                    "weight": self.config.CONDITION_WEIGHT,
                    "contribution": round(c_norm * self.config.CONDITION_WEIGHT, 1),
                },
                "humidity": {
                    "observed": humidity,
                    "normalized": round(h_norm, 1),
                    "weight": self.config.HUMIDITY_WEIGHT,
                    "contribution": round(h_norm * self.config.HUMIDITY_WEIGHT, 1),
                },
            },
            "formula": (
                "Score = (Rainfall * 0.50) + (ForecastRainfall * 0.30) + "
                "(WeatherCondition * 0.10) + (Humidity * 0.10)"
            ),
            "disclaimer": self.config.DISCLAIMER,
        }

    def calculate_from_weather_dict(self, weather_data: Dict[str, Any]) -> Dict[str, Any]:
        """Convenience method to compute estimated risk directly from a WeatherAPI response payload."""
        curr = weather_data.get("current") or {}
        forecast_list = weather_data.get("forecast") or []

        # Current rainfall
        current_rain = float(curr.get("rainfall", 0.0) or 0.0)

        # Total forecast precipitation (sum of next days)
        forecast_rain = sum(float(day.get("rainfall", 0.0) or 0.0) for day in forecast_list)

        # Humidity & condition
        humidity = float(curr.get("humidity", 50.0) or 50.0)
        condition = curr.get("condition") or "Clear"

        return self.calculate_estimated_flood_risk(
            current_rainfall=current_rain,
            forecast_rainfall=forecast_rain,
            humidity=humidity,
            weather_condition=condition,
        )


# Exported instances matching requested name: riskEngine & risk_engine
riskEngine = RiskEngineService()
risk_engine = riskEngine
