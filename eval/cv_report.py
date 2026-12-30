"""Report CV drift in original metric units. No photos, coordinates, absolute scores or private identifiers."""

from __future__ import annotations

import json
from collections import Counter, defaultdict
from math import ceil
from pathlib import Path
from statistics import mean


def distribution(values: list) -> dict:
    valid = sorted(v for v in values if v is not None)
    if not valid:
        return {"n": 0, "mean": None, "max": None, "p50": None, "p95": None}
    return {
        "n": len(valid),
        "mean": round(mean(valid), 6),
        "max": max(valid),
        "p50": valid[ceil(0.50 * len(valid)) - 1],
        "p95": valid[ceil(0.95 * len(valid)) - 1],
    }


def diff(a, b):
    return round(abs(a - b), 6) if None not in (a, b) else None


def compare(rows: list) -> dict:
    bases = {r["subject"]: r for r in rows if r["op"] == "base"}
    grouped = defaultdict(list)
    for row in rows:
        if row["op"] == "base":
            continue
        op = row["op"]
        base = bases[row["subject"]]
        a, b = base.get("metrics", {}), row.get("metrics", {})
        values = {k: diff(a.get(k), b.get(k)) for k in sorted(set(a) | set(b))}
        values["ridge_display"] = diff(row.get("ridge"), base.get("ridge"))
        values["geometry"] = diff(row.get("geometry"), base.get("geometry"))
        values["shape_equal"] = int(base["shape"] == row["shape"]) if base.get("shape") and row.get("shape") else None
        family = op if op in ("repeat", "cross") else "stress" if op.startswith("stress_") else "perturb"
        grouped[family].append(values)
        if family in ("stress", "perturb"):
            grouped[f"{op}_{row['value']}"].append(values)
    return {
        name: {
            "planned_pairs": len(pairs),
            "metrics": {
                k: distribution([pair.get(k) for pair in pairs]) for k in sorted({k for pair in pairs for k in pair})
            },
        }
        for name, pairs in sorted(grouped.items())
    }


def report(out: Path, meta: dict, rows: list) -> None:
    groups = compare(rows)
    timing = {
        state: distribution([r["ms"] for r in rows if r["state"] == state and r.get("metrics")])
        for state in ("first_in_process", "subsequent")
    }
    # Preserve all attempts, including invalid inputs, separately from paired-change denominators.
    audit = [
        {
            k: r[k]
            for k in ("subject", "op", "value", "state", "utc", "qc", "issues", "errors", "ms", "ridge_missing")
            if k in r
        }
        for r in rows
    ]
    summary = {
        "meta": meta,
        "n_inputs": len(rows),
        "subjects": len(meta["images_sha256"]),
        "qc": dict(Counter(r["qc"] for r in rows)),
        "retries": sum(len(r["errors"]) for r in rows),
        "paired_change": {
            k: {
                "planned_pairs": v["planned_pairs"],
                "metrics": {
                    m: v["metrics"].get(m) for m in ("ridge_display", "geometry", "M001", "M139", "shape_equal")
                },
            }
            for k, v in groups.items()
            if k in ("perturb", "stress", "repeat", "cross")
        },
        "successful_cv_ms": timing,
        "generative_model": "NOT MEASURED",
        "production": "NOT MEASURED",
        "cross_photo": "NOT MEASURED" if "cross" not in groups else "local CV only",
    }
    for name, data in [("eval_summary", summary), ("attempts", audit), ("metric_deltas", groups)]:
        (out / f"{name}.json").write_text(
            json.dumps(
                data, ensure_ascii=False, allow_nan=False, indent=2 if name != "metric_deltas" else None, sort_keys=True
            )
            + "\n",
            encoding="utf-8",
        )
    lines = [
        "# CV 实测 · 本地研究",
        "",
        "授权合成正脸 JPEG，非真人复拍。" if "cross" not in groups else "授权独立拍摄的正脸，仅限本地评测。",
        (
            f"共 {summary['subjects']} 个主体，{len(rows)} 次输入，QC 记录 {summary['qc']}。"
            "无模型生成、线上耗时或准确率结论。同一主体内，比较均以该主体首次输入为基线。"
        ),
        "",
        "|条件|可比较 Ridge 对数 / 计划|显示分最大绝对差|脸长宽比最大绝对差|皮肤 b* 最大绝对差|脸型首选一致率|",
        "|---|---|---|---|---|---|",
    ]
    for k, v in groups.items():
        m = v["metrics"]
        fields = [
            m["ridge_display"]["max"],
            m.get("M001", {}).get("max"),
            m.get("M139", {}).get("max"),
            m["shape_equal"]["mean"],
        ]
        lines.append(
            f"|{k}|{m['ridge_display']['n']} / {v['planned_pairs']}|"
            + "|".join("—" if x is None else str(x) for x in fields)
            + "|"
        )
    lines += [
        "",
        "空值表示不可比较。QC 拒绝、异常或缺失不按零变化处理。仅描述这些样本，不能推出人群稳定性。",
        "",
        "## QC 与异常记录",
        "",
    ]
    for row in audit:
        if row["qc"] != "ok" or row["errors"]:
            lines.append(
                f"- {row['subject']} · {row['op']} {row['value']} · {row['qc']} · "
                + ", ".join(row["issues"] + row["errors"])
            )
    lines += [
        "",
        "## 运行耗时",
        "",
        (
            "仅计 run_pipeline(cv_only=True)，含本地文件读写、质检、几何、颜色和组装。首个输入含首次加载，后续为同进程，"
            "仅计产生测量的输入。按升序取第 ceil(p × n) 个值，小样本尾部不代表服务水平。"
        ),
    ]
    for state, info in timing.items():
        lines.append(f"- {state} · n={info['n']} · P50 {info['p50']} ms · P95 {info['p95']} ms")
    (out / "eval_report.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
