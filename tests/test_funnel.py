import json
from datetime import timedelta

from fastapi.testclient import TestClient

from aesthetic_passport.api.app import create_app
from aesthetic_passport.api.settings import Settings
from aesthetic_passport.api.store import now
from scripts.funnel import analyze


def test_closed_vocabulary_dedup_and_cohorts(tmp_path):
    settings = Settings(runs_dir=tmp_path / "runs", run_jobs_inline=True)
    day = now().date()
    payload = {"version": "s1", "segment": "production", "session": "ac" * 16, "name": "landing_view", "detail": "",
                   "source": "xhs", "campaign": "note2", "variant": "B"}
    with TestClient(create_app(settings)) as client:
        def post(**kwargs):
            return client.post("/api/events", json={**payload, **kwargs}).status_code

        assert post() == post() == 204
        assert post(photo="sensitive") == post(source="not-a-channel") == post(detail="person") == 422
        assert post(session="not-an-id") == post(name="next_need", detail="secret") == 422
        assert post(name="assessment_start") == post(name="next_need", detail="hair") == 204
        assert post(name="qc_pass") == post(name="qc_fail", detail="reject") == 204
        assert post(name="sample_report_view", segment="sample") == 204
        assert post(name="drape_use", segment="sample") == 204
        assert post(name="studio_use", segment="sample") == 204
        assert post(segment="test") == post(segment="internal") == 204
        assert client.get("/api/events").status_code == 405

        def report(segment, start=day):
            return analyze(settings.db_path, start, start + timedelta(days=1), segment)

        totals = report("production")["total"]
        assert totals["landing_sessions"] == [{"source": "xhs", "campaign": "note2", "variant": "B", "sessions": 1}]
        assert totals["rates"]["assessment_start"]["rate"] == totals["rates"]["qc_pass"]["rate"] == 1
        assert totals["rates"]["price_interest"]["rate"] is None
        assert totals["first_need"] == {"hair": 1}
        assert "drape_use" not in totals["sessions_by_event"]
        assert report("sample")["total"]["rates"]["studio_use"]["rate"] == 1
        assert not report("production", day - timedelta(days=1))["by_campaign"]
        assert payload["session"] not in json.dumps(totals)
