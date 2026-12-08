/**
 * FILE: server/engine/location.ts
 * PIPELINE STEPS: 1 (location normalization and region identity).
 * PURPOSE: Converts country/state/place text into a deterministic specificity chain for regional dish matching.
 * INPUTS: User-entered comma-separated location. OUTPUTS: Normalized country, state, place, chain, and key.
 * USES LLM: NO
 * DEPENDS ON: None.
 */

export interface ResolvedLocationChain {
  country: string;
  state?: string;
  place?: string;
  chain: string[];
  key: string;
}

// REVIEW: geography aliases should be reviewed as the catalog expands beyond India.
const KNOWN_COUNTRIES = new Set(["india", "united states", "us", "usa", "france", "germany", "japan", "uk", "united kingdom", "south korea", "korea", "republic of korea"]);
const INDIA_STATES = new Set([
  "andhra pradesh", "assam", "bihar", "goa", "gujarat", "karnataka", "kerala", "madhya pradesh",
  "maharashtra", "odisha", "punjab", "rajasthan", "tamil nadu", "telangana", "uttar pradesh", "west bengal",
]);
const ALIASES: Record<string, string> = {
  bombay: "mumbai",
  bengaluru: "bengaluru",
  bangalore: "bengaluru",
  nyc: "new york",
  us: "united states",
  usa: "united states",
  america: "united states",
  newyork: "new york",
  korea: "south korea",
  "republic of korea": "south korea",
};

/**
 * Normalize location fields independent of the form box used.
 * RULE: known countries and Indian states are identified wherever they occur; remaining parts retain user text.
 * WHY: users often enter a city or state in the wrong field, and regional matching must remain deterministic.
 * EXAMPLE: "Paris, France" -> country France, place Paris, chain [paris, france].
 * INVARIANT: chain is lowercased, deduplicated, and ordered most-specific first.
 */
export function resolveLocation(text: string): ResolvedLocationChain {
  const parts = text.split(",").map((part) => canonical(part)).filter(Boolean);
  const countryIndex = parts.findIndex((part) => KNOWN_COUNTRIES.has(part));
  const stateIndex = parts.findIndex((part) => INDIA_STATES.has(part));
  const country = countryIndex >= 0 ? normalizeCountry(parts[countryIndex]!) : parts.at(-1) ?? "";
  const state = stateIndex >= 0 ? parts[stateIndex] : undefined;
  const place = parts.find((part, index) => index !== countryIndex && index !== stateIndex);
  const chain = dedupe([place, state, country]);
  return { country, state, place, chain, key: chain.join(",") };
}

function canonical(value: string): string {
  const normalized = value.trim().toLowerCase().replace(/\s+/g, " ");
  return ALIASES[normalized] ?? normalized;
}

function normalizeCountry(value: string): string {
  return value === "us" || value === "usa" ? "united states" : value;
}

function dedupe(values: Array<string | undefined>): string[] {
  return [...new Set(values.filter((value): value is string => Boolean(value)))];
}
