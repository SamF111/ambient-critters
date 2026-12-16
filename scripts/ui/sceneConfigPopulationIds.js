// scripts/ui/sceneConfigPopulationIds.js

/**
 * Purpose
 *
 * This UI-facing module preserves the Scene Config population-ID import path
 * while delegating the shared ID rules to config code. It does not implement
 * a separate ID policy.
 */

export {
  createPopulationIdBase,
  createPopulationIdFromPreset,
  createUniquePopulationId,
  normalisePopulationIdValue
} from "../config/scenePopulationIds.js";
