import csv
import json
from pathlib import Path

import pytest

from aesthetic_passport.providers import FakeProvider, ProviderResult
from eval.blind import HEADER, export, tally
from eval.compare import Meter, aggregate, run_arm


class Stub:
    def analyze(self, *args):
        return ProviderResult({"tips": ["a", "b", "=c"]}, "", "fake", "test", 1, 2, 1, "stop", None)


def test_simulated_arms(tmp_path, monkeypatch):
    monkeypatch.setenv("QC_MODE", "stub")
    ctx = json.loads(Path("examples/sample_context.json").read_text(encoding="utf8"))["user_context"]
    rows = []
    for arm in "ABC":
        meter = Meter(FakeProvider(delay_s=0) if arm == "C" else Stub(), tmp_path / f"{arm}.json", 1)
        row = run_arm(arm, Path("web/public/sample/demo/person-001/front.jpg"), ctx, meter, tmp_path)
        assert row["ok"], row
        with pytest.raises(RuntimeError):
            meter.analyze()
        rows.append(dict(row, arm=arm, case="0-0"))
    assert aggregate(rows)["estimated_usd_per_success"] is None
    assert export(rows, tmp_path, 22) == 1
    path = tmp_path / "ratings.csv"
    with path.open(encoding="utf-8-sig") as f:
        answers = list(csv.reader(f))
    assert answers[0] == HEADER and len(answers) == 4
    with path.open("w", encoding="utf8", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(HEADER)
        for r in answers[1:]:
            writer.writerow(r[:3] + [2, 1, 0, 0, 1, 2, 3, 4, int(r[1] == "1"), ""])
    assert tally(path)["C"]["false"] == 0.5


def test_failed_tasks():
    report = aggregate(
        [
            {"ok": False, "calls": [{"cost_usd_est": 0.1}]},
            {"ok": True, "elapsed_ms": 2, "calls": [{"cost_usd_est": 0.2}]},
        ]
    )
    assert report["failure_rate"] == 0.5
    assert report["estimated_usd_per_success"] == pytest.approx(0.3)
