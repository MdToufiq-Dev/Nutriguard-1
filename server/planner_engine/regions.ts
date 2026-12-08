import { z } from "zod";
import type { Region, RegionalGuide } from "./types.js";

const legacyRegions = new Set(["all", "north", "south", "east", "west"]);
type GuideContent = Pick<
  RegionalGuide,
  | "title"
  | "overview"
  | "crops"
  | "availableFoods"
  | "proteinFoods"
  | "vitaminSources"
  | "popularHealthyFoods"
  | "famousDishes"
>;

const AI_REQUEST_TIMEOUT_MS = 20000;
const GUIDE_CACHE_MS = 24 * 60 * 60 * 1000;

export class RegionalProviderError extends Error {
  constructor(message: string, readonly statusCode: number) {
    super(message);
    this.name = "RegionalProviderError";
  }
}

const curatedGuides: Record<string, GuideContent> = {
  all: {
    title: "Food traditions across India",
    overview: "India's food systems vary widely by climate, season, community, and local market. These are broad examples rather than a complete list.",
    crops: ["Rice", "Wheat", "Millets", "Pulses", "Seasonal vegetables"],
    availableFoods: ["Rice and wheat staples", "Lentils and beans", "Seasonal fruits", "Leafy vegetables"],
    proteinFoods: ["Lentils and dals", "Chickpeas and beans", "Dairy foods where suitable"],
    vitaminSources: ["Leafy greens", "Seasonal fruits", "Carrots and gourds"],
    popularHealthyFoods: ["Dal with vegetables", "Seasonal fruit", "Millet and vegetable dishes"],
    famousDishes: ["Khichdi", "Idli with sambar", "Chana masala", "Vegetable poha"],
  },
  north: {
    title: "Northern Indian food traditions",
    overview: "Northern food traditions span plains, hills, and deserts, so ingredients change with altitude and season.",
    crops: ["Wheat", "Mustard", "Chickpeas", "Lentils", "Seasonal fruits and vegetables"],
    availableFoods: ["Whole-wheat roti", "Dal and chickpeas", "Leafy greens", "Curd and paneer where suitable"],
    proteinFoods: ["Chana and other pulses", "Dal and lentils", "Paneer where suitable"],
    vitaminSources: ["Seasonal greens", "Guava and citrus", "Carrots and tomatoes"],
    popularHealthyFoods: ["Dal with seasonal greens", "Chana with vegetables", "Vegetable dishes with whole grains"],
    famousDishes: ["Chole", "Rajma", "Sarson ka saag", "Bajra khichdi"],
  },
  south: {
    title: "Southern Indian food traditions",
    overview: "Southern India includes coastal, plateau, and inland climates. Rice, millets, pulses, coconut, and vegetables vary by state and season.",
    crops: ["Rice", "Millets", "Coconut", "Pulses", "Tamarind and seasonal produce"],
    availableFoods: ["Idli and dosa", "Sambar and lentil dishes", "Rice", "Seasonal greens and vegetables"],
    proteinFoods: ["Sambar and lentils", "Chickpeas and pulses", "Eggs or fish where suitable"],
    vitaminSources: ["Coconut and greens", "Banana and seasonal fruits", "Drumstick and other vegetables"],
    popularHealthyFoods: ["Idli with vegetable sambar", "Vegetable-rich dal", "Millet and vegetable meals"],
    famousDishes: ["Idli sambar", "Pesarattu", "Avial", "Vegetable pongal"],
  },
  east: {
    title: "Eastern Indian food traditions",
    overview: "Eastern food traditions reflect river plains, hills, and coastal areas. Rice, pulses, mustard, and seasonal vegetables are common examples.",
    crops: ["Rice", "Mustard", "Lentils", "Jute", "Seasonal greens and vegetables"],
    availableFoods: ["Rice and dal", "Mustard-seasoned vegetables", "Seasonal greens", "Fish in some coastal communities"],
    proteinFoods: ["Lentils and dal", "Chickpeas and beans", "Fish where suitable"],
    vitaminSources: ["Leafy greens", "Seasonal fruits", "Pumpkin and other vegetables"],
    popularHealthyFoods: ["Vegetable dal", "Seasonal greens with rice", "Lightly prepared fish where suitable"],
    famousDishes: ["Shorshe maach", "Cholar dal", "Litti chokha", "Moong dal khichdi"],
  },
  west: {
    title: "Western Indian food traditions",
    overview: "Western India ranges from arid inland areas to long coastlines. Millets, pulses, groundnuts, wheat, and seasonal produce are common examples.",
    crops: ["Millets", "Wheat", "Groundnuts", "Pulses", "Seasonal vegetables"],
    availableFoods: ["Bajra and other millet dishes", "Dal and chickpeas", "Vegetable preparations", "Seasonal fruit"],
    proteinFoods: ["Pulses and chickpeas", "Groundnuts where suitable", "Dairy foods where suitable"],
    vitaminSources: ["Seasonal vegetables", "Guava and citrus", "Leafy greens"],
    popularHealthyFoods: ["Millet rotla with vegetables", "Dal with seasonal produce", "Chickpea and vegetable dishes"],
    famousDishes: ["Dhokla", "Undhiyu", "Dal baati", "Bajra rotla with vegetables"],
  },
};

