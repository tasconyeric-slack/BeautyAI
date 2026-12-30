import { funnel } from "./funnel";

/** Attribution is allowlisted at first touch. Never send the raw referral code. */
export function trackLandingView(_topic: string | null, _ref: string | null) {
  return funnel("landing_view");
}
