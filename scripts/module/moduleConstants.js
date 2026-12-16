// scripts/module/moduleConstants.js

/**
 * Global local-renderer population limits are loaded from
 * data/module-defaults.json and re-exported here for compatibility.
 */
export {
  DEFAULT_FALLBACK_ACTIVE_ELEVATION_BAND,
  DEFAULT_CLIENT_MAXIMUM_CRITTERS,
  MAXIMUM_CRITTER_COUNT,
  MINIMUM_CRITTER_COUNT
} from "./moduleDefaults.js";

/**
 * Ambient Critters
 *
 * Shared immutable module identifiers, asset references, renderer safety
 * limits, and timing limits.
 *
 * Species-specific behaviour, movement states, spritesheet layout, population
 * mappings, and intensity identifiers belong in their corresponding critter,
 * behaviour, or Scene Configuration modules.
 */

export const MODULE_ID =
  "ambient-critters";

export const MODULE_TITLE =
  "Ambient Critters";

export const RUNTIME_KEY =
  "ambientCritters";

/**
 * Maximum elapsed time accepted from one canvas ticker update.
 *
 * Large ticker deltas may occur after a browser tab resumes or the client
 * temporarily stalls. Clamping protects movement and animation systems from
 * attempting an excessive catch-up step.
 */
export const MAXIMUM_DELTA_MS =
  100;

/**
 * Available built-in ant colour variants.
 *
 * These stable asset identifiers are shared by presets, asset selection,
 * diagnostics, and the public API. Ant behaviour and movement state remain in
 * the ant-specific modules.
 */
export const ANT_VARIANTS =
  Object.freeze({
    BLACK:
      "black",

    RED:
      "red"
  });

/**
 * Module-relative built-in ant spritesheet paths.
 *
 * Asset identity remains separate from AntCritterType behaviour and
 * spritesheet configuration.
 */
export const ANT_TEXTURE_PATHS =
  Object.freeze({
    [ANT_VARIANTS.BLACK]:
      "modules/ambient-critters/assets/critters/ant-black.webp",

    [ANT_VARIANTS.RED]:
      "modules/ambient-critters/assets/critters/ant-red.webp"
  });

/**
 * Generic render-layer placement modes.
 *
 * These values describe the Foundry canvas parent/container that should own a
 * critter sprite. They are deliberately separate from z-index and level
 * visibility. Later renderer code resolves these identifiers into concrete
 * PIXI containers through the render-layer service.
 */
export const CRITTER_RENDER_LAYER_MODES =
  Object.freeze({
    UNDER_TILES:
      "under-tiles",

    ABOVE_TILES:
      "above-tiles",

    UNDER_TOKENS:
      "under-tokens",

    ABOVE_TOKENS:
      "above-tokens",

    EFFECTS:
      "effects"
  });

/**
 * Generic render-depth bands.
 *
 * Depth bands are semantic ordering hints within a render layer. They are not
 * movement elevation and they are not Levels module identifiers.
 */
export const CRITTER_RENDER_DEPTH_BANDS =
  Object.freeze({
    FLOOR_CRAWLER:
      "floor-crawler",

    LOW_OBJECT:
      "low-object",

    TOKEN_HEIGHT:
      "token-height",

    FLYING:
      "flying",

    OVERHEAD:
      "overhead",

    EFFECTS:
      "effects"
  });

/**
 * Scene render override modes.
 *
 * PRESET means the module/type/preset render policy wins. SCENE means the
 * Scene Configuration values deliberately override type and preset defaults.
 */
export const CRITTER_RENDER_OVERRIDE_MODES =
  Object.freeze({
    PRESET:
      "preset",

    SCENE:
      "scene"
  });

export const DEFAULT_CRITTER_RENDER_LAYER_MODE =
  CRITTER_RENDER_LAYER_MODES.UNDER_TOKENS;

export const DEFAULT_CRITTER_RENDER_DEPTH_BAND =
  CRITTER_RENDER_DEPTH_BANDS.FLOOR_CRAWLER;

