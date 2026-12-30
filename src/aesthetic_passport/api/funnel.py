"""Versioned, closed vocabulary. Never join to the passport store."""
import hashlib
import re
from typing import Any

EVENTS = (
    "landing_view", "sample_report_view", "assessment_start", "consent_complete", "upload_success",
    "qc_pass", "qc_fail", "analysis_start", "analysis_success", "analysis_fail", "report_view",
    "score_view", "recommendation_view", "hair_option_change", "stylist_copy", "drape_use", "report_export",
    "next_need", "price_view", "price_interest", "studio_use", "full_report_view", "upload_fail",
)
NEEDS = ("hair", "glasses", "clothes", "preview", "compare", "features", "none")
SOURCES = ("direct", "xhs", "wechat", "github", "portfolio", "other")
SEGMENTS = ("test", "internal", "production", "sample")
FIELDS = {"name", "session", "version", "segment", "source", "campaign", "variant", "detail"}


def parse_event(body: dict[str, Any]) -> tuple[str, ...] | None:
    if set(body) != FIELDS or not all(isinstance(v, str) for v in body.values()):
        return None
    name = body["name"]
    if (body["version"] != "s1" or name not in EVENTS or body["segment"] not in SEGMENTS
            or body["source"] not in SOURCES or body["variant"] not in ("A", "B", "none")
            or not re.fullmatch("note[1-5]|none", body["campaign"])
            or not re.fullmatch("[a-f0-9]{32}", body["session"])):
        return None
    detail = body["detail"]
    vocab = {"next_need": NEEDS, "qc_fail": ("reject", "request"),
             "analysis_fail": ("qc", "analysis"), "upload_fail": ("request",)}
    if detail not in vocab.get(name, ("",)):
        return None
    sid = hashlib.sha256(("s1:" + body["session"]).encode()).hexdigest()
    status = "failure" if name.endswith("_fail") else "success"
    return (sid, body["segment"], body["source"], body["campaign"], body["variant"], body["version"],
            name, detail, status)


def legacy_ref(ref: Any) -> str | None:
    # Older clients submit free-form referral codes. Only known campaign tags belong in analytics.
    if isinstance(ref, str) and re.fullmatch(r"xhs(?:_?0?[1-5])?|note-[1-5]|wechat|portfolio|github|invite|test", ref):
        return ref
    return None
