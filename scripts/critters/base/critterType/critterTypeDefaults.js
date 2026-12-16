// scripts/critters/base/critterType/critterTypeDefaults.js

import {
  DEFAULT_CRITTER_MOTIVATION_CONFIGURATION,
  DEFAULT_CRITTER_RENDER_DEPTH_OFFSET,
  DEFAULT_CRITTER_RENDER_Z_INDEX
} from "../../../module/moduleConstants.js";

import {
  deepFreeze,
  normaliseOptionalString,
  normaliseRequiredIdentifier
} from "./critterTypeValueUtils.js";
/**
 * Supported critter death-frame selection modes.
 *
 * CURRENT:
 * Retain the animation frame visibly displayed when the critter is squashed.
 *
 * FIXED:
 * Use one explicitly configured spritesheet frame.
 */
export const DEATH_FRAME_MODES =
  Object.freeze({
    CURRENT: "current",
    FIXED: "fixed",
    FRAME_SET: "frame-set"
  });

/**
 * Default squish-durability rules inherited by every critter type.
 *
 * A positive threshold defines the progress required for a fatal squish.
 * Damage may be zero. Zero-damage critters still receive confirmed squish
 * interactions but never gain progress and are therefore squish-immune.
 */
export const DEFAULT_SQUASHING_CONFIGURATION =
  Object.freeze({
    threshold: 1,
    damagePerInteraction: 1
  });

/**
 * Default Dynamic Webs capture eligibility.
 *
 * Capture is opt-in by critter type. The integration remains inactive when
 * Dynamic Webs is unavailable.
 */
export const DEFAULT_WEB_CAPTURE_ELIGIBLE =
  false;

/**
 * Default scale-speed rules inherited by every critter type.
 *
 * Scale affects visual size and movement distance. The exponent deliberately
 * defaults to square-root scaling so larger critters move faster without making
 * large visual scales produce absurd linear-speed jumps.
 */
export const DEFAULT_MOVEMENT_SCALE_SPEED_CONFIGURATION =
  Object.freeze({
    exponent: 0.5,
    minimumMultiplier: 0.35,
    maximumMultiplier: 2.5
  });

/**
 * Default generic movement contract inherited by every critter type.
 *
 * Movement callers consume flattened species tuning for compatibility, while
 * the nested movement namespace owns shared scale-speed and local-navigation
 * policy. Local navigation resolves ordinary walls, Scene bounds, and Region
 * restrictions without embedding recovery algorithms in species behaviour.
 */
export const DEFAULT_LOCAL_NAVIGATION_CONFIGURATION =
  deepFreeze({
    enabled: true,
    retentionMs: 550,
    collisionRetentionMs: 900,
    minimumCollisionLookaheadPx: 32,
    maximumLookaheadPx: 240
  });

export const DEFAULT_MOVEMENT_CONFIGURATION =
  deepFreeze({
    scaleSpeed:
      DEFAULT_MOVEMENT_SCALE_SPEED_CONFIGURATION,
    localNavigation:
      DEFAULT_LOCAL_NAVIGATION_CONFIGURATION
  });

/**
 * Default generic pre-simulation warm-up contract inherited by every critter
 * type.
 *
 * Warm-up is disabled by default at the base layer. Individual critter types or
 * presets can opt in by setting the flattened fields:
 *
 * - warmupEnabled
 * - warmupDurationSeconds
 * - warmupStepMs
 * - warmupMaximumSteps
 * - warmupMaximumUpdates
 *
 * The nested warmup object is also normalised for future namespacing, but the
 * flattened fields remain the compatibility contract consumed by warmup.js.
 */
export const DEFAULT_WARMUP_CONFIGURATION =
  Object.freeze({
    enabled: false,
    durationSeconds: 0,
    stepMs: 250,
    maximumSteps: 120,
    maximumUpdates: 0
  });

/**
 * Default generic motivation configuration inherited by every critter type.
 *
 * The default is disabled and behaviour-neutral. Future species can opt in by
 * overriding the motivation block on the type or preset.
 */
export const DEFAULT_MOTIVATION_CONFIGURATION =
  DEFAULT_CRITTER_MOTIVATION_CONFIGURATION;

