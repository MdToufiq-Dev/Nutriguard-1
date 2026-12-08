/**
 * FILE: server/regionalDishes.ts
 * PIPELINE STEPS: 1b (regional recipe proposal), then engine/recipe.ts validates facts.
 * PURPOSE: Requests ingredient-only regional recipes for uncovered locations.
 * INPUTS: Location chain, slot, regional guide food names, and provider configuration. OUTPUTS: Untrusted RecipeProposal[].
 * USES LLM: YES — names, ingredient names/grams, steps, and preparation times only.
 * DEPENDS ON: engine/recipe.ts, engine/location.ts, regions.ts.
 */

import { z } from "zod";
import type { RegionalGuide, Slot } from "./types.js";
import type { RecipeProposal } from "./engine/recipe.js";
import type { ResolvedLocationChain } from "./engine/location.js";

const proposalSchema = z.object({
  name: z.string().trim().min(1).max(120),
  scope: z.enum(["local", "national"]),
  ingredients: z.array(z.object({ name: z.string().trim().min(1).max(80), grams: z.number().finite().positive().max(600) })).min(1).max(20),
  steps: z.array(z.string().trim().min(1).max(300)).min(1).max(12),
  prepMinutes: z.number().int().min(0).max(240),
  cookMinutes: z.number().int().min(0).max(360),
});

/**
 * Ask for regional recipe proposals without exposing health data.
 * RULE: send only location, slot, and guide food names; validate the response and retry once.
 * WHY: the LLM may suggest names and preparation, but the pure recipe engine must prove nutrition and safety.
 * EXAMPLE: an unavailable Mumbai breakfast slot returns ingredient-only proposals for that slot.
 * INVARIANT: returned proposals contain no nutrients, tags, allergens, IDs, or URLs.
 */
export async function proposeRegionalRecipes(
  location: ResolvedLocationChain,
  slot: Slot,
  guide: Pick<RegionalGuide, "crops" | "availableFoods" | "proteinFoods" | "famousDishes">,
  options: { baseUrl?: string; apiKey?: string; model?: string; fetcher?: typeof fetch } = {},
): Promise<RecipeProposal[]> {
  if (!options.baseUrl || !options.apiKey || !options.model) return [];
  const endpoint = options.baseUrl.endsWith("/chat/completions") ? options.baseUrl : `${options.baseUrl.replace(/\/$/, "")}/chat/completions`;
  const fetcher = options.fetcher ?? fetch;
  const prompt = `Location: ${location.chain.join(", ")}. Slot: ${slot}. Regional examples: ${[...guide.crops, ...guide.availableFoods, ...guide.proteinFoods, ...guide.famousDishes].join(", ")}. Return JSON array of 8 recipes. Each item must contain only name, scope, ingredients [{name, grams}], steps, prepMinutes, cookMinutes. Do not return nutrition, tags, allergens, diet type, IDs, or URLs.`;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetcher(endpoint, {
        method: "POST",
        headers: { Authorization: `Bearer ${options.apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model: options.model, temperature: 0.2, messages: [{ role: "system", content: "Return only valid JSON." }, { role: "user", content: prompt }] }),
        signal: AbortSignal.timeout(30000),
      });
      if (!response.ok) continue;
      const body = await response.json() as { choices?: Array<{ message?: { content?: string } }> };
      const content = body.choices?.[0]?.message?.content ?? "[]";
      const start = content.indexOf("[");
      const end = content.lastIndexOf("]");
      const parsed = proposalSchema.array().safeParse(JSON.parse(start >= 0 && end > start ? content.slice(start, end + 1) : content));
      if (parsed.success) return parsed.data;
    } catch {
      // Provider failures use the catalog fallback; no unsafe proposal is returned.
    }
  }
  return [];
}
