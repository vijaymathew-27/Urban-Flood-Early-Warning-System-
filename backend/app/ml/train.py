"""
Standalone training script for the Urban Flood Risk Random Forest Classifier.
Generates a representative synthetic urban hydrology dataset and exports trained model weights.
"""

from pathlib import Path
import json
import random
import numpy as np

WEIGHTS_DIR = Path(__file__).resolve().parent / "weights"
MODEL_FILE = WEIGHTS_DIR / "flood_risk_model.joblib"
METADATA_FILE = WEIGHTS_DIR / "model_metadata.json"

from app.ml.feature_engineering import FEATURE_COLUMNS, extract_features, feature_dict_to_vector


def generate_synthetic_dataset(n_samples: int = 2500):
    """Generates synthetic urban flood hydrology training records."""
    random.seed(42)
    np.random.seed(42)

    X = []
    y = []

    # Distribution:
    # 45% LOW, 25% MODERATE, 18% HIGH, 12% CRITICAL
    categories = [
        ("LOW", int(n_samples * 0.45)),
        ("MODERATE", int(n_samples * 0.25)),
        ("HIGH", int(n_samples * 0.18)),
        ("CRITICAL", int(n_samples * 0.12)),
    ]

    for label, count in categories:
        for _ in range(count):
            if label == "LOW":
                rain = max(0.0, float(np.random.exponential(scale=3.0)))
                accum_3h = rain * float(np.random.uniform(1.0, 2.5))
                danger = float(np.random.uniform(90.0, 150.0))
                wl = float(np.random.uniform(5.0, 0.45 * danger))
                rise = float(np.random.normal(loc=0.0, scale=3.0))
                vuln = float(np.random.uniform(2.0, 7.0))
                drain = float(np.random.uniform(5.0, 9.0))

            elif label == "MODERATE":
                rain = float(np.random.uniform(10.0, 30.0))
                accum_3h = float(np.random.uniform(25.0, 55.0))
                danger = float(np.random.uniform(90.0, 150.0))
                wl = float(np.random.uniform(0.45 * danger, 0.75 * danger))
                rise = float(np.random.uniform(3.0, 14.0))
                vuln = float(np.random.uniform(3.0, 8.0))
                drain = float(np.random.uniform(4.0, 8.0))

            elif label == "HIGH":
                rain = float(np.random.uniform(28.0, 60.0))
                accum_3h = float(np.random.uniform(50.0, 95.0))
                danger = float(np.random.uniform(90.0, 150.0))
                wl = float(np.random.uniform(0.75 * danger, 1.05 * danger))
                rise = float(np.random.uniform(12.0, 28.0))
                vuln = float(np.random.uniform(5.0, 9.5))
                drain = float(np.random.uniform(2.0, 6.0))

            else:  # CRITICAL
                rain = float(np.random.uniform(45.0, 90.0))
                accum_3h = float(np.random.uniform(80.0, 160.0))
                danger = float(np.random.uniform(90.0, 150.0))
                # Often breaches danger mark or surges extremely fast
                wl = float(np.random.uniform(0.95 * danger, 1.40 * danger))
                rise = float(np.random.uniform(20.0, 50.0))
                vuln = float(np.random.uniform(6.5, 10.0))
                drain = float(np.random.uniform(1.0, 5.0))

            feat = extract_features(
                rainfall_rate=rain,
                cumulative_3h=accum_3h,
                water_level=wl,
                danger_water_level=danger,
                rate_of_rise=rise,
                vulnerability_index=vuln,
                drainage_capacity_score=drain
            )
            vec = feature_dict_to_vector(feat)
            X.append(vec)
            y.append(label)

    return np.array(X), np.array(y)


def train_and_export():
    import joblib
    from sklearn.ensemble import RandomForestClassifier
    from sklearn.model_selection import train_test_split
    from sklearn.metrics import classification_report, accuracy_score

    print("Generating synthetic urban hydrology dataset...")
    X, y = generate_synthetic_dataset(n_samples=3000)

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=y
    )

    print(f"Training Random Forest on {len(X_train)} samples...")
    clf = RandomForestClassifier(
        n_estimators=100,
        max_depth=12,
        min_samples_split=4,
        random_state=42,
        n_jobs=-1
    )
    clf.fit(X_train, y_train)

    y_pred = clf.predict(X_test)
    acc = accuracy_score(y_test, y_pred)
    print(f"Validation Accuracy: {acc * 100.0:.2f}%")
    print("\nClassification Report:\n", classification_report(y_test, y_pred))

    WEIGHTS_DIR.mkdir(parents=True, exist_ok=True)
    joblib.dump(clf, MODEL_FILE)
    print(f"Saved model weights to: {MODEL_FILE}")

    feature_importances = {
        name: round(float(imp), 4)
        for name, imp in zip(FEATURE_COLUMNS, clf.feature_importances_)
    }

    metadata = {
        "algorithm": "RandomForestClassifier (100 estimators, max_depth=12)",
        "training_samples": len(X_train),
        "test_samples": len(X_test),
        "test_accuracy": round(float(acc), 4),
        "feature_importances": feature_importances,
        "feature_names": FEATURE_COLUMNS,
        "classes": list(clf.classes_)
    }

    with open(METADATA_FILE, "w") as f:
        json.dump(metadata, f, indent=2)

    print(f"Saved metadata to: {METADATA_FILE}")
    return acc


if __name__ == "__main__":
    train_and_export()