export const DEFAULT_CRITTER_RENDER_Z_INDEX =
  0;

export const DEFAULT_CRITTER_RENDER_DEPTH_OFFSET =
  0;

/**
 * Supported level providers.
 *
 * BASE is always available. levels-v13 and foundry-v14 are detected through the
 * Foundry compatibility boundary and fall back to Base Level when unavailable.
 */
export const CRITTER_LEVEL_PROVIDERS =
  Object.freeze({
    BASE:
      "base",

    LEVELS_V13:
      "levels-v13",

    FOUNDRY_V14:
      "foundry-v14"
  });

/**
 * Requested level-provider modes.
 *
 * AUTO chooses the best available provider at runtime. The other values force a
 * provider when available and fall back to Base Level when it is not available.
 */
export const CRITTER_LEVEL_PROVIDER_MODES =
  Object.freeze({
    AUTO:
      "auto",

    BASE:
      CRITTER_LEVEL_PROVIDERS.BASE,

    LEVELS_V13:
      CRITTER_LEVEL_PROVIDERS.LEVELS_V13,

    FOUNDRY_V14:
      CRITTER_LEVEL_PROVIDERS.FOUNDRY_V14
  });

/**
 * Scene level selection modes.
 *
 * BASE pins the population to Base Level. EXPLICIT uses the persisted Scene
 * levelId. VIEWED follows the currently viewed level when the active provider
 * exposes one.
 */
export const CRITTER_LEVEL_SELECTION_MODES =
  Object.freeze({
    BASE:
      "base",

    EXPLICIT:
      "explicit",

    VIEWED:
      "viewed"
  });

export const BASE_CRITTER_LEVEL_ID =
  "base";

export const BASE_CRITTER_LEVEL_LABEL =
  "Base Level";

export const DEFAULT_CRITTER_LEVEL_PROVIDER_MODE =
  CRITTER_LEVEL_PROVIDER_MODES.AUTO;

export const DEFAULT_CRITTER_LEVEL_SELECTION_MODE =
  CRITTER_LEVEL_SELECTION_MODES.BASE;

export const DEFAULT_CRITTER_LEVEL_ID =
  BASE_CRITTER_LEVEL_ID;

export const DEFAULT_CRITTER_LEVEL_ELEVATION_BAND =
  Object.freeze({
    bottom:
      0,

    top:
      0
  });

/**
 * Generic invisible ecology node kinds.
 *
 * These are behaviour-neutral environmental roles. Species may interpret them
 * differently: food can attract ants and rats, refuse can attract flies,
 * darkness can attract cockroaches, light can attract moths, and hazards or
 * disturbances can repel any configured population.
 */
export const CRITTER_ECOLOGY_NODE_KINDS =
  Object.freeze({
    FOOD:
      "food",

    REFUSE:
      "refuse",

    LIGHT:
      "light",

    DARKNESS:
      "darkness",

    SHELTER:
      "shelter",

    WATER:
      "water",

    HAZARD:
      "hazard",

    DISTURBANCE:
      "disturbance",

    GENERIC_ATTRACTOR:
      "generic-attractor",

    GENERIC_REPULSOR:
      "generic-repulsor"
  });

/**
 * Generic ecology polarity values.
 *
 * Polarity is deliberately separate from kind. A food node is usually an
 * attractor, but a species-specific service can treat any kind as attractive,
 * repulsive, or neutral through scoring weights later.
 */
export const CRITTER_ECOLOGY_NODE_POLARITIES =
  Object.freeze({
    ATTRACT:
      "attract",

    REPEL:
      "repel",

    NEUTRAL:
      "neutral"
  });

export const DEFAULT_CRITTER_ECOLOGY_NODE_RADIUS_PX =
  240;

export const DEFAULT_CRITTER_ECOLOGY_NODE_STRENGTH =
  1;

