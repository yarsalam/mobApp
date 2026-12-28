import json
import logging
import os
import uuid
from datetime import datetime, timezone
from typing import Dict, List, Optional

import joblib
import numpy as np
from sklearn.ensemble import GradientBoostingClassifier, RandomForestClassifier
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import train_test_split

logger = logging.getLogger(__name__)

MODEL_PATH = os.getenv("MODEL_PATH", "/app/models/conversion_model.pkl")
REGISTRY_PATH = MODEL_PATH.replace(".pkl", "_registry.json")
VERSIONS_DIR = MODEL_PATH.replace(".pkl", "_versions")
EVENTS_PATH = MODEL_PATH.replace(".pkl", "_feedback_events.json")
MIN_TRAIN_SAMPLES = 10
MIN_EVALUATION_HOLDOUT_SAMPLES = 10
MIN_EVALUATION_TOTAL_SAMPLES = 50
DRIFT_THRESHOLD = float(os.getenv("FEEDBACK_DRIFT_THRESHOLD", "0.2"))

CONVERSION_FEATURE_NAMES = [
    "phase", "score", "is_explicit", "impact", "text_length",
    "hour", "day_of_week", "feature_code", "source_code",
]
FEEDBACK_FEATURE_NAMES = [
    "phase", "impact", "text_length", "hour", "day_of_week",
    "feature_code", "source_code", "feedback_type_code",
]


def _stable_code(value: object) -> float:
    text = str(value or "")
    if not text:
        return 0.0
    return (sum((index + 1) * ord(char) for index, char in enumerate(text)) % 997) / 997.0


