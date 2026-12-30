// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import { stagePhoto, takePhoto, forgetPhoto } from "./local-photo";

it("hands the photo only to its reveal once, without web storage", () => {
  stagePhoto("a", "synthetic");
  expect(sessionStorage.getItem("ap_local_photo:a")).toBeNull();
  expect(takePhoto("b")).toBeNull();
  expect(takePhoto("a")).toBe("synthetic");
  expect(takePhoto("a")).toBeNull();
});
it("forgets both pending and legacy bytes on deletion and expires unused handoffs", () => {
  vi.useFakeTimers();
  try {
    sessionStorage.setItem("ap_local_photo:a", "old");
    stagePhoto("a", "synthetic");
    forgetPhoto("a");
    expect(sessionStorage.getItem("ap_local_photo:a")).toBeNull();
    expect(takePhoto("a")).toBeNull();
    stagePhoto("b", "synthetic");
    vi.advanceTimersByTime(60001);
    expect(takePhoto("b")).toBeNull();
  } finally { vi.useRealTimers(); }
});