/**
 * Generic motivation profile identifiers.
 *
 * Motivation profiles are behaviour-choice presets, not behaviours by
 * themselves. A critter type or preset may opt into one of these profiles, but
 * species code still decides what hunger, fear, or fatigue actually means.
 */
export const CRITTER_MOTIVATION_PROFILE_IDS =
  Object.freeze({
    DISABLED:
      "disabled",

    PASSIVE_FORAGER:
      "passive-forager",

    TIMID_PREY:
      "timid-prey",

    PREDATOR:
      "predator"
  });

export const DEFAULT_CRITTER_MOTIVATION_PROFILE_ID =
  CRITTER_MOTIVATION_PROFILE_IDS.DISABLED;

/**
 * Reusable motivation profile defaults.
 *
 * These numbers are intentionally conservative. They provide a validated
 * contract for future species without causing existing ants or cockroaches to
 * change behaviour. A preset may still override any individual numeric field.
 */
export const CRITTER_MOTIVATION_PROFILES =
  Object.freeze({
    [CRITTER_MOTIVATION_PROFILE_IDS.DISABLED]:
      Object.freeze({
        enabled:
          false,

        initialHunger:
          0,

        initialFear:
          0,

        initialFatigue:
          0,

        maximumHunger:
          1,

        maximumFear:
          1,

        maximumFatigue:
          1,

        hungerIncreasePerSecond:
          0,

        fearDecayPerSecond:
          0.25,

        fatigueRecoveryPerSecond:
          0.1
      }),

    [CRITTER_MOTIVATION_PROFILE_IDS.PASSIVE_FORAGER]:
      Object.freeze({
        enabled:
          true,

        initialHunger:
          0.2,

        initialFear:
          0,

        initialFatigue:
          0,

        maximumHunger:
          1,

        maximumFear:
          1,

        maximumFatigue:
          1,

        hungerIncreasePerSecond:
          1 / 900,

        fearDecayPerSecond:
          0.25,

        fatigueRecoveryPerSecond:
          0.1
      }),

    [CRITTER_MOTIVATION_PROFILE_IDS.TIMID_PREY]:
      Object.freeze({
        enabled:
          true,

        initialHunger:
          0.15,

        initialFear:
          0,

        initialFatigue:
          0,

        maximumHunger:
          1,

        maximumFear:
          1,

        maximumFatigue:
          1,

        hungerIncreasePerSecond:
          1 / 1200,

        fearDecayPerSecond:
          0.18,

        fatigueRecoveryPerSecond:
          0.12
      }),

    [CRITTER_MOTIVATION_PROFILE_IDS.PREDATOR]:
      Object.freeze({
        enabled:
          true,

        initialHunger:
          0.1,

        initialFear:
          0,

        initialFatigue:
          0,

        maximumHunger:
          1,

        maximumFear:
          1,

        maximumFatigue:
          1,

        hungerIncreasePerSecond:
          1 / 1500,

        fearDecayPerSecond:
          0.1,

        fatigueRecoveryPerSecond:
          0.08
      })
  });

/**
 * Default motivation decision thresholds.
 *
 * These thresholds are normalised ratios from 0 to 1, not absolute hunger,
 * fear, or fatigue values. If a future species raises maximumHunger,
 * maximumFear, or maximumFatigue above 1, the decision helpers still compare
 * the current value as a fraction of that maximum. The helpers are read-only;
 * they do not select behaviour unless species code deliberately uses them.
 */
export const DEFAULT_CRITTER_MOTIVATION_DECISION_THRESHOLDS =
  Object.freeze({
    hungry:
      0.35,

    veryHungry:
      0.75,

    satiatedHunger:
      0.1,

    afraid:
      0.35,

    panicked:
      0.75,

    fatigued:
      0.5,

    exhausted:
      0.85,

    forageHunger:
      0.35,

    huntHunger:
      0.5,

    fleeFear:
      0.35,

    restFatigue:
      0.55
  });