/**
 * Default type and preset rendering policy contract.
 *
 * Missing rendering blocks remain valid. When supplied, layerMode, depthBand,
 * zIndex, and depthOffset describe renderer policy only. They are separate from
 * level/elevation and from movement.
 */
export const DEFAULT_RENDERING_CONFIGURATION =
  Object.freeze({
    layerMode:
      null,

    depthBand:
      null,

    zIndex:
      DEFAULT_CRITTER_RENDER_Z_INDEX,

    depthOffset:
      DEFAULT_CRITTER_RENDER_DEPTH_OFFSET
  });

/**
 * Generic animation frame-set defaults.
 *
 * Critter data resolves to named frame sets such as "walk", "flying",
 * "landing", "idle", or "death" before renderer code sees it.
 */
export const DEFAULT_ANIMATION_FRAME_SET_ID = "walk";

export const DEFAULT_ANIMATION_CONFIGURATION =
  Object.freeze({
    defaultFrameSetId: DEFAULT_ANIMATION_FRAME_SET_ID,
    frameSets: Object.freeze({})
  });

/**
 * Supported semantic population intensities in ascending order.
 *
 * Scene Configuration uses these stable identifiers rather than storing raw
 * critter counts. Every concrete CritterType maps all six identifiers to a
 * population appropriate for that type and, when supported, the active Scene
 * size.
 */
export const CRITTER_POPULATION_INTENSITY_ORDER =
  Object.freeze([
    "sparse",
    "light",
    "moderate",
    "heavy",
    "swarming",
    "infested"
  ]);

/**
 * Stable runtime identity fields expected on every rendered critter state.
 *
 * Renderer-owned slot construction should ensure these fields exist before a
 * critter enters the animation ticker. CritterType implementations may create
 * or preserve them, but they should not reinterpret their meaning.
 *
 * typeId:
 * Registered CritterType identifier, such as "ant".
 *
 * populationId:
 * Logical Scene population-entry identifier. For current single-population
 * presets this may equal the preset ID. Multi-population Scenes must use the
 * configured entry ID so two entries can share one preset without sharing
 * lifecycle, squashing, trail, or ecology state.
 *
 * id:
 * Stable per-slot critter identifier, usually Scene and preset scoped.
 *
 * index:
 * Non-negative stable slot index within the rendered population.
 */
export const CRITTER_RUNTIME_IDENTITY_FIELDS =
  Object.freeze([
    "typeId",
    "populationId",
    "id",
    "index"
  ]);


/**
 * Create a plain stable population-entry identity snapshot.
 *
 * This is a small base-layer helper for Stage 4.5. It validates only generic
 * identity. Scene configuration still owns persistence, registered presets own
 * appearance/behaviour defaults, and renderer construction owns live
 * CritterPopulation instances.
 *
 * @param {object} options - Population identity values.
 * @param {string} options.id - Scene population entry id.
 * @param {string} options.presetId - Registered preset id.
 * @param {string|null} [options.typeId=null] - Optional critter type id.
 * @returns {Readonly<object>} Plain population identity.
 */
export function createCritterPopulationIdentity({
  id,
  presetId,
  typeId = null
}) {
  const populationId =
    normaliseRequiredIdentifier(
      id,
      "population.id"
    );

  return deepFreeze({
    id:
      populationId,

    populationId,

    presetId:
      normaliseRequiredIdentifier(
        presetId,
        "population.presetId"
      ),

    typeId:
      normaliseOptionalString(
        typeId
      )
  });
}

/**
 * Empty shared-population state shape returned by the optional generic
 * createSharedPopulationState() hook when a critter type has no population-wide
 * movement, trail, resource, clustering, or ecology state to share.
 *
 * The object is intentionally generic. Ants may later expose trails here, fish
 * may expose schooling state, and cockroaches may expose shared avoidance or
 * skitter state. Core renderer and animation code should treat these fields as
 * plain data and let the active CritterType interpret them.
 */
export const DEFAULT_SHARED_POPULATION_STATE =
  deepFreeze({
    trails: [],
    movement: {},
    metadata: {}
  });
