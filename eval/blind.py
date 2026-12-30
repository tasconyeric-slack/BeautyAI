"""Export only complete triplets. Keep the allocation key and original rows private."""

import argparse
import csv
import json
import random
import re
from collections import defaultdict
from pathlib import Path

HEADER = [
    "case",
    "slot",
    "tips",
    "claims",
    "false",
    "unsupported",
    "conflicting_pairs",
    "specificity",
    "actionability",
    "personalization",
    "uncertainty",
    "preferred",
    "notes",
]


def export(rows, dest, seed):
    groups = defaultdict(list)
    for r in rows:
        if r["ok"] and len(r["tips"]) == 3:
            groups[r["case"]].append(r)
    rng = random.Random(seed)
    key = {}
    with (dest / "ratings.csv").open("x", newline="", encoding="utf-8-sig") as out:
        writer = csv.writer(out)
        writer.writerow(HEADER)
        for case, answers in groups.items():
            if sorted(r["arm"] for r in answers) != list("ABC"):
                continue
            rng.shuffle(answers)
            for i, r in enumerate(answers, start=1):
                key[f"{case}/{i}"] = r["arm"]
                tips = "\n".join(f"{n}. " + re.sub(r"[（(]o\d+[)）]", "", s) for n, s in enumerate(r["tips"], start=1))
                writer.writerow([case, i, tips] + [""] * (len(HEADER) - 3))
    (dest / "key.json").write_text(json.dumps(key), encoding="utf8")
    return len(key) // 3


def tally(path):
    key = json.loads((path.parent / "key.json").read_text())
    totals = defaultdict(list)
    voted = defaultdict(int)
    with path.open(encoding="utf-8-sig") as f:
        for row in csv.DictReader(f):
            group = key.pop(row["case"] + "/" + row["slot"])
            m = {k: int(row[k]) for k in HEADER[3:-1]}
            if (
                not 0 <= m["false"] + m["unsupported"] <= m["claims"]
                or min(m.values()) < 0
                or m["conflicting_pairs"] > 3
                or m["preferred"] > 1
                or not all(1 <= m[k] <= 5 for k in HEADER[7:11])
            ):
                raise ValueError("out of range")
            voted[row["case"]] += m["preferred"]
            totals[group].append(m)
    if key or any(v > 1 for v in voted.values()):
        raise ValueError("incomplete ratings or multiple preferences")
    report = {}
    for arm, rows in totals.items():
        s = {k: sum(r[k] for r in rows) for k in rows[0]}
        report[arm] = {
            "n": len(rows),
            "claims": s["claims"],
            **{k: s[k] / s["claims"] if s["claims"] else None for k in ("false", "unsupported")},
            "conflict_rate": s["conflicting_pairs"] / (3 * len(rows)),
            **{k: s[k] / len(rows) for k in HEADER[7:12]},
        }
    return report


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("folder", type=Path)
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--score", action="store_true")
    args = ap.parse_args()
    if args.score:
        print(json.dumps(tally(args.folder / "ratings.csv"), indent=2))
    else:
        print(
            "Complete triplets:",
            export(json.loads((args.folder / "rows.json").read_text(encoding="utf8")), args.folder, args.seed),
        )