/**
 * Default generic motivation scaffold.
 *
 * Motivation is behaviour-neutral unless a type or preset opts in by setting a
 * non-disabled profile, enabled true, or non-zero rates. Existing ants and
 * cockroaches therefore keep their current behaviour while future predators,
 * prey, and foragers can use hunger, fear, and fatigue as behaviour-choice
 * inputs.
 */
export const DEFAULT_CRITTER_MOTIVATION_CONFIGURATION =
  Object.freeze({
    profileId:
      DEFAULT_CRITTER_MOTIVATION_PROFILE_ID,

    ...CRITTER_MOTIVATION_PROFILES[
      DEFAULT_CRITTER_MOTIVATION_PROFILE_ID
    ],

    decisionThresholds:
      DEFAULT_CRITTER_MOTIVATION_DECISION_THRESHOLDS
  });

/**
 * Default one-shot motivation stimulus values.
 *
 * These are deliberately small generic API/debug defaults. They do not create
 * behaviours by themselves; they only provide safe bounded amounts for future
 * predator, prey, shelter, and feeding systems to apply to a critter's
 * motivation state. Species code still decides how motivation changes
 * behaviour.
 */
export const DEFAULT_CRITTER_MOTIVATION_FEAR_STIMULUS =
  0.25;

export const DEFAULT_CRITTER_MOTIVATION_FATIGUE_STIMULUS =
  0.1;

export const DEFAULT_CRITTER_MOTIVATION_SATIATED_DURATION_MS =
  60000;

/**
 * Default generic critter perception values.
 *
 * Perception queries are read-only helpers for future predator/prey, flocking,
 * threat, and social behaviour. They do not change existing ant or cockroach
 * movement by themselves. Species code must explicitly ask for perception
 * data before it affects behaviour.
 */
export const DEFAULT_CRITTER_PERCEPTION_RADIUS_PX =
  360;

export const DEFAULT_CRITTER_PERCEPTION_LIMIT =
  12;

export const DEFAULT_CRITTER_PERCEPTION_DEBUG_SAMPLE_LIMIT =
  64;

/**
 * Default food-source depletion values.
 *
 * Food health is separate from ecology attraction strength. Natural food
 * sources start with a finite food pool; ants close to the feeding radius
 * reduce that pool over time, and the effective attraction strength is scaled
 * down with the remaining food fraction.
 */
export const DEFAULT_CRITTER_FOOD_SOURCE_MAX_HEALTH =
  100;

export const DEFAULT_CRITTER_FOOD_SOURCE_DEPLETION_RADIUS_PX =
  48;

export const DEFAULT_CRITTER_FOOD_SOURCE_DEPLETION_PER_ANT_PER_SECOND =
  1;

/**
 * Natural temporary ant food-source generation defaults.
 *
 * These values are intentionally conservative and API-controlled for Stage 5.4a.
 * They create local runtime ecology nodes only; no Scene documents, Regions,
 * Drawings, Tiles, Walls, or sockets are mutated.
 */
export const CRITTER_NATURAL_FOOD_SOURCE_SPAWN_AREAS =
  Object.freeze({
    SCENE:
      "scene",

    VIEWPORT:
      "viewport"
  });

/**
 * User-facing natural food-source modes.
 *
 * SUBTLE is the default Scene-level behaviour. OFF remains available for GMs
 * who want no automatic ecology. ACTIVE allows more simultaneous food sources.
 * These coarse modes let the Scene Configuration UI expose the behaviour without
 * overwhelming GMs with timing, radius, strength, and lifetime numbers.
 */
export const CRITTER_NATURAL_FOOD_SOURCE_MODES =
  Object.freeze({
    OFF:
      "off",

    SUBTLE:
      "subtle",

    ACTIVE:
      "active"
  });

export const DEFAULT_CRITTER_NATURAL_FOOD_SOURCE_MODE =
  CRITTER_NATURAL_FOOD_SOURCE_MODES.SUBTLE;

