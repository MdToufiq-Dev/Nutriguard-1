/**
 * FILE: server/engine/zones.ts
 * PIPELINE STEPS: 4 (region ladder).
 * PURPOSE: Resolves free-text country, state, and city input into the catalog zone and coastal status.
 * INPUTS: A free-text location. OUTPUTS: A deterministic ResolvedLocation.
 * USES LLM: NO
 * DEPENDS ON: None
 */

export type Zone = "north" | "south" | "east" | "west" | "unmapped";

export interface ResolvedLocation {
  zoneKey: Zone;
  label: string;
  country: string;
  region: string;
  city: string;
  zone: Zone;
  coastal: boolean;
  matchedState?: string;
}

// REVIEW: dietitian — this is a catalog geography map, not a clinical rule.
const ZONE_TERMS: Record<Exclude<Zone, "unmapped">, string[]> = {
  west: ["maharashtra", "gujarat", "goa", "rajasthan", "dadra and nagar haveli", "daman and diu", "mumbai", "pune", "nagpur", "nashik"],
  north: ["punjab", "haryana", "delhi", "uttar pradesh", "uttarakhand", "himachal pradesh", "jammu and kashmir", "ladakh", "chandigarh", "madhya pradesh"],
  south: ["karnataka", "kerala", "tamil nadu", "andhra pradesh", "telangana", "puducherry", "lakshadweep", "bengaluru", "bangalore", "chennai", "hyderabad", "kochi", "mangalore", "udupi"],
  east: ["west bengal", "odisha", "orissa", "bihar", "jharkhand", "assam", "sikkim", "meghalaya", "tripura", "manipur", "mizoram", "nagaland", "arunachal pradesh", "chhattisgarh", "andaman and nicobar", "kolkata", "puri"],
};

const COASTAL_TERMS = new Set([
  "mumbai", "thane", "raigad", "ratnagiri", "sindhudurg", "konkan", "goa", "mangalore", "udupi", "kochi", "kozhikode", "chennai", "visakhapatnam", "kolkata", "puri", "surat", "kerala",
]);

/**
 * Resolve a location across every comma-separated component.
 * RULE: A known state or city wins regardless of which input box contains it; legacy zone names remain valid.
 * WHY: Users commonly put a city in the state field or include country text in the city field.
 * EXAMPLE: "Maharashtra, mumbai, mumbai India" -> west and coastal.
 * INVARIANT: Unknown or non-Indian locations never receive a guessed Indian zone.
 */
export function resolveLocation(freeText: string): ResolvedLocation {
  const parts = freeText
    .split(",")
    .map((part) => part.trim().toLowerCase())
    .filter(Boolean);
  const combined = parts.join(" ");
  const country = parts[0] ?? "";
  const region = parts[1] ?? "";
  const city = parts[2] ?? parts[parts.length - 1] ?? "";
  const openRegion = !parts.length || parts.includes("all") || parts.includes("global");
  const legacy = parts.find((part): part is Exclude<Zone, "unmapped"> | "all" => ["north", "south", "east", "west", "all"].includes(part));
  if (legacy && legacy !== "all") return makeResolved(legacy, legacy, country, region, city, parts.some((part) => COASTAL_TERMS.has(part)));
  if (openRegion) return makeResolved("unmapped", "Open region", country, region, city, false);

  for (const zone of ["west", "north", "south", "east"] as const) {
    const matched = ZONE_TERMS[zone].find((term) => containsLocationTerm(combined, term));
    if (matched) {
      return makeResolved(
        zone,
        matched,
        country,
        region,
        city,
        parts.some((part) => [...COASTAL_TERMS].some((term) => containsLocationTerm(part, term))) || (zone === "south" && parts.some((part) => part === "kerala")),
        matched,
      );
    }
  }
  return makeResolved("unmapped", "Open region", country, region, city, false);
}

/**
 * Identify whether the current catalog can safely act as a fallback.
 * RULE: only India, legacy Indian zones, or an empty/open location may use the Indian catalog's universal dishes.
 * WHY: labeling Indian staples as universal caused America/New York selections to receive unrelated meals.
 * EXAMPLE: "America, New York, New York" -> false; "India, Karnataka, Bagalkote" -> true.
 * INVARIANT: a known foreign location never receives an Indian fallback dish.
 */
export function isIndianCatalogLocation(freeText: string): boolean {
  const parts = freeText.split(",").map((part) => part.trim().toLowerCase()).filter(Boolean);
  if (parts.length === 0 || parts.includes("all") || parts.includes("global")) return true;
  if (parts.some((part) => part === "india" || part.endsWith(" india"))) return true;
  return Object.values(ZONE_TERMS).some((terms) => terms.some((term) => parts.some((part) => containsLocationTerm(part, term))));
}

function makeResolved(zoneKey: Zone, label: string, country: string, region: string, city: string, coastal: boolean, matchedState?: string): ResolvedLocation {
  return { zoneKey, label, country, region, city, zone: zoneKey, coastal, matchedState };
}

function containsLocationTerm(haystack: string, term: string): boolean {
  return new RegExp(`(?:^|\\s)${escapeRegExp(term)}(?:$|\\s)`, "i").test(haystack);
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
