/**
 * FILE: server/engine/zones.test.ts
 * PIPELINE STEPS: 4 (region ladder).
 * PURPOSE: Verifies free-text locations resolve to the intended catalog zone and coast status.
 * INPUTS: Location strings. OUTPUTS: Deterministic resolver assertions.
 * USES LLM: NO
 * DEPENDS ON: zones.ts
 */

import test from "node:test";
import assert from "node:assert/strict";
import { resolveLocation } from "./zones.ts";

test("resolver scans every location component", () => {
  assert.deepEqual(resolveLocation("Maharashtra, mumbai, mumbai India"), {
    zoneKey: "west",
    label: "maharashtra",
    country: "maharashtra",
    region: "mumbai",
    city: "mumbai india",
    zone: "west",
    coastal: true,
    matchedState: "maharashtra",
  });
  assert.equal(resolveLocation("India, Karnataka, Bagalkote").zone, "south");
  assert.equal(resolveLocation("Delhi").zone, "north");
  assert.equal(resolveLocation("all").zone, "unmapped");
  assert.equal(resolveLocation("Paris, France").zone, "unmapped");
});

test("coastal status is explicit", () => {
  assert.equal(resolveLocation("India, Maharashtra, Pune").coastal, false);
  assert.equal(resolveLocation("India, Maharashtra, Mumbai").coastal, true);
});
