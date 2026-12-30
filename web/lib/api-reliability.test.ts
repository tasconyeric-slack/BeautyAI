import { afterEach, describe, expect, it, vi } from "vitest";
import { httpBackend } from "./api";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("HTTP failure boundaries", () => {
  it.each(["connect", "body"])("aborts a stalled %s without replaying the upload", async (stage) => {
    vi.useFakeTimers();
    const fetcher = vi.fn((_url, init) => {
      const pending = () => new Promise((_, reject) =>
        init.signal.addEventListener("abort", () => reject(new Error("aborted"))));
      return stage === "connect" ? pending() : Promise.resolve({ ok: true, status: 200, json: pending });
    });
    vi.stubGlobal("fetch", fetcher);
    const result = expect(httpBackend.qc("front", new Blob())).rejects.toMatchObject({
      status: 0, body: { code: "timeout" },
    });
    await vi.advanceTimersByTimeAsync(90_000);
    await result;
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it.each(["<html>gateway</html>", "null", "{}", "[]"])("rejects invalid success payload %s", async (text) => {
    vi.stubGlobal("fetch", async () => new Response(text));
    await expect(httpBackend.health()).rejects.toMatchObject({ status: 502, body: { code: "invalid_response" } });
  });

  it("suppresses server diagnostics and preserves the deletion tombstone", async () => {
    const answer = (status: number) => new Response(JSON.stringify({
      error: { code: "deleted", detail: "private diagnostics", deleted_at: "2026-10-11" },
    }), { status });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(answer(500)).mockResolvedValueOnce(answer(410)));
    await expect(httpBackend.get("test")).rejects.toMatchObject({
      status: 500, body: { detail: "服务暂时不可用，请稍后重试" },
    });
    await expect(httpBackend.get("test")).rejects.toMatchObject({
      status: 410, body: { code: "deleted", deleted_at: "2026-10-11" },
    });
  });
});
