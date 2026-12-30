"""Compare previously authorized local independent or repeated passport outputs by group."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from aesthetic_passport.schema_io import validate_passport
from eval.cv_report import diff, distribution


def jaccard(left, right):
    a, b = set(left), set(right)
    return len(a & b) / len(a | b) if a | b else None


def fields(p: dict) -> dict:
    a, d = p["analysis"], p["derived"]
    categories = {r["id"]: r["category"] for r in a["recommendations"]}
    style = d.get("style_profile") or {}
    return {
        "shape": max(a["face_structure"]["shape_candidates"], key=lambda x: x["probability"])["label"],
        "temperature": a["color_profile"]["temperature"],
        "primary": style.get("primary"),
        "secondary": style.get("secondary"),
        "hair": [r["catalog_id"] for r in d.get("hair_references", [])],
        "top3": [categories[k] for k in d["top5"][:3]],
        "dimensions": {k: v["value"] for k, v in a["style_dimensions"].items() if isinstance(v, dict) and "value" in v},
    }


def metrics(groups: list) -> dict:
    counts = {"attempts": 0, "schema_valid": 0, "planned_pairs": 0, "valid_pairs": 0}
    values = {}
    for group in groups:
        if len(group) < 2:
            raise ValueError("Expect at least two attempts/group")
        counts["planned_pairs"] += len(group) - 1
        context = None
        base = None
        for index, p in enumerate(group):
            counts["attempts"] += 1
            if not p or validate_passport(p):
                continue
            counts["schema_valid"] += 1
            key = (
                p["user_context"],
                p["meta"]["analysis_model"],
                p["meta"]["prompt_version"],
                p["derived"]["rules_version"],
            )
            if context is not None and context != key:
                raise ValueError("Do not mix contexts or versions")
            context = key
            item = fields(p)
            if not index:
                base = item
            if not base or not index:
                continue
            counts["valid_pairs"] += 1
            for name in ("shape", "primary", "temperature"):
                if base[name] and item[name]:
                    values.setdefault(name + "_agreement", []).append(int(base[name] == item[name]))
            for name in ("hair", "top3"):
                values.setdefault(name + "_jaccard", []).append(jaccard(base[name], item[name]))
            if base["primary"] and item["primary"]:
                values.setdefault("mutual_top2", []).append(
                    int(
                        base["primary"] in (item["primary"], item["secondary"])
                        and item["primary"] in (base["primary"], base["secondary"])
                    )
                )
            for name, value in item["dimensions"].items():
                values.setdefault(name + "_absolute_delta", []).append(diff(base["dimensions"].get(name), value))
    return {**counts, "statistics": {k: distribution(v) for k, v in values.items()}}


def read(path: Path) -> dict:
    path = path.resolve()
    if not path.is_relative_to((Path(__file__).resolve().parents[1] / "data").resolve()):
        raise ValueError("Private inputs must stay under data/")
    spec = json.loads(path.read_text(encoding="utf-8-sig"))
    if spec.get("consent_local_eval") is not True or spec.get("experiment") not in ("repeat", "cross", "simulated"):
        raise ValueError("Consent and data provenance required")
    groups = []
    for paths in spec["groups"]:
        group = []
        for name in paths:
            item = None
            if name is not None:
                source = (path.parent / name).resolve()
                if not source.is_relative_to(path.parent):
                    raise ValueError("Inputs must stay within manifest folder")
                try:
                    item = json.loads(source.read_text(encoding="utf-8-sig"))
                except json.JSONDecodeError:
                    pass
            group.append(item)
        groups.append(group)
    return {"experiment": spec["experiment"], **metrics(groups)}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", type=Path)
    print(json.dumps(read(parser.parse_args().manifest), indent=2))
