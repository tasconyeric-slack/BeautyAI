"""Opt-in paired experiment. Run from repo root with python -m eval.compare."""

import argparse
import hashlib
import json
import math
import os
import random
import subprocess
import time
from datetime import UTC, datetime
from pathlib import Path
from tempfile import TemporaryDirectory

from jsonschema import ValidationError, validate

from aesthetic_passport.analyzer import load_images, load_prompt
from aesthetic_passport.assemble import complete_user_context
from aesthetic_passport.pipeline import qc_mode, run_pipeline
from aesthetic_passport.providers import DeepSeekProvider, from_config, load_models_config

PROMPTS = {
    "A": "看看我的照片，给我三条适合我的形象改善建议。",
    "B": (
        "请作为造型顾问，根据照片的可见证据与我的偏好，按收益和执行难度排序，给三条建议。"
        "说明依据、具体操作和限制，检查建议之间及与预算、时间的冲突。单张正脸不能证明侧貌或真实肤色。"
    ),
}
SCHEMA = {
    "type": "object",
    "required": ["tips"],
    "properties": {
        "tips": {"type": "array", "minItems": 3, "maxItems": 3, "items": {"type": "string", "minLength": 1}}
    },
}
SYSTEM = "用中文 JSON 回答。不要推断敏感属性或给医疗建议。每条建议写成一段，包含做法和理由。"


def digest(value):
    return hashlib.sha256(value).hexdigest()


def save(path, value):
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf8")
    tmp.replace(path)


def render(passport):
    by_id = {r["id"]: r for r in passport["analysis"]["recommendations"]}
    return [
        " ".join([r["action"], r["why"], *r["how_to"]]) for key in passport["derived"]["top5"][:3] for r in [by_id[key]]
    ]


class Meter:
    """Reserve each request before sending it, including the pipeline's schema retry."""

    def __init__(self, provider, log, budget):
        self.provider, self.log, self.remaining = provider, log, budget
        self.calls = []

    def analyze(self, *args, **kwargs):
        if self.remaining <= 0:
            raise RuntimeError("call ceiling")
        self.remaining -= 1
        call = {"at": datetime.now(UTC).isoformat(), "status": "unknown"}
        self.calls.append(call)
        save(self.log, self.calls)
        start = time.perf_counter()
        try:
            result = self.provider.analyze(*args, **kwargs)
            rec = result.log_record()
            rec.pop("parse_error", None)
            if not rec["input_tokens"]:
                rec.update(input_tokens=None, output_tokens=None, cost_usd_est=None)
            call.update(rec, status="returned")
            return result
        finally:
            call["wall_ms"] = round((time.perf_counter() - start) * 1000)
            save(self.log, self.calls)


def run_arm(arm, photo, ctx, meter, folder):
    start = time.perf_counter()
    stages = {}

    def stage(name):
        stages[name] = round((time.perf_counter() - start) * 1000)

    result = {"ok": False}
    try:
        photos = {"front": photo}
        if arm == "C":
            with TemporaryDirectory(dir=folder) as tmp:
                p = run_pipeline(photos, ctx, provider=meter, run_dir=Path(tmp), skip_quick=True, on_stage=stage)
                tips = render(p)
                result["labels"] = p["derived"]["display_labels"]
                result["top3"] = [
                    next(r["category"] for r in p["analysis"]["recommendations"] if r["id"] == key)
                    for key in p["derived"]["top5"][:3]
                ]
        else:
            answer = meter.analyze(
                load_images(photos), SYSTEM, PROMPTS[arm] + "\n" + json.dumps(ctx, ensure_ascii=False), SCHEMA
            )
            validate(answer.data, SCHEMA)
            tips = answer.data["tips"]
        result.update(ok=True, tips=tips)
    except Exception as exc:  # noqa: BLE001 - isolate one arm, never export raw provider errors
        result["error"] = "format" if isinstance(exc, ValidationError) else getattr(exc, "code", type(exc).__name__)
    result.update(
        elapsed_ms=round((time.perf_counter() - start) * 1000),
        cv_ms=stages.get("quick"),
        calls=meter.calls,
        retries=max(0, len(meter.calls) - 1),
    )
    return result


