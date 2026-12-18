// ISO 3166-1 alpha-2 codes for regions where explicit opt-in consent is
// required before storing analytics/advertising cookies (GDPR, UK GDPR, nFADP).
export const CONSENT_REQUIRED_REGIONS = [
  // EU
  "AT",
  "BE",
  "BG",
  "HR",
  "CY",
  "CZ",
  "DK",
  "EE",
  "FI",
  "FR",
  "DE",
  "GR",
  "HU",
  "IE",
  "IT",
  "LV",
  "LT",
  "LU",
  "MT",
  "NL",
  "PL",
  "PT",
  "RO",
  "SK",
  "SI",
  "ES",
  "SE",
  // EEA (non-EU)
  "IS",
  "LI",
  "NO",
  // UK
  "GB",
  // Switzerland
  "CH",
] as const;

export function isConsentRequiredCountry(
  country: string | null | undefined,
): boolean {
  if (!country) return true; // safe default when geo is unknown
  return (CONSENT_REQUIRED_REGIONS as readonly string[]).includes(
    country.toUpperCase(),
  );
}

// Time zones outside Europe/* that sit in a consent-required region.
const CONSENT_REQUIRED_ZONES = new Set([
  "Africa/Ceuta", // Ceuta and Melilla, Spain
  "Atlantic/Azores",
  "Atlantic/Canary",
  "Atlantic/Faroe",
  "Atlantic/Madeira",
  "Atlantic/Reykjavik",
  "Arctic/Longyearbyen",
  "Asia/Famagusta",
  "Asia/Nicosia",
]);

/**
 * Whether a visitor in this IANA time zone should be asked for consent. Read in the browser,
 * so pages need nothing from the request and can be served whole from the CDN (the country
 * header made every page render per visit). All of Europe/* counts, so a few non-EU zones get
 * the banner too; an unknown zone is asked, as an unknown country was. Google's own consent
 * defaults (layout.tsx) still go by its region detection, whatever this says.
 */
export function isConsentRequiredTimeZone(
  timeZone: string | null | undefined,
): boolean {
  if (!timeZone) return true;
  return (
    timeZone.startsWith("Europe/") ||
    CONSENT_REQUIRED_ZONES.has(timeZone) ||
    // Legacy aliases browsers can still report
    [
      "GB",
      "GB-Eire",
      "Eire",
      "Iceland",
      "Portugal",
      "Poland",
      "WET",
      "CET",
      "MET",
      "EET",
    ].includes(timeZone)
  );
}

export function browserTimeZone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
}