const guideSchema = z.object({
  title: z.string().trim().min(1).max(100),
  overview: z.string().trim().min(1).max(650),
  crops: z.array(z.string().trim().min(1).max(80)).min(3).max(8),
  availableFoods: z.array(z.string().trim().min(1).max(100)).min(3).max(8),
  proteinFoods: z.array(z.string().trim().min(1).max(120)).min(3).max(8),
  vitaminSources: z.array(z.string().trim().min(1).max(120)).min(3).max(8),
  popularHealthyFoods: z.array(z.string().trim().min(1).max(120)).min(3).max(8),
  famousDishes: z.array(z.string().trim().min(1).max(120)).min(3).max(8),
});

const note = "Food examples vary by season and locality.";

// ---------------------------------------------------------------------------
// Public entry point (with a 24-hour in-memory cache to save free API quota)
// ---------------------------------------------------------------------------

const guideCache = new Map<string, { at: number; guide: RegionalGuide }>();

export async function getRegionalGuide(region: Region): Promise<RegionalGuide> {
  const key = region.trim().toLowerCase();
  const hit = guideCache.get(key);
  if (hit && Date.now() - hit.at < GUIDE_CACHE_MS) return hit.guide;
  const guide = await loadRegionalGuide(region);
  // Do not cache a fallback response: the provider may recover on the next request.
  if (guide.source === "ai" || !isProviderFallbackEnabled()) {
    guideCache.set(key, { at: Date.now(), guide });
  }
  return guide;
}