def aggregate(rows):
    ok = [r for r in rows if r["ok"]]
    costs = [c.get("cost_usd_est") for r in rows for c in r["calls"]]
    times = sorted(r["elapsed_ms"] for r in ok)
    generated = [r for r in rows if r["calls"]]
    return {
        "attempted": len(rows),
        "success": len(ok),
        "calls": len(costs),
        "valid_on_first_call_per_generated": (
            sum(r["ok"] and len(r["calls"]) == 1 for r in generated) / len(generated) if generated else None
        ),
        "retries": sum(r.get("retries", 0) for r in rows),
        "failure_rate": 1 - len(ok) / len(rows) if rows else None,
        "p50_ms": times[math.ceil(len(ok) * 0.5) - 1] if ok else None,
        "p95_ms": times[math.ceil(len(ok) * 0.95) - 1] if ok else None,
        "estimated_usd_per_success": sum(costs) / len(ok) if ok and costs and None not in costs else None,
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--manifest", type=Path, required=True)
    ap.add_argument("--send-authorized", action="store_true")
    ap.add_argument("--max-calls", type=int, default=0)
    ap.add_argument("--repeat", type=int, default=1)
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args()
    cases = json.loads(args.manifest.read_text(encoding="utf8"))
    if (
        not cases
        or args.repeat < 1
        or (
            args.send_authorized
            and not all(c.get("deepseek_consent") is True and c.get("authorization_ref") for c in cases)
        )
    ):
        ap.error("explicit per-case authorization and positive repeats required")
    cfg = load_models_config()["production"]["analysis"]
    plan = {
        "git": subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip(),
        "config_hash": digest(Path("config/models.yaml").read_bytes()),
        "model": cfg,
        "prompt": load_prompt().version,
        "runner": digest(Path(__file__).read_bytes()),
        "manifest": digest(args.manifest.read_bytes()),
        "seed": args.seed,
        "repeat": args.repeat,
        "images": [digest(Path(c["front"]).read_bytes()) for c in cases],
    }
    print("Upper bound (requests, including one C repair):", 4 * len(cases) * args.repeat)
    if not args.send_authorized:
        print("BLOCKED: planning only, no calls")
        return
    if args.max_calls < 1 or qc_mode() == "stub" or os.getenv("APP_ENV") == "production":
        ap.error("use local real CV with explicit positive call ceiling")
    provider = from_config(sdk_max_retries=0)
    if not isinstance(provider, DeepSeekProvider):
        ap.error("real DeepSeek adapter required")
    folder = Path("runs/comparison") / digest(json.dumps(plan, sort_keys=True).encode())[:20]
    folder.mkdir(parents=True, exist_ok=True)
    print(folder)
    save(folder / "plan.json", plan)
    remaining = args.max_calls - sum(len(json.loads(p.read_text(encoding="utf8"))) for p in folder.glob("*.calls.json"))
    rng = random.Random(args.seed)
    rows = []
    for i, case in enumerate(cases):
        ctx = complete_user_context(case["context"])
        for n in range(args.repeat):
            for arm in rng.sample("ABC", 3):
                key = f"{i}-{n}-{arm}"
                log = folder / f"{key}.calls.json"
                path = folder / f"{key}.result.json"
                if path.exists():
                    row = json.loads(path.read_text(encoding="utf8"))
                elif log.exists():
                    row = {"ok": False, "error": "interrupted", "calls": json.loads(log.read_text(encoding="utf8"))}
                elif remaining >= (2 if arm == "C" else 1):
                    meter = Meter(provider, log, remaining)
                    row = run_arm(arm, Path(case["front"]), ctx, meter, folder)
                    remaining = meter.remaining
                    save(path, row)
                else:
                    continue
                rows.append(dict(row, case=f"{i}-{n}", arm=arm))
    save(folder / "rows.json", rows)
    save(
        folder / "summary.json",
        {
            "planned": len(cases) * args.repeat * 3,
            "observed": len(rows),
            "arms": {a: aggregate([r for r in rows if r["arm"] == a]) for a in "ABC"},
        },
    )


if __name__ == "__main__":
    main()