/**
 * Runtime profiles for persisted natural food-source modes.
 *
 * Subtle and Active intentionally share timing, lifetime, radius, strength,
 * health, depletion values, and Scene-wide spawn placement. The Scene
 * Configuration choice only changes how many natural food sources may exist at
 * the same time. Detailed API calls can still override the full generator
 * configuration for testing.
 */
export const CRITTER_NATURAL_FOOD_SOURCE_MODE_PROFILES =
  Object.freeze({
    [CRITTER_NATURAL_FOOD_SOURCE_MODES.SUBTLE]:
      Object.freeze({
        enabled:
          true,

        maximumActiveNodes:
          1,

        spawnArea:
          CRITTER_NATURAL_FOOD_SOURCE_SPAWN_AREAS.SCENE,

        spawnIntervalRangeMs:
          Object.freeze([
            30000,
            90000
          ]),

        lifetimeRangeMs:
          Object.freeze([
            45000,
            120000
          ]),

        radiusRangePx:
          Object.freeze([
            420,
            1050
          ]),

        strengthRange:
          Object.freeze([
            1,
            3
          ]),

        foodHealthRange:
          Object.freeze([
            80,
            140
          ]),

        depletionRadiusPx:
          DEFAULT_CRITTER_FOOD_SOURCE_DEPLETION_RADIUS_PX,

        depletionPerAntPerSecond:
          DEFAULT_CRITTER_FOOD_SOURCE_DEPLETION_PER_ANT_PER_SECOND
      }),

    [CRITTER_NATURAL_FOOD_SOURCE_MODES.ACTIVE]:
      Object.freeze({
        enabled:
          true,

        maximumActiveNodes:
          2,

        spawnArea:
          CRITTER_NATURAL_FOOD_SOURCE_SPAWN_AREAS.SCENE,

        spawnIntervalRangeMs:
          Object.freeze([
            30000,
            90000
          ]),

        lifetimeRangeMs:
          Object.freeze([
            45000,
            120000
          ]),

        radiusRangePx:
          Object.freeze([
            420,
            1050
          ]),

        strengthRange:
          Object.freeze([
            1,
            3
          ]),

        foodHealthRange:
          Object.freeze([
            80,
            140
          ]),

        depletionRadiusPx:
          DEFAULT_CRITTER_FOOD_SOURCE_DEPLETION_RADIUS_PX,

        depletionPerAntPerSecond:
          DEFAULT_CRITTER_FOOD_SOURCE_DEPLETION_PER_ANT_PER_SECOND
      })
  });

export const DEFAULT_CRITTER_NATURAL_FOOD_SOURCE_CONFIGURATION =
  Object.freeze({
    enabled:
      false,

    mode:
      DEFAULT_CRITTER_NATURAL_FOOD_SOURCE_MODE,

    maximumActiveNodes:
      1,

    spawnArea:
      CRITTER_NATURAL_FOOD_SOURCE_SPAWN_AREAS.SCENE,

    spawnIntervalRangeMs:
      Object.freeze([
        30000,
        90000
      ]),

    lifetimeRangeMs:
      Object.freeze([
        45000,
        120000
      ]),

    radiusRangePx:
      Object.freeze([
        420,
        1050
      ]),

    strengthRange:
      Object.freeze([
        1,
        3
      ]),

    foodHealthRange:
      Object.freeze([
        80,
        140
      ]),

    depletionRadiusPx:
      DEFAULT_CRITTER_FOOD_SOURCE_DEPLETION_RADIUS_PX,

    depletionPerAntPerSecond:
      DEFAULT_CRITTER_FOOD_SOURCE_DEPLETION_PER_ANT_PER_SECOND,

    densitySourceCount:
      0,

    label:
      "Food source",

    sourceId:
      "natural-ant-food-source",

    configurationSource:
      "api",

    configurationSignature:
      null,

    populationIds:
      Object.freeze([]),

    typeIds:
      Object.freeze([
        "ant"
      ])
  });
