"""No private data or remote providers are needed for these tests."""

import json
from pathlib import Path

import pytest

from eval.cv_benchmark import cross_dataset, schedule, synthetic, transform
from eval.cv_report import compare, distribution
from eval.passport_metrics import metrics


def test_schedule_and_transforms(tmp_path):
    groups = synthetic()
    jobs = schedule(groups, "all", 3, 42)
    assert jobs == schedule(groups, "all", 3, 42)
    assert len(jobs) == 36
    for _, path, name, value in jobs[:18]:
        assert transform(path, tmp_path, name, value).exists()


def test_cross_requires_consent_and_unique_captures(tmp_path, monkeypatch):
    monkeypatch.setattr("eval.cv_benchmark.ROOT", tmp_path)
    monkeypatch.setattr("eval.cv_benchmark.synthetic", dict)
    directory = tmp_path / "data"
    directory.mkdir()
    file = directory / "manifest.json"
    sample = {"file": "a.jpg", "device": "d", "light": "daylight", "session": "t1", "setting": "indoor"}
    (directory / "a.jpg").write_bytes(b"test")
    (directory / "b.jpg").write_bytes(b"test")
    subject = {"id": "s001", "captures": [sample, dict(sample, file="b.jpg")], "independent_captures": True}
    data = {"subjects": [subject]}
    file.write_text(json.dumps(data))
    with pytest.raises(ValueError, match="consent"):
        cross_dataset(file)
    subject["consent_local_cv"] = True
    file.write_text(json.dumps(data))
    with pytest.raises(ValueError, match="Duplicate"):
        cross_dataset(file)
    (directory / "b.jpg").write_bytes(b"another")
    assert len(cross_dataset(file)["s001"]) == 2


def test_missing_values_are_not_zero():
    rows = [
        {"subject": "a", "op": "base", "ridge": 4.2, "metrics": {"M001": 1.1}},
        {"subject": "a", "op": "repeat", "qc": "reject"},
        {"subject": "a", "op": "repeat", "ridge": 4.3, "metrics": {"M001": 1.2}},
    ]
    result = compare(rows)["repeat"]
    assert result["planned_pairs"] == 2
    assert result["metrics"]["ridge_display"]["n"] == 1
    assert result["metrics"]["M001"]["mean"] == 0.1
    assert result["metrics"]["shape_equal"]["mean"] is None
    assert distribution([3, 2, 1])["p95"] == 3


def test_passport_metrics_on_fixture_only():
    p = json.loads(Path("examples/sample_passport.json").read_text(encoding="utf8"))
    m = metrics([[p, p, None], [None, p]])
    assert m["valid_pairs"] == 1 and m["attempts"] == 5 and m["schema_valid"] == 3
    assert m["statistics"]["top3_jaccard"]["mean"] == 1


def test_public_results_account_for_every_input():
    folder = Path(__file__).parent / "reports"
    rows = json.loads((folder / "attempts.json").read_text())
    summary = json.loads((folder / "eval_summary.json").read_text())
    assert len(rows) == sum(summary["qc"].values()) == summary["n_inputs"]
    assert len(rows) == sum(a["planned_pairs"] for a in summary["paired_change"].values()) + summary["subjects"]
    assert all(not {"metrics", "ridge", "geometry"} & row.keys() for row in rows)
