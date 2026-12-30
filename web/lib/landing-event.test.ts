import { afterEach, describe, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({ useFixture: false }));
vi.mock("./flags", () => ({ flags: state }));
import { trackLandingView } from "./landing-event";
import { funnel } from "./funnel";
afterEach(() => { vi.unstubAllGlobals(); state.useFixture = false; sessionStorage.clear(); history.replaceState(null, "", "/"); });
describe("landing telemetry", () => {
  it("sends only allowlisted first-touch fields without loading report fixtures", async () => {
    const fetcher = vi.fn(() => Promise.resolve(new Response(null, { status: 204 })));
    vi.stubGlobal("fetch", fetcher);
    history.replaceState(null, "", "/?utm_source=xhs&utm_campaign=note3&exp=A&ref=private");
    await trackLandingView("hair", "xhs01");
    await trackLandingView("hair", "xhs01");
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher).toHaveBeenCalledWith(expect.stringMatching(/\/api\/events$/), expect.objectContaining({
      method: "POST", referrerPolicy: "no-referrer", body: JSON.stringify({
        version: "s1", session: JSON.parse(sessionStorage.getItem("beauty:s1")!).session, source: "xhs", campaign: "note3", variant: "A", segment: "test", name: "landing_view", detail: "",
      }),
    }));
    expect(JSON.parse(sessionStorage.getItem("beauty:s1")!)).toMatchObject({
      variant: "A", source: "xhs", campaign: "note3", segment: "test",
    });
    expect(JSON.stringify(fetcher.mock.calls)).not.toContain("private");
  });
  it("makes no network call in fixture mode", async () => {
    const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher); state.useFixture = true;
    await trackLandingView(null, null);
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("separates the public sample and keeps internal visits out of production", async () => {
    const fetcher = vi.fn((_url: string, _options: RequestInit) => Promise.resolve(new Response(null, { status: 204 })));
    vi.stubGlobal("fetch", fetcher);
    sessionStorage.setItem("beauty:s1", JSON.stringify({
      session: "a".repeat(32), source: "github", campaign: "none", variant: "none", segment: "production",
    }));
    history.replaceState(null, "", "/report/sample");
    await funnel("sample_report_view");
    history.replaceState(null, "", "/start");
    await funnel("assessment_start");
    history.replaceState(null, "", "/?traffic=internal");
    await funnel("landing_view");
    history.replaceState(null, "", "/report/sample");
    await funnel("sample_report_view");
    expect(fetcher.mock.calls.map(([, opts]) => JSON.parse(String(opts.body)).segment))
      .toEqual(["sample", "production", "internal", "internal"]);
  });
  it("keeps a tracking failure from affecting the homepage", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("offline"))));
    await expect(trackLandingView(null, null)).resolves.toBeUndefined();
  });
});
