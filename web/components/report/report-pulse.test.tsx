import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ReportPulse } from "./report-pulse";
import { funnel } from "@/lib/funnel";

vi.mock("@/lib/funnel", () => ({ funnel: vi.fn() }));
afterEach(() => { cleanup(); vi.unstubAllEnvs(); vi.clearAllMocks(); });

it("separates sample interactions and only sends controlled values", () => {
  vi.stubEnv("NEXT_PUBLIC_PRICE_SURVEY", "1");
  render(<><section id="studio"><button data-sample-drape="1">换色</button></section><ReportPulse mode="sample" /></>);
  fireEvent.click(screen.getByText("换色"));
  fireEvent.click(screen.getByText("选发型"));
  expect(funnel).toHaveBeenCalledWith("sample_report_view");
  expect(funnel).toHaveBeenCalledWith("drape_use");
  expect(funnel).toHaveBeenCalledWith("next_need", "hair");
  expect(screen.queryByText("我有兴趣")).toBeNull();
});

it("offers a non-transactional price survey only to free reports with an explicit flag", () => {
  vi.stubEnv("NEXT_PUBLIC_PRICE_SURVEY", "0");
  const { rerender } = render(<ReportPulse mode="free" />);
  expect(screen.queryByText("我有兴趣")).toBeNull();
  vi.stubEnv("NEXT_PUBLIC_PRICE_SURVEY", "1");
  rerender(<ReportPulse mode="free" />);
  expect(screen.getByText(/尚未开放/)).toBeTruthy();
  fireEvent.click(screen.getByText("我有兴趣"));
  expect(funnel).toHaveBeenCalledWith("price_view");
  expect(funnel).toHaveBeenCalledWith("price_interest");
});
