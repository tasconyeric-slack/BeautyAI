"""Local aggregate-only analysis of first events per anonymous session, UTC [start, end)."""
import argparse
import json
import sqlite3
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path

RATES = {
    "assessment_start": ("assessment_start", "landing_view"),
    "consent": ("consent_complete", "assessment_start"),
    "upload_completion": ("upload_success", "assessment_start"),
    "generation_observed": ("analysis_success", "analysis_start"),
    "report_view": ("report_view", "analysis_success"),
    "score_view": ("score_view", "report_view"),
    "recommendation_view": ("recommendation_view", "full_report_view"),
    "stylist_copy": ("stylist_copy", "full_report_view"),
    "studio_use": ("studio_use", "full_report_view"),
    "report_export": ("report_export", "full_report_view"),
    "price_interest": ("price_interest", "price_view"),
}


def ratio(success, eligible):
    n, d = len(success & eligible), len(eligible)
    return {"numerator": n, "denominator": d, "rate": n / d if d else None}


def summarize(rows, segment):
    sessions = defaultdict(set)
    needs = {}
    visits = Counter()
    for sid, source, campaign, variant, name, detail in rows:
        if name == "next_need":
            needs.setdefault(sid, detail)
        if name == "landing_view":
            visits[(source, campaign, variant)] += 1
        sessions[name].add(sid)

    rates = {}
    for key, (event, base) in RATES.items():
        if segment == "sample":
            if base not in ("report_view", "full_report_view"):
                continue
            base = "sample_report_view"
        rates[key] = ratio(sessions[event], sessions[base])
    if segment != "sample":
        rates["qc_pass"] = ratio(sessions["qc_pass"], sessions["qc_pass"] | sessions["qc_fail"])
    return {
        "sessions_by_event": {k: len(s) for k, s in sessions.items()},
        "rates": rates, "first_need": dict(Counter(needs.values())),
        "landing_sessions": [{"source": s, "campaign": c, "variant": v, "sessions": n}
                             for (s, c, v), n in visits.items()],
    }


def analyze(db, start, end, segment):
    with sqlite3.connect(db.resolve().as_uri() + "?mode=ro", uri=True) as conn:
        rows = conn.execute(
            "SELECT session_hash, source, campaign, variant, name, detail FROM funnel_events "
            "WHERE ts>=? AND ts<? AND version='s1' AND segment=? ORDER BY ts,rowid",
            (start.isoformat(), end.isoformat(), segment),
        ).fetchall()
    slices = {r[1:4] for r in rows}
    return {"segment": segment, "start_utc": str(start), "end_exclusive_utc": str(end),
            "version": "s1", "total": summarize(rows, segment),
            "by_campaign": [{"source": s, "campaign": c, "variant": v,
                             **summarize((r for r in rows if r[1:4] == (s, c, v)), segment)}
                            for s, c, v in sorted(slices)]}


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--db", type=Path, default=Path("runs/app.db"))
    ap.add_argument("--segment", choices=["production", "sample", "internal", "test"], default="production")
    ap.add_argument("--start", type=date.fromisoformat, required=True)
    ap.add_argument("--end", type=date.fromisoformat, required=True)
    args = ap.parse_args()
    if args.end <= args.start:
        ap.error("end must be later than start")
    print(json.dumps(analyze(args.db, args.start, args.end, args.segment), indent=2))
