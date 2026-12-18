import { describe, expect, it } from "vitest";
import { isConsentRequiredTimeZone } from "./consent-region";

describe("isConsentRequiredTimeZone", () => {
  it("asks visitors in Europe, the UK and the EEA islands", () => {
    for (const tz of [
      "Europe/London",
      "Europe/Rome",
      "Europe/Dublin",
      "Europe/Zurich",
      "Europe/Oslo",
      "Atlantic/Reykjavik",
      "Atlantic/Canary",
      "Asia/Nicosia",
      "Africa/Ceuta",
    ]) {
      expect(isConsentRequiredTimeZone(tz), tz).toBe(true);
    }
  });

  it("does not ask visitors elsewhere", () => {
    for (const tz of [
      "America/New_York",
      "America/Los_Angeles",
      "America/Toronto",
      "Asia/Tokyo",
      "Australia/Sydney",
      "UTC",
    ]) {
      expect(isConsentRequiredTimeZone(tz), tz).toBe(false);
    }
  });

  it("asks when the zone is unknown", () => {
    expect(isConsentRequiredTimeZone(undefined)).toBe(true);
    expect(isConsentRequiredTimeZone("")).toBe(true);
  });
});