async function loadRegionalGuide(region: Region): Promise<RegionalGuide> {
  const location = region.trim();
  const legacy = curatedGuides[location.toLowerCase()];
  const apiKey = process.env.REGIONAL_AI_API_KEY?.trim();
  const baseUrl = process.env.REGIONAL_AI_BASE_URL?.trim();
  const model = process.env.REGIONAL_AI_MODEL?.trim();
  const aiDisabled = process.env.REGIONAL_AI_DISABLED?.trim().toLowerCase() === "true";

  if (aiDisabled || (!baseUrl && !apiKey && !model)) {
    return makeCuratedGuide(location);
  }
  if (!baseUrl || !apiKey || !model) {
    if (baseUrl || apiKey || model) {
      throw new Error(
        "Regional AI is only partly configured. Set REGIONAL_AI_BASE_URL, REGIONAL_AI_API_KEY, and REGIONAL_AI_MODEL, or clear all three to use the curated guide.",
      );
    }
    throw new Error(
      "Enter a location and configure the regional data provider to load location-specific crops and foods.",
    );
  }

  const endpoint = getChatCompletionsEndpoint(baseUrl);
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        messages: [
          {
            role: "system",
            content:
              "Return only JSON with keys title, overview, crops, availableFoods, proteinFoods, vitaminSources, popularHealthyFoods, famousDishes. Give cautious, concise food-and-agriculture examples for the exact location supplied. Include a short overview paragraph, 3-8 locally grown crops, 3-8 carbohydrate sources such as grains or starchy staples in availableFoods, 3-8 local protein sources, 3-8 vitamin and mineral sources in vitaminSources, and 4-6 healthy or famous local dishes in famousDishes. Use short, common food names (for example 'Jowar roti', 'Toor dal'). Do not invent nutrition numbers or medical claims. Mention seasonal variation; do not claim a dish treats or prevents a condition.",
          },
          {
            role: "user",
            content: legacy && legacyRegions.has(location.toLowerCase())
              ? `Region: ${location.toLowerCase() === "all" ? "India, diverse regions" : `${location.toLowerCase()} India`}.`
              : `Location: ${location}`,
          },
        ],
      }),
      signal: AbortSignal.timeout(AI_REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    console.error("Regional AI request could not be sent.", error);
    if (isProviderFallbackEnabled()) return makeCuratedGuide(location);
    throw new RegionalProviderError(
      "Could not reach the regional AI provider. Check your internet connection and REGIONAL_AI_BASE_URL.",
      502,
    );
  }

  if (!response.ok) {
    if (isProviderFallbackEnabled()) return makeCuratedGuide(location);
    const providerBody = await response.text().catch(() => "");
    console.error(
      `Regional AI error ${response.status} at ${endpoint.origin}${endpoint.pathname} (model: ${model}):`,
      providerBody.slice(0, 500),
    );
    const providerMessage = extractProviderMessage(providerBody);

    if (response.status === 429) {
      const provider = endpoint.hostname === "generativelanguage.googleapis.com" ? "Gemini API" : "Regional AI provider";
      const rateLimitMessage = provider === "Gemini API"
        ? "Check your model's usage and rate limits in Google AI Studio. Wait for quota to reset before retrying."
        : "Check the provider's usage limits and wait for quota to reset before retrying.";
      const retryAfter = response.headers.get("retry-after");
      const retryHint = retryAfter ? ` Retry-After: ${retryAfter}.` : "";
      const providerHint = providerMessage ? ` Provider says: ${providerMessage}` : "";
      throw new RegionalProviderError(
        `${provider} returned HTTP 429: the request hit a rate limit or quota. ${rateLimitMessage}${retryHint}${providerHint}`,
        503,
      );
    }
    if (response.status === 503) {
      throw new RegionalProviderError("The regional AI provider is temporarily busy. Try again shortly.", 503);
    }
    if (response.status === 402) {
      throw new RegionalProviderError(
        "The regional AI provider returned HTTP 402, which usually means payment or API credits are required. Check the provider's API balance or billing.",
        502,
      );
    }
    if (response.status === 401 || response.status === 403) {
      throw new RegionalProviderError(
        `The regional AI provider rejected the API key. Check that the key is active and belongs to this provider. ${providerMessage}`.trim(),
        502,
      );
    }
    if (response.status === 404) {
      throw new RegionalProviderError(
        `The AI provider returned 404. Check that REGIONAL_AI_MODEL ("${model}") exists for your key and that REGIONAL_AI_BASE_URL ends with /v1beta/openai. Provider said: ${providerMessage}`.trim(),
        502,
      );
    }
    throw new RegionalProviderError(
      `Regional data provider returned HTTP ${response.status}. ${providerMessage}`.trim(),
      502,
    );
  }

  const providerResult: unknown = await response.json();
  const content = extractMessageContent(providerResult);
  let parsedContent: unknown;
  try {
    parsedContent = JSON.parse(cleanJsonContent(content));
  } catch (error) {
    throw new Error("Regional data provider returned content that was not valid JSON.", { cause: error });
  }
  // BUG-GUARD: some providers ignore the requested 3-8 item limit and return a longer list,
  // which previously turned a usable regional guide into a 500 validation error.
  const parsed = guideSchema.safeParse(limitGuideLists(parsedContent));
  if (!parsed.success) {
    throw new Error(`Regional data failed validation: ${parsed.error.message}`);
  }
  return makeGuide(location, parsed.data, "ai");
}

