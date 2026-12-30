"""Offline CV experiments on approved measurements only. No generation or payment calls."""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import platform
import random
import re
import subprocess
import time
from collections import Counter
from datetime import UTC, datetime
from importlib.metadata import version
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np
from PIL import Image, ImageEnhance, ImageFilter

from aesthetic_passport.attractiveness.service import load_config, verified_artifact
from aesthetic_passport.cv import FACE_MODEL, SEG_MODEL, models_dir
from aesthetic_passport.imaging import open_rgb
from aesthetic_passport.pipeline import PipelineError, run_pipeline
from aesthetic_passport.runtime import is_production

ROOT = Path(__file__).resolve().parents[1]
# Single-factor tests. Last two are deliberately harsh negative controls, separate from mild changes.
VARIANTS = {
    "brightness": [0.8, 1.15],
    "contrast": [0.85, 1.15],
    "tint": [-0.08, 0.08],
    "rotation": [-4, 4],
    "crop": [0.05, 0.12],
    "jpeg": [55],
    "resolution": [640],
    "blur": [1.5],
    "stress_dark": [0.2],
    "stress_resolution": [144],
}


def sha(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def dump(path: Path, data: object) -> None:
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, allow_nan=False, indent=2) + "\n", encoding="utf-8")
    tmp.replace(path)


def synthetic() -> dict:
    result = {}
    for name in ("person-001", "person-002"):
        provenance = ROOT / "examples/demo_cases" / name / "provenance.json"
        front = json.loads(provenance.read_text(encoding="utf-8"))["published_images"]["front"]
        photo = ROOT / "web/public/sample/demo" / name / "front.jpg"
        if sha(photo) != front["sha256"]:
            raise ValueError("Approved measurement master changed")
        result[name] = [photo]
    return result


def cross_dataset(manifest: Path) -> dict:
    manifest = manifest.resolve()
    if not manifest.is_relative_to((ROOT / "data").resolve()):
        raise ValueError("Keep private manifests under data/")
    data = json.loads(manifest.read_text(encoding="utf-8-sig"))
    seen = {sha(paths[0]) for paths in synthetic().values()}
    groups = {}
    for row in data["subjects"]:
        if row.get("consent_local_cv") is not True or row.get("independent_captures") is not True:
            raise ValueError("Require explicit local CV consent and independent captures")
        key = row["id"]
        if not re.fullmatch(r"s\d{3,6}", key) or key in groups or len(row["captures"]) < 2:
            raise ValueError("Expected unique pseudonym and at least two captures")
        groups[key] = []
        for capture in row["captures"]:
            if not all(capture.get(k) for k in ("device", "session", "light", "setting")):
                raise ValueError("Missing capture conditions")
            path = (manifest.parent / capture["file"]).resolve()
            if not path.is_relative_to(manifest.parent) or not path.is_file():
                raise ValueError("Capture must be local and inside the dataset")
            identity = sha(path)
            if identity in seen:
                raise ValueError("Duplicate bytes or synthetic demo are not independent captures")
            seen.add(identity)
            groups[key].append(path)
    if not groups:
        raise ValueError("Empty dataset")
    return groups


def transform(source: Path, folder: Path, op: str, size: float) -> Path:
    if op in ("base", "repeat", "cross"):
        return source
    im = open_rgb(source)
    if op in ("brightness", "stress_dark"):
        im = ImageEnhance.Brightness(im).enhance(size)
    elif op == "contrast":
        im = ImageEnhance.Contrast(im).enhance(size)
    elif op == "tint":
        rgb = np.asarray(im) * [1 + size, 1, 1 - size]
        im = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8))
    elif op == "rotation":
        im = im.rotate(size, resample=Image.Resampling.BICUBIC, fillcolor=(128, 128, 128))
    elif op == "crop":
        w, h = im.size
        dx, dy = round(w * size), round(h * size)
        im = im.crop((dx, dy, w - dx, h - dy))
    elif op == "jpeg":
        target = folder / "front.jpg"
        im.save(target, quality=int(size))
        return target
    elif op in ("resolution", "stress_resolution"):
        im.thumbnail((int(size), int(size)), Image.Resampling.LANCZOS)
    elif op == "blur":
        im = im.filter(ImageFilter.GaussianBlur(size))
    else:
        raise ValueError("Unknown transform")
    target = folder / "front.png"
    im.save(target)
    return target


def measure(source: Path, op: str, size: float) -> dict:
    partial = {}
    with TemporaryDirectory() as directory:
        folder = Path(directory)
        photo = transform(source, folder, op, size)
        start = time.perf_counter()
        try:
            result = run_pipeline(
                {"front": photo},
                {},
                run_dir=folder,
                cv_only=True,
                on_partial=lambda key, value: partial.update({key: value}),
            )
        except PipelineError as exc:
            if exc.code != "qc_failed":
                raise
            qc = exc.payload["input_quality"]["photos"][0]
            return {"qc": "reject", "issues": qc["issues"], "ms": round(1000 * (time.perf_counter() - start), 2)}
        elapsed = round(1000 * (time.perf_counter() - start), 2)
        qc = result["input_quality"]["photos"][0]
        shape = (partial["anchors"]["anchors"] or {}).get("face_shape_heuristic", {})
        profile = result["measurement_profile"] or {}
        return {
            "ms": elapsed,
            "qc": qc["status"],
            "issues": qc["issues"],
            "shape": shape.get("top"),
            "ambiguous": shape.get("ambiguous"),
            "ridge": result["learned_attractiveness"]["display_score"],
            "ridge_missing": result["learned_attractiveness"]["unavailable_reason"],
            "geometry": result["aesthetic_score"]["overall_score"],
            "metrics": {m["id"]: m["value"] for m in profile.get("metrics", []) if m["view"] == "front"},
        }