class ConversionTrainer:
    """Feedback learner with immutable candidates and an auditable active pointer."""

    def __init__(self):
        self.phase: int = 1
        self.feature_importance: Dict[str, float] = {}
        self._total_trained: int = 0
        self.conversion_model = None
        self.feedback_model = None
        self.model_version: Optional[str] = None
        self.registry = self._load_registry()
        self._load_active()
        self.feedback_events = self._load_events()
        self.drift = self._calculate_drift(self.feedback_events)

    def _load_registry(self) -> Dict:
        if os.path.exists(REGISTRY_PATH):
            try:
                with open(REGISTRY_PATH, "r", encoding="utf-8") as handle:
                    return json.load(handle)
            except (OSError, ValueError):
                logger.exception("Could not read model registry")
        return {
            "model": "ai_feedback_conversion",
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

    def _load_active(self) -> None:
        active = self.registry.get("active_version")
        artifact = os.path.join(VERSIONS_DIR, f"{active}.pkl") if active else MODEL_PATH
        if os.path.exists(artifact):
            try:
                bundle = joblib.load(artifact)
                if isinstance(bundle, dict) and "conversion_model" in bundle:
                    self.conversion_model = bundle.get("conversion_model")
                    self.feedback_model = bundle.get("feedback_model")
                    self._total_trained = int(bundle.get("training_count", 0))
                    self.phase = int(bundle.get("phase", 1))
                else:
                    # Backward compatibility with the legacy single-estimator artifact.
                    self.conversion_model = bundle
                self.model_version = active
            except Exception:
                logger.exception("Could not load active feedback model artifact")

    def _load_events(self) -> List[Dict]:
        if not os.path.exists(EVENTS_PATH):
            return []
        try:
            with open(EVENTS_PATH, "r", encoding="utf-8") as handle:
                value = json.load(handle)
            return value if isinstance(value, list) else []
        except (OSError, ValueError):
            logger.exception("Could not load feedback training events")
            return []

    def _write_events(self) -> None:
        os.makedirs(os.path.dirname(EVENTS_PATH) or ".", exist_ok=True)
        temporary = EVENTS_PATH + ".tmp"
        with open(temporary, "w", encoding="utf-8") as handle:
            json.dump(self.feedback_events, handle, ensure_ascii=False)
        os.replace(temporary, EVENTS_PATH)

    def ingest_feedback(self, feedback: Dict) -> Dict:
        """Persist each feedback once; the scheduled batch job trains from this stream."""
        feedback_id = str(feedback.get("feedbackId") or uuid.uuid4())
        if any(str(item.get("feedbackId")) == feedback_id for item in self.feedback_events):
            return {
                "status": "already_ingested",
                "feedbackId": feedback_id,
                "trainingSamples": len(self.feedback_events),
            }

        record = dict(feedback)
        record["feedbackId"] = feedback_id
        record.setdefault("createdAt", datetime.now(timezone.utc).isoformat())
        self.feedback_events.append(record)
        self._write_events()
        self.drift = self._calculate_drift(self.feedback_events)
        return {
            "status": "ingested",
            "feedbackId": feedback_id,
            "trainingSamples": len(self.feedback_events),
            "drift": self.drift,
        }

    def merge_training_records(self, submitted: List[Dict]) -> List[Dict]:
        """Build a training set exclusively from the submitted authoritative DB batch.

        The append-only event file remains an ingestion/drift source; it is not
        implicitly merged into training because it may contain legacy or test events.
        """
        merged: Dict[str, Dict] = {}
        for item in submitted:
            feedback_id = str(item.get("feedbackId") or "").strip()
            if not feedback_id:
                raise ValueError("Every training row must include feedbackId")
            merged[feedback_id] = {**item, "feedbackId": feedback_id}
        return list(merged.values())

    def extract_features(self, feedbacks: List[Dict]) -> np.ndarray:
        rows = []
        for fb in feedbacks:
            try:
                ts = datetime.fromisoformat(str(fb["createdAt"]).replace("Z", "+00:00"))
            except (KeyError, TypeError, ValueError):
                ts = datetime.now(timezone.utc)
            value = fb.get("value") or {}
            context = fb.get("context") or {}
            rows.append([
                (fb.get("phase") or 0) / 3,
                float(value.get("score", 0.5) or 0),
                1.0 if fb.get("feedbackType") == "explicit" else 0.0,
                float(fb.get("impactScore") or 0),
                len(str(value.get("reason") or context.get("reason") or "")) / 200,
                ts.hour / 24,
                ts.weekday() / 7,
                _stable_code(fb.get("feature")),
                _stable_code(fb.get("source")),
            ])
        return np.asarray(rows, dtype=np.float32)

    def extract_feedback_features(self, feedbacks: List[Dict]) -> np.ndarray:
        rows = []
        for fb in feedbacks:
            try:
                ts = datetime.fromisoformat(str(fb["createdAt"]).replace("Z", "+00:00"))
            except (KeyError, TypeError, ValueError):
                ts = datetime.now(timezone.utc)
            value = fb.get("value") or {}
            context = fb.get("context") or {}
            rows.append([
                (fb.get("phase") or 0) / 3,
                float(fb.get("impactScore") or 0),
                len(str(value.get("reason") or context.get("reason") or "")) / 200,
                ts.hour / 24,
                ts.weekday() / 7,
                _stable_code(fb.get("feature")),
                _stable_code(fb.get("source")),
                _stable_code(fb.get("feedbackType")),
            ])
        return np.asarray(rows, dtype=np.float32)

    @staticmethod
    def _evaluate(model, X_test, y_test) -> float:
        if hasattr(model, "predict_proba") and len(np.unique(y_test)) > 1:
            return float(roc_auc_score(y_test, model.predict_proba(X_test)[:, 1]))
        return float(model.score(X_test, y_test))

    def train(
        self,
        feedbacks: List[Dict],
        conversions: Optional[List] = None,
        revenues: Optional[List] = None,
    ) -> Dict:
        submitted_rows = list(feedbacks)
        submitted_ids = [str(item["feedbackId"]) for item in submitted_rows]
        conversion_labels_by_id = (
            {feedback_id: int(conversions[index]) for index, feedback_id in enumerate(submitted_ids)}
            if conversions is not None and len(conversions) == len(submitted_ids)
            else None
        )
        batch_id = f"feedback-batch-{uuid.uuid4().hex[:12]}"
        eligible = [
            item for item in feedbacks
            if isinstance(item.get("outputId"), str) and item["outputId"].strip()
            and isinstance(item.get("modelVersion"), str) and item["modelVersion"].strip()
        ]
        eligible_ids = {str(item["feedbackId"]) for item in eligible}
        record_results = [
            {
                "feedbackId": str(item["feedbackId"]),
                "status": (
                    "pending_minimum_provenance_samples"
                    if str(item["feedbackId"]) in eligible_ids
                    else "excluded_missing_provenance"
                ),
                "modelVersion": None,
            }
            for item in feedbacks
        ]
        if len(eligible) < MIN_TRAIN_SAMPLES:
            return {
                "status": "skipped",
                "batchId": batch_id,
                "samples": len(eligible),
                "submittedSamples": len(feedbacks),
                "provenanceSamples": len(eligible),
                "trainingFeedbackIds": [str(item["feedbackId"]) for item in eligible],
                "recordResults": record_results,
                "reason": f"need at least {MIN_TRAIN_SAMPLES} provenance-complete samples",
                "activeVersion": self.model_version,
            }

        feedbacks = eligible
        feedback_ids = [str(item["feedbackId"]) for item in feedbacks]
        conversion_labels = (
            np.asarray([conversion_labels_by_id[feedback_id] for feedback_id in feedback_ids], dtype=int)
            if conversion_labels_by_id is not None
            else np.asarray([1 if f.get("convertedToPurchase") else 0 for f in feedbacks])
        )
        if len(conversion_labels) != len(feedbacks):
            raise ValueError("conversion labels must match provenance-complete feedback count")

        candidate_conversion = RandomForestClassifier(
            n_estimators=200, max_depth=10, random_state=42, class_weight="balanced"
        )
        X = self.extract_features(feedbacks)
        conversion_score = None
        conversion_evaluation_samples = 0
        conversion_evaluation_status = "insufficient_evaluation_samples"
        if len(feedbacks) >= MIN_EVALUATION_TOTAL_SAMPLES and len(np.unique(conversion_labels)) > 1:
            try:
                X_train, X_test, y_train, y_test = train_test_split(
                    X, conversion_labels, test_size=0.2, random_state=42,
                    stratify=conversion_labels,
                )
                if len(y_test) >= MIN_EVALUATION_HOLDOUT_SAMPLES and len(np.unique(y_test)) > 1:
                    candidate_conversion.fit(X_train, y_train)
                    conversion_score = self._evaluate(candidate_conversion, X_test, y_test)
                    conversion_evaluation_samples = len(y_test)
                    conversion_evaluation_status = "passed"
                else:
                    conversion_evaluation_status = "insufficient_holdout_class_coverage"
            except ValueError:
                conversion_evaluation_status = "insufficient_class_distribution"
        else:
            candidate_conversion.fit(X, conversion_labels)

        rating_rows = [
            item for item in feedbacks
            if item.get("feedbackType") == "user_rating"
            and isinstance((item.get("value") or {}).get("score"), (int, float))
        ]
        candidate_feedback = self.feedback_model
        feedback_score = None
        feedback_evaluation_samples = 0
        feedback_evaluation_status = "insufficient_labeled_samples"
        if len(rating_rows) >= MIN_EVALUATION_TOTAL_SAMPLES:
            rating_labels = np.asarray([
                1 if float((item.get("value") or {}).get("score", 0)) >= 0.5 else 0
                for item in rating_rows
            ], dtype=int)
            if len(np.unique(rating_labels)) > 1:
                feedback_X = self.extract_feedback_features(rating_rows)
                try:
                    fx_train, fx_test, fy_train, fy_test = train_test_split(
                        feedback_X, rating_labels, test_size=0.2, random_state=43,
                        stratify=rating_labels,
                    )
                    if len(fy_test) >= MIN_EVALUATION_HOLDOUT_SAMPLES and len(np.unique(fy_test)) > 1:
                        candidate_feedback = RandomForestClassifier(
                            n_estimators=160, max_depth=8, random_state=43,
                            class_weight="balanced",
                        )
                        candidate_feedback.fit(fx_train, fy_train)
                        feedback_score = self._evaluate(candidate_feedback, fx_test, fy_test)
                        feedback_evaluation_samples = len(fy_test)
                        feedback_evaluation_status = "passed"
                    else:
                        feedback_evaluation_status = "insufficient_holdout_class_coverage"
                except ValueError:
                    feedback_evaluation_status = "insufficient_class_distribution"
            else:
                feedback_evaluation_status = "single_class_labels"

        promotion_eligible = (
            conversion_evaluation_status == "passed"
            and feedback_evaluation_status == "passed"
        )
        self.phase = 1 if len(feedbacks) < 5000 else (2 if len(feedbacks) < 20000 else 3)
        version = f"feedback-{datetime.now(timezone.utc).strftime('%Y%m%d%H%M%S')}-{uuid.uuid4().hex[:8]}"
        os.makedirs(VERSIONS_DIR, exist_ok=True)
        artifact_path = os.path.join(VERSIONS_DIR, f"{version}.pkl")
        bundle = {
            "conversion_model": candidate_conversion,
            "feedback_model": candidate_feedback,
            "training_count": self._total_trained + len(feedbacks),
            "phase": self.phase,
        }
        joblib.dump(bundle, artifact_path)

        provenance_count = len(feedbacks)
        record_results = [
            {
                "feedbackId": str(item["feedbackId"]),
                "status": "included_in_candidate",
                "modelVersion": version,
            }
            for item in feedbacks
        ] + [
            {
                "feedbackId": str(item["feedbackId"]),
                "status": "excluded_missing_provenance",
                "modelVersion": None,
            }
            for item in submitted_rows
            if str(item["feedbackId"]) not in eligible_ids
        ]
        entry = {
            "version": version,
            "status": "candidate",
            "createdAt": datetime.now(timezone.utc).isoformat(),
            "batchId": batch_id,
            "trainingSamples": len(feedbacks),
            "submittedSamples": len(submitted_ids),
            "trainingFeedbackIds": feedback_ids,
            "recordResults": record_results,
            "provenanceSamples": provenance_count,
            "conversionEvaluation": round(conversion_score, 4) if conversion_score is not None else None,
            "conversionEvaluationStatus": conversion_evaluation_status,
            "conversionEvaluationSamples": conversion_evaluation_samples,
            "feedbackEvaluation": round(feedback_score, 4) if feedback_score is not None else None,
            "feedbackEvaluationStatus": feedback_evaluation_status,
            "feedbackEvaluationSamples": feedback_evaluation_samples,
            "feedbackLabelSamples": len(rating_rows),
            "promotionEligible": promotion_eligible,
            "promotionBlockedReasons": [
                reason for reason, passed in [
                    (f"conversion evaluation: {conversion_evaluation_status}", conversion_evaluation_status == "passed"),
                    (f"feedback evaluation: {feedback_evaluation_status}", feedback_evaluation_status == "passed"),
                ] if not passed
            ],
            "source": "ai_feedback",
        }
        self.registry.setdefault("versions", []).append(entry)
        self.registry["latest_candidate"] = version
        self.registry["last_evaluation"] = entry
        self._write_registry()
        return {
            "status": "candidate_created",
            "batchId": batch_id,
            "version": version,
            "samples": len(feedbacks),
            "trainingFeedbackIds": feedback_ids,
            "recordResults": record_results,
            "provenanceSamples": provenance_count,
            "conversionEvaluation": entry["conversionEvaluation"],
            "conversionEvaluationStatus": conversion_evaluation_status,
            "conversionEvaluationSamples": conversion_evaluation_samples,
            "feedbackEvaluation": entry["feedbackEvaluation"],
            "feedbackEvaluationStatus": feedback_evaluation_status,
            "feedbackEvaluationSamples": feedback_evaluation_samples,
            "promotionEligible": promotion_eligible,
            "promotionBlockedReasons": entry["promotionBlockedReasons"],
            "activeVersion": self.model_version,
            "promotionRequired": promotion_eligible,
        }

    def promote(self, version: str) -> Dict:
        entry = next((v for v in self.registry.get("versions", []) if v.get("version") == version), None)
        if not entry or entry.get("status") != "candidate":
            raise ValueError("Candidate model version not found")
        if not entry.get("promotionEligible"):
            reasons = ", ".join(entry.get("promotionBlockedReasons") or ["evaluation incomplete"])
            raise ValueError(f"Candidate promotion blocked: {reasons}")
        artifact = os.path.join(VERSIONS_DIR, f"{version}.pkl")
        bundle = joblib.load(artifact)
        previous = self.model_version
        self.conversion_model = bundle["conversion_model"]
        self.feedback_model = bundle.get("feedback_model")
        self._total_trained = int(bundle.get("training_count", self._total_trained))
        self.phase = int(bundle.get("phase", self.phase))
        self.model_version = version
        self.registry["previous_version"] = previous
        self.registry["active_version"] = version
        for item in self.registry.get("versions", []):
            if item.get("status") == "active":
                item["status"] = "previous"
            if item.get("version") == version:
                item["status"] = "active"
                item["promotedAt"] = datetime.now(timezone.utc).isoformat()
        active_tmp = MODEL_PATH + ".tmp"
        os.makedirs(os.path.dirname(MODEL_PATH) or ".", exist_ok=True)
        joblib.dump(bundle, active_tmp)
        os.replace(active_tmp, MODEL_PATH)
        self._write_registry()
        return {"status": "promoted", "activeVersion": version, "previousVersion": previous}

    def rollback(self) -> Dict:
        previous = self.registry.get("previous_version")
        if not previous:
            raise ValueError("No previous model version is available for rollback")
        artifact = os.path.join(VERSIONS_DIR, f"{previous}.pkl")
        if not os.path.exists(artifact):
            raise ValueError("Previous model artifact is unavailable")
        bundle = joblib.load(artifact)
        current = self.model_version
        self.conversion_model = bundle["conversion_model"]
        self.feedback_model = bundle.get("feedback_model")
        self._total_trained = int(bundle.get("training_count", self._total_trained))
        self.phase = int(bundle.get("phase", self.phase))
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
        active_tmp = MODEL_PATH + ".tmp"
        joblib.dump(bundle, active_tmp)
        os.replace(active_tmp, MODEL_PATH)
        self._write_registry()
        return {"status": "rolled_back", "activeVersion": previous, "previousVersion": current}

    def get_registry(self) -> Dict:
        return {
            **self.registry,
            "drift": self.drift,
            "trainingSamples": self._total_trained,
        }

    def _calculate_drift(self, feedbacks: List[Dict]) -> Dict:
        scores = [
            float((item.get("value") or {}).get("score"))
            for item in feedbacks
            if item.get("feedbackType") == "user_rating"
            and isinstance((item.get("value") or {}).get("score"), (int, float))
        ]
        baseline = self.registry.get("feedback_score_baseline")
        current = float(np.mean(scores[-100:])) if scores else None
        if baseline is None and len(scores) >= MIN_TRAIN_SAMPLES:
            baseline = float(np.mean(scores))
            self.registry["feedback_score_baseline"] = baseline
            self._write_registry()
        delta = abs(current - baseline) if current is not None and baseline is not None else None
        return {
            "available": delta is not None,
            "baselineMeanScore": baseline,
            "recentMeanScore": current,
            "absoluteDelta": round(delta, 4) if delta is not None else None,
            "threshold": DRIFT_THRESHOLD,
            "detected": bool(delta is not None and delta >= DRIFT_THRESHOLD),
        }

    def predict_conversion_probability(self, feedback: Dict) -> Dict:
        if self.conversion_model is None:
            raise ValueError("Model not trained yet")
        X = self.extract_features([feedback])
        proba = (
            float(self.conversion_model.predict_proba(X)[0][1])
            if hasattr(self.conversion_model, "predict_proba")
            and len(self.conversion_model.classes_) > 1
            else float(self.conversion_model.predict(X)[0])
        )
        return {
            "probability": proba,
            "phase": self.phase,
            "modelVersion": self.model_version,
        }

    def get_feature_importance(self) -> Dict:
        if self.conversion_model is None or not hasattr(self.conversion_model, "feature_importances_"):
            return {}
        return dict(zip(CONVERSION_FEATURE_NAMES, self.conversion_model.feature_importances_))

    @property
    def training_count(self) -> int:
        return self._total_trained
