"""Probe public health/CORS. --qc sends one approved synthetic JPEG to the fixed production QC endpoint."""
import argparse
import hashlib
import json
import sys
import time
from datetime import UTC, datetime
from pathlib import Path

import httpx

ORIGIN = "https://beautytest.byliyz.com"
BASE = "https://aesthetic-passport-api.onrender.com"
IMAGE = Path(__file__).resolve().parents[1] / "web/public/sample/demo/person-001/front.jpg"
SHA256 = "b2c7b0677d05cd07bc3835b699bf2c2fccf09f895d6c8ba6d376366850460cf2"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--qc", action="store_true", help="Also check real QC with fixed synthetic P001")
    args = parser.parse_args()
    ok = True
    with httpx.Client(base_url=BASE, headers={"Origin": ORIGIN}, timeout=100) as client:
        for path in ["/api/health", "/api/health"] + (["/api/qc"] if args.qc else []):
            record = {"time": datetime.now(UTC).isoformat(), "path": path}
            start = time.perf_counter()
            try:
                if path == "/api/qc":
                    data = IMAGE.read_bytes()
                    if hashlib.sha256(data).hexdigest() != SHA256:
                        raise ValueError("Unapproved file")
                    res = client.post(path, files={"file": ("front.jpg", data, "image/jpeg")}, data={"role": "front"})
                else:
                    res = client.get(path)
                cors = res.headers.get("access-control-allow-origin") == ORIGIN
                record.update(status_code=res.status_code, cors=cors)
                res.raise_for_status()
                body = res.json()
                if path == "/api/health":
                    keys = ("environment", "analysis_provider", "image_edit_provider", "payment_provider",
                            "qc_mode", "demo", "invite_required", "price_cny")
                    record.update({k: body.get(k) for k in keys})
                    passed = (body.get("ok") is True and body.get("environment") == "production"
                              and body.get("qc_mode") == "real" and body.get("demo") is False)
                else:
                    record.update(mode=body.get("mode"), status=body.get("status"))
                    passed = body.get("mode") == "real" and body.get("status") in ("ok", "warn")
                record["pass"] = cors and passed
            except (httpx.HTTPError, ValueError, OSError, AttributeError) as exc:
                record.update({"pass": False, "error": type(exc).__name__})
            record["seconds"] = round(time.perf_counter() - start, 3)
            print(json.dumps(record), flush=True)
            if not record["pass"]:
                ok = False
                if path == "/api/health":
                    break
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