def fingerprint(args: argparse.Namespace, groups: dict) -> dict:
    paths = [
        Path(__file__),
        *sorted((ROOT / "config").glob("*.yaml")),
        *sorted((ROOT / "src/aesthetic_passport").rglob("*.py")),
    ]
    return {
        "base_commit": subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip(),
        "code_and_config_sha256": hashlib.sha256("".join(sha(p) for p in paths).encode()).hexdigest(),
        "dataset": "demo-front-v1" if not args.cross else "independent-" + sha(args.cross)[:12],
        "images_sha256": {key: list(map(sha, photos)) for key, photos in groups.items()},
        "experiment": args.mode,
        "seed": args.seed,
        "repeats_including_base": args.repeats,
        "variants": VARIANTS if args.mode in ("all", "perturb") else {},
        "python": platform.python_version(),
        "platform": platform.system(),
        "libraries": {k: version(k) for k in ("mediapipe", "numpy", "pillow", "opencv-contrib-python")},
        "models": {name: sha(models_dir() / name) for name in (FACE_MODEL, SEG_MODEL)},
        "ridge": load_config()["artifact_sha256"] if args.ridge_research else "off",
        "prompt": "NOT APPLICABLE (cv_only)",
        "concurrency": 1,
        "external_calls": 0,
        "extra_retries": args.retry,
    }


def schedule(groups: dict, mode: str, repeats: int, seed: int) -> list:
    jobs = []
    rng = random.Random(seed)
    for key, photos in groups.items():
        jobs.append((key, photos[0], "base", 0))
        if mode in ("all", "repeat"):
            jobs.extend((key, photos[0], "repeat", i) for i in range(1, repeats))
        if mode in ("all", "perturb"):
            variants = [(key, photos[0], op, v) for op, sizes in VARIANTS.items() for v in sizes]
            rng.shuffle(variants)
            jobs.extend(variants)
        if mode == "cross":
            jobs.extend((key, path, "cross", i) for i, path in enumerate(photos[1:], 1))
    return jobs


def run(args: argparse.Namespace) -> Path:
    if is_production():
        raise ValueError("Offline experiments may not run in production")
    if (args.mode == "cross") != bool(args.cross):
        raise ValueError("Use --mode cross --cross data/.../manifest.json for independent photos")
    if args.repeats < 2 or args.retry < 0:
        raise ValueError("Invalid repeat or retry count")
    if args.ridge_research:
        if args.cross:
            raise ValueError("Research Ridge restricted to approved synthetic masters")
        verified_artifact(load_config())
    os.environ.update(QC_MODE="real", BEAUTYAI_RIDGE_MODE="research" if args.ridge_research else "off")
    groups = cross_dataset(args.cross) if args.cross else synthetic()
    meta = fingerprint(args, groups)
    jobs = schedule(groups, args.mode, args.repeats, args.seed)
    if len(jobs) * (1 + args.retry) > args.max_attempts:
        raise ValueError("Experiment exceeds the worst-case attempt budget")
    key = hashlib.sha256(json.dumps(meta, sort_keys=True).encode()).hexdigest()[:16]
    output = ROOT / "runs/eval-cv" / key
    output.mkdir(parents=True, exist_ok=True)
    cache = output / "checkpoint.json"
    rows = json.loads(cache.read_text(encoding="utf-8")) if args.resume and cache.exists() else []
    if cache.exists() and not args.resume:
        raise ValueError("Cache exists. Pass --resume or change --seed for a fresh run")
    first = True
    for subject, source, op, value in jobs[len(rows) :]:
        errors = []
        for attempt in range(args.retry + 1):
            state = "first_in_process" if first else "subsequent"
            first = False
            try:
                result = measure(source, op, value)
                break
            except Exception as exc:  # noqa: BLE001 -- record failures without logging private exception text
                errors.append(type(exc).__name__)
                result = {"qc": "error", "issues": [type(exc).__name__]}
        rows.append(
            {
                "subject": subject,
                "op": op,
                "value": value,
                "state": state,
                "errors": errors,
                "utc": datetime.now(UTC).isoformat(),
                **result,
            }
        )
        dump(cache, rows)
    from eval.cv_report import report

    report(output, meta, rows)
    print(f"Local outputs in runs/eval-cv/{key}/ | QC: {dict(Counter(r['qc'] for r in rows))}")
    if any(r["qc"] == "error" for r in rows):
        raise SystemExit(1)
    return output


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--mode", choices=("all", "repeat", "perturb", "cross"), default="all")
    parser.add_argument("--cross", type=Path)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--repeats", type=int, default=3)
    parser.add_argument("--retry", type=int, default=1)
    parser.add_argument("--max-attempts", type=int, default=120)
    parser.add_argument("--ridge-research", action="store_true")
    parser.add_argument("--resume", action="store_true")
    run(parser.parse_args())
