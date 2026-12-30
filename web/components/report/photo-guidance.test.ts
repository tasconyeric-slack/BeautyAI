import { expect, it } from "vitest";
import { sampleReportResponse } from "@/lib/fixture/backend";
import { captureTip, colorTip, contourTip } from "./photo-guidance";

it("attributes retake signals only to the affected front view", () => {
  const quality = structuredClone(sampleReportResponse("female").passport!.input_quality);
  const front = quality.photos[0];
  quality.photos = [front, { ...front, photo_id: "smile", issues: ["blurry"] }];
  expect(captureTip(quality)).toBe("");
  front.issues = ["pose_off_axis", "beauty_filter_suspect", "overexposed"];
  expect(captureTip(quality)).toMatch(/角度.*曝光.*可能经过平滑/);
  expect(captureTip(null)).toBe("");
  expect(colorTip(quality)).not.toContain("不同照片");
  expect(colorTip({ ...quality, lighting_consistency: "low" })).toContain("不同照片");
});

it("requires measured side evidence, even if a side view was uploaded", () => {
  const p = structuredClone(sampleReportResponse("female").passport!);
  expect(contourTip(p)).not.toContain("另拍");
  p.measurement_profile!.views!.find(v => v.role === "profile90")!.status = "not_provided";
  expect(contourTip(p)).toContain("90°");
});
