import json
import logging
import os
import uuid
from datetime import datetime, timezone
from typing import Dict, List

import joblib
import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split

logger = logging.getLogger(__name__)

MODEL_PATH = os.getenv("UPLIFT_MODEL_PATH", "/app/models/uplift_model.pkl")
META_PATH = MODEL_PATH.replace(".pkl", "_meta.json")
REGISTRY_PATH = MODEL_PATH.replace(".pkl", "_registry.json")
VERSIONS_DIR = MODEL_PATH.replace(".pkl", "_versions")


class UpliftModel:
    def __init__(self):
        self.model = None
        self.trained: bool = False
        self._avg_uplift: float = 0.0
        self._use_fallback: bool = False
        self.model_version = None
        self.registry = self._load_registry()
        self._load()

    def _load_registry(self) -> Dict:
        if os.path.exists(REGISTRY_PATH):
            try:
                with open(REGISTRY_PATH, "r", encoding="utf-8") as handle:
                    return json.load(handle)
            except (OSError, ValueError):
                logger.exception("Could not load uplift registry")
        return {
            "model": "ai_uplift_campaign",
            "active_version": None,
            "previous_version": None,
            "versions": [],
            "rollback_events": [],
        }

    def _write_registry(self) -> None:
        os.makedirs(os.path.dirname(REGISTRY_PATH) or ".", exist_ok=True)
        temporary = REGISTRY_PATH + ".tmp"
        with open(temporary, "w", encoding="utf-8") as handle:
            json.dump(self.registry, handle, ensure_ascii=False, indent=2)
        os.replace(temporary, REGISTRY_PATH)

    def _apply_bundle(self, bundle: Dict) -> None:
        self.model = bundle.get("model")
        self.trained = bool(bundle.get("trained", True))
        self._avg_uplift = float(bundle.get("avg_uplift", 0.0))
        self._use_fallback = bool(bundle.get("use_fallback", False))

    def _load(self) -> None:
        active = self.registry.get("active_version")
        artifact = os.path.join(VERSIONS_DIR, f"{active}.pkl") if active else MODEL_PATH
        if os.path.exists(artifact):
            try:
                data = joblib.load(artifact)
                if isinstance(data, dict) and "trained" in data:
                    self._apply_bundle(data)
                else:
                    # Backward compatibility with the legacy {"model": ...} artifact.
                    self.model = data.get("model") if isinstance(data, dict) else data
                    self.trained = self.model is not None
                self.model_version = active
            except Exception as exc:
                logger.warning("Could not load uplift model: %s", exc)

        if os.path.exists(META_PATH):
            try:
                with open(META_PATH, "r", encoding="utf-8") as handle:
                    meta = json.load(handle)
                if not self.model_version:
                    self._avg_uplift = meta.get("avg_uplift", self._avg_uplift)
                    self._use_fallback = meta.get("use_fallback", self._use_fallback)
                    if self._use_fallback:
                        self.trained = True
            except Exception:
                logger.exception("Could not load uplift metadata")

    def _bundle(self) -> Dict:
        return {
            "model": self.model,
            "trained": self.trained,
            "avg_uplift": self._avg_uplift,
            "use_fallback": self._use_fallback,
        }

    def train(
        self,
        df: pd.DataFrame,
        treatment_col: str,
        outcome_col: str,
        features: List[str],
    ) -> Dict:
        if treatment_col not in df.columns or outcome_col not in df.columns:
            raise ValueError(f"Columns '{treatment_col}' or '{outcome_col}' not found")
        missing = [feature for feature in features if feature not in df.columns]
        if missing:
            raise ValueError(f"Feature columns missing: {missing}")
        if len(df) < 4:
            raise ValueError("At least four observations are required")

        treatment = df[treatment_col].values
        outcome = df[outcome_col].values
        X = df[features].values
        if not (treatment == 1).any() or not (treatment == 0).any():
            raise ValueError("Both treatment and control observations are required")

        train_indices, validation_indices = train_test_split(
            np.arange(len(df)),
            test_size=0.25,
            random_state=42,
            stratify=treatment,
        )
        treatment_train = treatment[train_indices]
        outcome_train = outcome[train_indices]
        X_train = X[train_indices]
        treatment_validation = treatment[validation_indices]
        outcome_validation = outcome[validation_indices]
        X_validation = X[validation_indices]
        if (
            not (treatment_train == 1).any()
            or not (treatment_train == 0).any()
            or not (treatment_validation == 1).any()
            or not (treatment_validation == 0).any()
        ):
            raise ValueError("Train and validation splits must each contain treatment and control")

        treated_mean = float(outcome_train[treatment_train == 1].mean())
        control_mean = float(outcome_train[treatment_train == 0].mean())
        avg_uplift = treated_mean - control_mean
        validation_uplift = float(
            outcome_validation[treatment_validation == 1].mean()
            - outcome_validation[treatment_validation == 0].mean()
        )

        candidate_model = None
        use_fallback = False
        try:
            from econml.dml import LinearDML
            from sklearn.ensemble import GradientBoostingRegressor

            candidate_model = LinearDML(
                model_y=GradientBoostingRegressor(n_estimators=100),
                model_t=GradientBoostingRegressor(n_estimators=100),
                discrete_treatment=True,
                cv=2,
            )
            candidate_model.fit(outcome_train, treatment_train, X=X_train)
            predicted_validation_uplift = float(
                np.mean(candidate_model.effect(X_validation))
            )
        except ImportError:
            logger.warning("econml not available; candidate uses mean-difference fallback")
            use_fallback = True
            predicted_validation_uplift = avg_uplift

        version = f"uplift-{datetime.now(timezone.utc).strftime('%Y%m%d%H%M%S')}-{uuid.uuid4().hex[:8]}"
        bundle = {
            "model": candidate_model,
            "trained": True,
            "avg_uplift": avg_uplift,
            "use_fallback": use_fallback,
        }
        os.makedirs(VERSIONS_DIR, exist_ok=True)
        joblib.dump(bundle, os.path.join(VERSIONS_DIR, f"{version}.pkl"))
        entry = {
            "version": version,
            "status": "candidate",
            "createdAt": datetime.now(timezone.utc).isoformat(),
            "trainingSamples": int(len(df)),
            "avgUplift": round(avg_uplift, 4),
            "validationUplift": round(validation_uplift, 4),
            "predictedValidationUplift": round(predicted_validation_uplift, 4),
            "evaluationDelta": round(abs(predicted_validation_uplift - validation_uplift), 4),
            "evaluationSamples": int(len(validation_indices)),
            "modelType": "mean_difference_fallback" if use_fallback else "linear_dml",
        }
        self.registry.setdefault("versions", []).append(entry)
        self.registry["latest_candidate"] = version
        self.registry["last_evaluation"] = {
            "status": "evaluated",
            "samples": int(len(df)),
            "trainingSamples": int(len(train_indices)),
            "evaluationSamples": int(len(validation_indices)),
            "treatedSamples": int((treatment_train == 1).sum()),
            "controlSamples": int((treatment_train == 0).sum()),
            "avgUplift": round(avg_uplift, 4),
            "validationUplift": round(validation_uplift, 4),
            "predictedValidationUplift": round(predicted_validation_uplift, 4),
            "evaluationDelta": round(abs(predicted_validation_uplift - validation_uplift), 4),
        }
        self._write_registry()
        return {
            "status": "candidate_created",
            "version": version,
            "samples": int(len(df)),
            "avg_uplift": round(avg_uplift, 4),
            "model_type": entry["modelType"],
            "promotion_required": True,
            "active_version": self.model_version,
        }

    def promote(self, version: str) -> Dict:
        entry = next((item for item in self.registry.get("versions", []) if item.get("version") == version), None)
        if not entry or entry.get("status") != "candidate":
            raise ValueError("Candidate uplift model version not found")
        artifact = os.path.join(VERSIONS_DIR, f"{version}.pkl")
        if not os.path.exists(artifact):
            raise ValueError("Candidate uplift model artifact is unavailable")
        bundle = joblib.load(artifact)
        previous = self.model_version
        self._apply_bundle(bundle)
        self.model_version = version
        self.registry["previous_version"] = previous
        self.registry["active_version"] = version
        for item in self.registry.get("versions", []):
            if item.get("status") == "active":
                item["status"] = "previous"
            if item.get("version") == version:
                item["status"] = "active"
                item["promotedAt"] = datetime.now(timezone.utc).isoformat()
        os.makedirs(os.path.dirname(MODEL_PATH) or ".", exist_ok=True)
        temporary = MODEL_PATH + ".tmp"
        joblib.dump(bundle, temporary)
        os.replace(temporary, MODEL_PATH)
        with open(META_PATH, "w", encoding="utf-8") as handle:
            json.dump({"avg_uplift": self._avg_uplift, "use_fallback": self._use_fallback, "model_version": version}, handle)
        self._write_registry()
        return {"status": "promoted", "activeVersion": version, "previousVersion": previous}

    def rollback(self) -> Dict:
        previous = self.registry.get("previous_version")
        if not previous:
            raise ValueError("No previous uplift model version is available")
        artifact = os.path.join(VERSIONS_DIR, f"{previous}.pkl")
        if not os.path.exists(artifact):
            raise ValueError("Previous uplift model artifact is unavailable")
        bundle = joblib.load(artifact)
        current = self.model_version
        self._apply_bundle(bundle)
        self.model_version = previous
        self.registry["active_version"] = previous
        self.registry["previous_version"] = current
        self.registry.setdefault("rollback_events", []).append({
            "from": current,
            "to": previous,
            "at": datetime.now(timezone.utc).isoformat(),
        })
        for item in self.registry.get("versions", []):
            if item.get("version") == previous:
                item["status"] = "active"
            elif item.get("version") == current:
                item["status"] = "previous"
        temporary = MODEL_PATH + ".tmp"
        joblib.dump(bundle, temporary)
        os.replace(temporary, MODEL_PATH)
        with open(META_PATH, "w", encoding="utf-8") as handle:
            json.dump({"avg_uplift": self._avg_uplift, "use_fallback": self._use_fallback, "model_version": previous}, handle)
        self._write_registry()
        return {"status": "rolled_back", "activeVersion": previous, "previousVersion": current}

    def get_registry(self) -> Dict:
        return {**self.registry, "modelVersion": self.model_version}

    def predict_uplift(self, X: np.ndarray) -> List[float]:
        if not self.trained:
            raise ValueError("Model not trained yet")
        if self._use_fallback or self.model is None:
            return [round(self._avg_uplift, 4)] * len(X)
        X_arr = np.asarray(X, dtype=np.float32)
        uplift = self.model.effect(X_arr)
        return [round(float(value), 4) for value in uplift]
