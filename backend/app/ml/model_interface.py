from abc import ABC, abstractmethod
from typing import Dict, Any, List


class RiskPredictor(ABC):
    """Abstract interface defining the prediction protocol for Flood Risk ML models."""

    @abstractmethod
    def predict_risk(self, features: Dict[str, float]) -> Dict[str, Any]:
        """
        Given extracted hydrological and site vulnerability features,
        predicts risk classification and confidence level.

        Returns:
            dict containing:
                - predicted_level: 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL'
                - confidence: float (0.0 to 1.0)
                - probabilities: Dict[str, float]
                - model_type: str
                - features_used: Dict[str, float]
        """
        pass

    @abstractmethod
    def get_feature_names(self) -> List[str]:
        """Returns the list of expected input feature names in order."""
        pass