function getChatCompletionsEndpoint(baseUrl: string): URL {
  let endpoint: URL;
  try {
    endpoint = new URL(baseUrl);
  } catch (error) {
    throw new Error("REGIONAL_AI_BASE_URL must be a valid OpenAI-compatible chat-completions URL.", {
      cause: error,
    });
  }
  if (!endpoint.pathname.endsWith("/chat/completions")) {
    endpoint.pathname = `${endpoint.pathname.replace(/\/+$/, "")}/chat/completions`;
  }
  if (
    endpoint.protocol !== "https:" &&
    endpoint.hostname !== "localhost" &&
    endpoint.hostname !== "127.0.0.1"
  ) {
    throw new Error("Regional AI must use HTTPS unless it is a localhost provider.");
  }
  return endpoint;
}

// ---------------------------------------------------------------------------
// Guide building
// ---------------------------------------------------------------------------

function makeGuide(region: string, guide: GuideContent, source: "curated" | "ai"): RegionalGuide {
  return {
    region,
    ...guide,
    source,
    note,
  } as RegionalGuide;
}

function makeCuratedGuide(location: string): RegionalGuide {
  const legacy = curatedGuides[location.toLowerCase()];
  const curated = legacy && legacyRegions.has(location.toLowerCase()) ? legacy : curatedGuides.all;
  return makeGuide(location, curated, "curated");
}

function isProviderFallbackEnabled(): boolean {
  return process.env.REGIONAL_AI_FALLBACK_ON_ERROR?.trim().toLowerCase() === "true";
}
// ---------------------------------------------------------------------------
// Response parsing helpers
// ---------------------------------------------------------------------------

function extractProviderMessage(body: string): string {
  try {
    const parsed: unknown = JSON.parse(body);
    const first = Array.isArray(parsed) ? parsed[0] : parsed;
    if (isRecord(first) && isRecord(first.error) && typeof first.error.message === "string") {
      return first.error.message.slice(0, 300);
    }
  } catch {
    // The body was not JSON; fall through to the raw text.
  }
  return body.slice(0, 300);
}

function extractMessageContent(value: unknown): string {
  if (!isRecord(value) || !Array.isArray(value.choices)) {
    throw new Error("Regional data provider returned an unexpected response shape.");
  }
  const choice = value.choices[0];
  if (!isRecord(choice) || !isRecord(choice.message) || typeof choice.message.content !== "string") {
    throw new Error("Regional data provider did not return a message.");
  }
  return choice.message.content;
}

function cleanJsonContent(content: string): string {
  const trimmed = content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  return start >= 0 && end > start ? trimmed.slice(start, end + 1) : trimmed;
}

/**
 * Bound provider lists before validation.
 * RULE: keep at most the first eight string entries in each displayed food list; leave all other content untouched.
 * WHY: provider adherence to the list-size prompt is not reliable, but malformed entries must still fail validation.
 * EXAMPLE: nine crops become the first eight crops; numeric crops remain invalid.
 * INVARIANT: this helper never invents or rewrites food names.
 */
function limitGuideLists(value: unknown): unknown {
  if (!isRecord(value)) return value;
  const listKeys = ["crops", "availableFoods", "proteinFoods", "vitaminSources", "popularHealthyFoods", "famousDishes"];
  const bounded = { ...value };
  for (const key of listKeys) {
    const list = bounded[key];
    if (Array.isArray(list) && list.every((item) => typeof item === "string")) {
      bounded[key] = list.slice(0, 8);
    }
  }
  return bounded;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
