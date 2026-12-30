import { flags } from "./flags";

export type FunnelEvent =
  | "landing_view" | "sample_report_view" | "assessment_start" | "consent_complete"
  | "upload_success" | "upload_fail" | "qc_pass" | "qc_fail" | "analysis_start" | "analysis_success"
  | "analysis_fail" | "report_view" | "full_report_view" | "score_view" | "recommendation_view"
  | "hair_option_change" | "stylist_copy" | "drape_use" | "report_export"
  | "next_need" | "price_view" | "price_interest" | "studio_use";

const key = "beauty:s1";
const sources = ["xhs", "wechat", "portfolio", "github"];

function firstTouch() {
  const query = new URLSearchParams(location.search);
  const traffic = query.get("traffic");
  const previous = sessionStorage.getItem(key);
  // Internal/test sessions stay isolated across routes, including the sample.
  if (previous && traffic !== "test" && traffic !== "internal") return JSON.parse(previous);
  const source = query.get("utm_source") || query.get("ref");
  const campaign = query.get("utm_campaign") || "";
  const variant = query.get("exp");
  const segment = traffic === "internal" ? "internal"
    : traffic === "test" || location.hostname !== "beautytest.byliyz.com" ? "test" : "production";
  if (previous && JSON.parse(previous).segment === segment) return JSON.parse(previous);
  const touch = {
    session: crypto.randomUUID().replaceAll("-", ""),
    segment, variant: variant === "A" || variant === "B" ? variant : "none",
    source: !source ? "direct" : sources.includes(source) ? source : /^xhs_?0?[1-5]$/.test(source) ? "xhs" : "other",
    campaign: /^note[1-5]$/.test(campaign) ? campaign : "none",
  };
  sessionStorage.setItem(key, JSON.stringify(touch));
  return touch;
}

const sent = new Set<string>();

/** Tab-scoped first occurrences. Never send paths, query strings, passport IDs or report fields. */
export async function funnel(name: FunnelEvent, detail = "") {
  if (typeof window === "undefined" || flags.useFixture) return;
  let token: string | undefined;
  try {
    const { session, source, campaign, variant, segment: cohort } = firstTouch();
    const sample = /^\/(report\/sample|p\/ap_(sample|demo)_)/.test(location.pathname);
    const segment = cohort === "production" && sample ? "sample" : cohort;
    token = [session, segment, name, detail].join(":");
    if (sent.has(token)) return;
    sent.add(token);
    const base = (process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:8000").replace(/\/$/, "");
    const res = await fetch(base + "/api/events", {
      method: "POST", cache: "no-store", keepalive: true, referrerPolicy: "no-referrer",
      credentials: "omit", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ version: "s1", session, source, campaign, variant, segment, name, detail }),
    });
    if (!res.ok) sent.delete(token);
  } catch {
    if (token) sent.delete(token);
  }
}
