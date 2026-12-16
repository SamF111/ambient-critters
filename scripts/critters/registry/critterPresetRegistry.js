// scripts/critters/registry/critterPresetRegistry.js

import {
  MODULE_TITLE
} from "../../module/moduleConstants.js";

import antPresetData from "../../../data/critters/ants/presets.json" with {
  type:
    "json"
};

import cockroachPresetData from "../../../data/critters/cockroaches/presets.json" with {
  type:
    "json"
};

import butterflyPresetData from "../../../data/critters/butterflies/presets.json" with {
  type:
    "json"
};

import mothPresetData from "../../../data/critters/moths/presets.json" with {
  type:
    "json"
};

import flyPresetData from "../../../data/critters/flies/presets.json" with {
  type:
    "json"
};

import fireflyPresetData from "../../../data/critters/fireflies/presets.json" with {
  type:
    "json"
};

import fishPresetData from "../../../data/critters/fish/presets.json" with {
  type:
    "json"
};

import birdPresetData from "../../../data/critters/birds/presets.json" with {
  type:
    "json"
};

import spiderPresetData from "../../../data/critters/spiders/presets.json" with {
  type:
    "json"
};

import batPresetData from "../../../data/critters/bats/presets.json" with {
  type:
    "json"
};

import {
  cloneJsonData
} from "../../data/jsonData.js";

import {
  validateCritterPresetDefinitions
} from "../../data/critterDataContracts.js";

import {
  ANT_CRITTER_TYPE
} from "../species/ants/AntCritterType.js";

import {
  COCKROACH_CRITTER_TYPE
} from "../species/cockroaches/CockroachCritterType.js";

import {
  BUTTERFLY_CRITTER_TYPE
} from "../species/butterflies/ButterflyCritterType.js";

import {
  MOTH_CRITTER_TYPE
} from "../species/moths/MothCritterType.js";

import {
  FLY_CRITTER_TYPE
} from "../species/flies/FlyCritterType.js";

import {
  FIREFLY_CRITTER_TYPE
} from "../species/fireflies/FireflyCritterType.js";

import {
  FISH_CRITTER_TYPE
} from "../species/fish/FishCritterType.js";

import {
  BIRD_CRITTER_TYPE
} from "../species/birds/BirdCritterType.js";

import {
  SPIDER_CRITTER_TYPE
} from "../species/spiders/SpiderCritterType.js";

import {
  BAT_CRITTER_TYPE
} from "../species/bats/BatCritterType.js";

import {
  COCKROACH_CONFIG
} from "../species/cockroaches/cockroachDefinition.js";

import {
  getCritterType
} from "./critterTypeRegistry.js";

/**
 * Internal registry of all code-owned critter presets.
 *
 * Keys are stable preset identifiers such as:
 *
 * - ant-black
 * - ant-red
 * - cockroach-brown
 * - mouse-grey
 *
 * Values are immutable preset objects created through a registered
 * CritterType instance.
 *
 * This Map is intentionally private. Callers receive individual presets or
 * defensive immutable array snapshots.
 */
const CRITTER_PRESETS_BY_ID =
  new Map();

/**
 * Internal ant-preset lookup by visual variant.
 *
 * Scene configuration does not store these variant identifiers. It stores the
 * stable preset ID instead. This lookup exists only for ant-specific
 * validation and future species-internal behaviour.
 */
const ANT_PRESETS_BY_VARIANT =
  new Map();

/**
 * Internal cockroach-preset lookup by visual variant.
 *
 * Scene configuration stores stable preset IDs, not this visual variant value.
 * This lookup exists only for cockroach-specific validation and future
 * species-internal behaviour.
 */
const COCKROACH_PRESETS_BY_VARIANT =
  new Map();

/**
 * Internal butterfly-preset lookup by visual variant.
 */
const BUTTERFLY_PRESETS_BY_VARIANT =
  new Map();

/**
 * Internal moth-preset lookup by visual variant.
 */
const MOTH_PRESETS_BY_VARIANT =
  new Map();

/**
 * Internal fly-preset lookup by visual variant.
 */
const FLY_PRESETS_BY_VARIANT =
  new Map();

/**
 * Internal firefly-preset lookup by visual variant.
 */
const FIREFLY_PRESETS_BY_VARIANT =
  new Map();

/**
 * Internal fish-preset lookup by visual subtype variant.
 */
const FISH_PRESETS_BY_VARIANT =
  new Map();

/**
 * Internal bird-preset lookup by visual subset/species variant.
 */
const BIRD_PRESETS_BY_VARIANT =
  new Map();

/**
 * Internal spider-preset lookup by colour variant.
 */
const SPIDER_PRESETS_BY_VARIANT =
  new Map();

/**
 * Internal bat-preset lookup by visual variant.
 */
const BAT_PRESETS_BY_VARIANT =
  new Map();

/**
 * Register one immutable critter preset.
 *
 * A preset must:
 *
 * - Be an object.
 * - Have been frozen by CritterType.createPreset().
 * - Have a non-empty stable preset ID.
 * - Reference a registered critter type through typeId.
 * - Have, or be assigned, a stable populationId.
 * - Pass validation performed by that critter type.
 * - Not reuse an existing preset ID.
 *
 * Future critter types can register their presets through this function
 * without changing renderer, animation, squashing, lifecycle, or Scene
 * Configuration code.
 *
 * populationId identifies the logical population bucket represented by this
 * preset. It defaults to the preset ID so current single-preset Scene
 * configuration remains unchanged, while future composite populations can
 * deliberately share one populationId across multiple visual presets.
 *
 * @param {object} preset - Immutable critter preset.
 * @returns {Readonly<object>} Registered immutable preset.
 */
export function registerCritterPreset(
  preset
) {
  validatePresetObject(
    preset
  );

  if (
    !Object.isFrozen(
      preset
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | Critter preset "${String(preset.id)}" must be created through CritterType.createPreset().`
    );
  }

  const presetId =
    normaliseRequiredIdentifier(
      preset.id,
      "preset.id"
    );

  const typeId =
    normaliseRequiredIdentifier(
      preset.typeId,
      `${presetId}.typeId`
    );

  const registeredPreset =
    normalisePresetForRegistration({
      preset,
      presetId,
      typeId
    });

  const critterType =
    getCritterType(
      typeId
    );

  critterType.validatePreset(
    registeredPreset
  );

  if (
    CRITTER_PRESETS_BY_ID.has(
      presetId
    )
  ) {
    const existingPreset =
      CRITTER_PRESETS_BY_ID.get(
        presetId
      );

    throw new Error(
      [
        `${MODULE_TITLE} | Critter preset ID "${presetId}" is already registered.`,
        `Existing type: ${String(existingPreset.typeId)}.`,
        `Rejected type: ${typeId}.`
      ].join(" ")
    );
  }

  CRITTER_PRESETS_BY_ID.set(
    presetId,
    registeredPreset
  );

  return registeredPreset;
}

/**
 * Return one registered critter preset by stable preset ID.
 *
 * Unknown IDs throw because they generally indicate invalid Scene state,
 * missing preset registration, or a programming error.
 *
 * Use hasCritterPreset() when absence is expected.
 *
 * @param {string} presetId - Stable preset identifier.
 * @returns {Readonly<object>} Registered immutable preset.
 */
export function getCritterPreset(
  presetId
) {
  const normalisedPresetId =
    normaliseRequiredIdentifier(
      presetId,
      "presetId"
    );

  const preset =
    CRITTER_PRESETS_BY_ID.get(
      normalisedPresetId
    );

  if (preset) {
    return preset;
  }

  const registeredPresetIds =
    getRegisteredCritterPresetIds();

  const registeredSummary =
    registeredPresetIds.length >
      0
      ? registeredPresetIds.join(
          ", "
        )
      : "none";

  throw new Error(
    `${MODULE_TITLE} | Unknown critter preset "${normalisedPresetId}". Registered presets: ${registeredSummary}.`
  );
}

/**
 * Determine whether one stable preset ID is registered.
 *
 * Invalid or empty values return false rather than throwing.
 *
 * @param {unknown} presetId - Candidate preset identifier.
 * @returns {boolean} True when the preset is registered.
 */
export function hasCritterPreset(
  presetId
) {
  const normalisedPresetId =
    tryNormaliseIdentifier(
      presetId
    );

  if (!normalisedPresetId) {
    return false;
  }

  return CRITTER_PRESETS_BY_ID.has(
    normalisedPresetId
  );
}

/**
 * Return every registered critter preset.
 *
 * Registration order is preserved. A new frozen array is returned on every
 * call so callers cannot modify the internal registry.
 *
 * @returns {readonly Readonly<object>[]} Registered immutable presets.
 */
export function getRegisteredCritterPresets() {
  return Object.freeze(
    Array.from(
      CRITTER_PRESETS_BY_ID.values()
    )
  );
}

/**
 * Return every registered stable preset identifier.
 *
 * A new frozen array is returned on every call.
 *
 * @returns {readonly string[]} Registered preset IDs.
 */
export function getRegisteredCritterPresetIds() {
  return Object.freeze(
    Array.from(
      CRITTER_PRESETS_BY_ID.keys()
    )
  );
}

/**
 * Return the number of registered critter presets.
 *
 * @returns {number} Registered preset count.
 */
export function getRegisteredCritterPresetCount() {
  return CRITTER_PRESETS_BY_ID.size;
}

/**
 * Resolve the registered CritterType associated with a preset.
 *
 * Presets retain only the stable serialisable typeId. The class instance is
 * resolved through the central critter-type registry when behaviour is
 * required.
 *
 * The argument may be:
 *
 * - A stable registered preset ID.
 * - A complete preset object.
 *
 * @param {string|object} presetOrId - Preset ID or preset object.
 * @returns {import("../base/CritterType.js").CritterType} Registered critter type.
 */
export function getCritterTypeForPreset(
  presetOrId
) {
  const preset =
    typeof presetOrId ===
      "string"
      ? getCritterPreset(
          presetOrId
        )
      : presetOrId;

  validatePresetObject(
    preset
  );

  const typeId =
    normaliseRequiredIdentifier(
      preset.typeId,
      `${String(preset.id)}.typeId`
    );

  const critterType =
    getCritterType(
      typeId
    );

  critterType.validatePreset(
    preset
  );

  return critterType;
}

/**
 * Create, validate, and register one ant preset.
 *
 * Black and red ants share the same AntCritterType. Only their preset ID,
 * label, colour variant, and texture path differ.
 *
 * Nested appearance, animation, population, movement, pause, trail,
 * durability, and lifecycle configuration is independently cloned and frozen
 * by AntCritterType.createPreset().
 *
 * @param {object} options - Ant preset values.
 * @param {string} options.id - Stable preset identifier.
 * @param {string} options.label - Human-readable preset label.
 * @param {string} options.variant - Stable ant colour variant.
 * @param {string} options.texture - Module-relative spritesheet path.
 * @param {string|null} [options.populationId=null]
 *   Optional logical population identifier. Defaults to the preset ID.
 * @param {object|null} [options.trailDisturbance=null]
 *   Optional preset-level confirmed-squash trail disturbance tuning.
 * @returns {Readonly<object>} Registered immutable ant preset.
 */
/**
 * Create, validate, and register one cockroach preset.
 *
 * The first cockroach implementation deliberately uses only the first four
 * top-row source frames and rotates the sprite in Foundry for movement
 * direction. No trail configuration is attached. Source-wall entry and
 * respawn behaviour is owned by CockroachCritterType, not by this preset
 * registry.
 *
 * @param {object} options - Cockroach preset values.
 * @param {string} options.id - Stable preset identifier.
 * @param {string} options.label - Human-readable preset label.
 * @param {string} options.variant - Stable cockroach visual variant.
 * @param {string} [options.texture=COCKROACH_CONFIG.texture]
 *   Module-relative spritesheet path.
 * @param {string|null} [options.populationId=null]
 *   Optional logical population identifier. Defaults to the preset ID.
 * @returns {Readonly<object>} Registered immutable cockroach preset.
 */
function createAndRegisterCockroachPreset({
  id,
  label,
  variant,
  texture = COCKROACH_CONFIG.texture,
  populationId = null,
  rendering = null
}) {
  const validPresetId =
    normaliseRequiredIdentifier(
      id,
      "id"
    );

  const validVariant =
    normaliseRequiredIdentifier(
      variant,
      "variant"
    );

  if (
    COCKROACH_PRESETS_BY_VARIANT.has(
      validVariant
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | Cockroach variant "${validVariant}" already has a registered preset.`
    );
  }

  const preset =
    COCKROACH_CRITTER_TYPE.createPreset({
      id:
        validPresetId,

      label:
        normaliseRequiredIdentifier(
          label,
          "label"
        ),

      populationId:
        normalisePresetPopulationId({
          value:
            populationId,

          fallback:
            validPresetId,

          contextLabel:
            `${validPresetId}.populationId`
        }),

      variant:
        validVariant,

      texture:
        normaliseRequiredIdentifier(
          texture,
          "texture"
        ),

      columns:
        COCKROACH_CONFIG.columns,

      rows:
        COCKROACH_CONFIG.rows,

      frameCount:
        COCKROACH_CONFIG.frameCount,

      walkingFrames:
        COCKROACH_CONFIG.walkingFrames,

      baseSpeedPxPerSecond:
        COCKROACH_CONFIG.baseSpeedPxPerSecond,

      scaleRange:
        COCKROACH_CONFIG.scaleRange,

      turnRateRadiansPerSecond:
        COCKROACH_CONFIG.turnRateRadiansPerSecond,

      squishable:
        COCKROACH_CONFIG.squishable,

      ...(
        rendering === null ||
        rendering === undefined
          ? {}
          : {
              rendering
            }
      )
    });

  const registeredPreset =
    registerCritterPreset(
      preset
    );

  COCKROACH_PRESETS_BY_VARIANT.set(
    validVariant,
    registeredPreset
  );

  return registeredPreset;
}

/**
 * Create, validate, and register one butterfly preset.
 *
 * @param {object} options - Butterfly preset values.
 * @param {string} options.id - Stable preset identifier.
 * @param {string} options.label - Human-readable preset label.
 * @param {string} options.variant - Stable butterfly visual variant.
 * @param {string} options.texture - Module-relative spritesheet path.
 * @param {string|null} [options.populationId=null]
 *   Optional logical population identifier. Defaults to the preset ID.
 * @returns {Readonly<object>} Registered immutable butterfly preset.
 */
function createAndRegisterButterflyPreset({
  id,
  label,
  variant,
  texture,
  populationId = null,
  rendering = null
}) {
  const validPresetId =
    normaliseRequiredIdentifier(
      id,
      "id"
    );

  const validVariant =
    normaliseRequiredIdentifier(
      variant,
      "variant"
    );

  if (
    BUTTERFLY_PRESETS_BY_VARIANT.has(
      validVariant
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | Butterfly variant "${validVariant}" already has a registered preset.`
    );
  }

  const preset =
    BUTTERFLY_CRITTER_TYPE.createPreset({
      id:
        validPresetId,

      label:
        normaliseRequiredIdentifier(
          label,
          "label"
        ),

      populationId:
        normalisePresetPopulationId({
          value:
            populationId,

          fallback:
            validPresetId,

          contextLabel:
            `${validPresetId}.populationId`
        }),

      variant:
        validVariant,

      texture:
        normaliseRequiredIdentifier(
          texture,
          "texture"
        ),

      ...(
        rendering === null ||
        rendering === undefined
          ? {}
          : {
              rendering
            }
      )
    });

  const registeredPreset =
    registerCritterPreset(
      preset
    );

  BUTTERFLY_PRESETS_BY_VARIANT.set(
    validVariant,
    registeredPreset
  );

  return registeredPreset;
}

/**
 * Create, validate, and register one moth preset.
 *
 * @param {object} options - Moth preset values.
 * @param {string} options.id - Stable preset identifier.
 * @param {string} options.label - Human-readable preset label.
 * @param {string} options.variant - Stable moth visual variant.
 * @param {string} options.texture - Module-relative spritesheet path.
 * @param {string|null} [options.populationId=null]
 *   Optional logical population identifier. Defaults to the preset ID.
 * @returns {Readonly<object>} Registered immutable moth preset.
 */
function createAndRegisterMothPreset({
  id,
  label,
  variant,
  texture,
  populationId = null,
  rendering = null
}) {
  const validPresetId =
    normaliseRequiredIdentifier(
      id,
      "id"
    );

  const validVariant =
    normaliseRequiredIdentifier(
      variant,
      "variant"
    );

  if (
    MOTH_PRESETS_BY_VARIANT.has(
      validVariant
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | Moth variant "${validVariant}" already has a registered preset.`
    );
  }

  const preset =
    MOTH_CRITTER_TYPE.createPreset({
      id:
        validPresetId,

      label:
        normaliseRequiredIdentifier(
          label,
          "label"
        ),

      populationId:
        normalisePresetPopulationId({
          value:
            populationId,

          fallback:
            validPresetId,

          contextLabel:
            `${validPresetId}.populationId`
        }),

      variant:
        validVariant,

      texture:
        normaliseRequiredIdentifier(
          texture,
          "texture"
        ),

      ...(
        rendering === null ||
        rendering === undefined
          ? {}
          : {
              rendering
            }
      )
    });

  const registeredPreset =
    registerCritterPreset(
      preset
    );

  MOTH_PRESETS_BY_VARIANT.set(
    validVariant,
    registeredPreset
  );

  return registeredPreset;
}

/**
 * Create, validate, and register one fly preset.
 *
 * @param {object} options - Fly preset values.
 * @param {string} options.id - Stable preset identifier.
 * @param {string} options.label - Human-readable preset label.
 * @param {string} options.variant - Stable fly visual variant.
 * @param {string} options.texture - Module-relative spritesheet path.
 * @param {string|null} [options.populationId=null]
 *   Optional logical population identifier. Defaults to the preset ID.
 * @returns {Readonly<object>} Registered immutable fly preset.
 */
function createAndRegisterFlyPreset({
  id,
  label,
  variant,
  texture,
  populationId = null,
  rendering = null
}) {
  const validPresetId =
    normaliseRequiredIdentifier(
      id,
      "id"
    );

  const validVariant =
    normaliseRequiredIdentifier(
      variant,
      "variant"
    );

  if (
    FLY_PRESETS_BY_VARIANT.has(
      validVariant
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | Fly variant "${validVariant}" already has a registered preset.`
    );
  }

  const preset =
    FLY_CRITTER_TYPE.createPreset({
      id:
        validPresetId,

      label:
        normaliseRequiredIdentifier(
          label,
          "label"
        ),

      populationId:
        normalisePresetPopulationId({
          value:
            populationId,

          fallback:
            validPresetId,

          contextLabel:
            `${validPresetId}.populationId`
        }),

      variant:
        validVariant,

      texture:
        normaliseRequiredIdentifier(
          texture,
          "texture"
        ),

      ...(
        rendering === null ||
        rendering === undefined
          ? {}
          : {
              rendering
            }
      )
    });

  const registeredPreset =
    registerCritterPreset(
      preset
    );

  FLY_PRESETS_BY_VARIANT.set(
    validVariant,
    registeredPreset
  );

  return registeredPreset;
}

/**
 * Create, validate, and register one firefly preset.
 *
 * @param {object} options - Firefly preset values.
 * @param {string} options.id - Stable preset identifier.
 * @param {string} options.label - Human-readable preset label.
 * @param {string} options.variant - Stable firefly visual variant.
 * @param {string} options.texture - Module-relative sprite path.
 * @param {string|null} [options.populationId=null]
 *   Optional logical population identifier. Defaults to the preset ID.
 * @returns {Readonly<object>} Registered immutable firefly preset.
 */
function createAndRegisterFireflyPreset({
  id,
  label,
  variant,
  texture,
  populationId = null,
  rendering = null
}) {
  const validPresetId =
    normaliseRequiredIdentifier(
      id,
      "id"
    );

  const validVariant =
    normaliseRequiredIdentifier(
      variant,
      "variant"
    );

  if (
    FIREFLY_PRESETS_BY_VARIANT.has(
      validVariant
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | Firefly variant "${validVariant}" already has a registered preset.`
    );
  }

  const preset =
    FIREFLY_CRITTER_TYPE.createPreset({
      id:
        validPresetId,

      label:
        normaliseRequiredIdentifier(
          label,
          "label"
        ),

      populationId:
        normalisePresetPopulationId({
          value:
            populationId,

          fallback:
            validPresetId,

          contextLabel:
            `${validPresetId}.populationId`
        }),

      variant:
        validVariant,

      texture:
        normaliseRequiredIdentifier(
          texture,
          "texture"
        ),

      ...(
        rendering === null ||
        rendering === undefined
          ? {}
          : {
              rendering
            }
      )
    });

  const registeredPreset =
    registerCritterPreset(
      preset
    );

  FIREFLY_PRESETS_BY_VARIANT.set(
    validVariant,
    registeredPreset
  );

  return registeredPreset;
}

/**
 * Create, validate, and register one fish preset.
 *
 * @param {object} options - Fish preset values.
 * @param {string} options.id - Stable preset identifier.
 * @param {string} options.label - Human-readable preset label.
 * @param {string} options.variant - Stable fish visual subtype variant.
 * @param {string} options.texture - Module-relative placeholder spritesheet.
 * @param {string|null} [options.populationId=null]
 *   Optional logical population identifier. Defaults to the preset ID.
 * @returns {Readonly<object>} Registered immutable fish preset.
 */
function createAndRegisterFishPreset({
  id,
  label,
  variant,
  texture,
  populationId = null,
  rendering = null,
  ...presetOverrides
}) {
  const validPresetId =
    normaliseRequiredIdentifier(
      id,
      "id"
    );

  const validVariant =
    normaliseRequiredIdentifier(
      variant,
      "variant"
    );

  if (
    FISH_PRESETS_BY_VARIANT.has(
      validVariant
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | Fish variant "${validVariant}" already has a registered preset.`
    );
  }

  const preset =
    FISH_CRITTER_TYPE.createPreset({
      ...presetOverrides,

      id:
        validPresetId,

      label:
        normaliseRequiredIdentifier(
          label,
          "label"
        ),

      populationId:
        normalisePresetPopulationId({
          value:
            populationId,

          fallback:
            validPresetId,

          contextLabel:
            `${validPresetId}.populationId`
        }),

      variant:
        validVariant,

      texture:
        normaliseRequiredIdentifier(
          texture,
          "texture"
        ),

      ...(
        rendering === null ||
        rendering === undefined
          ? {}
          : {
              rendering
            }
      )
    });

  const registeredPreset =
    registerCritterPreset(
      preset
    );

  FISH_PRESETS_BY_VARIANT.set(
    validVariant,
    registeredPreset
  );

  return registeredPreset;
}

/**
 * Create, validate, and register one small-bird preset.
 *
 * @param {object} options - Bird preset values.
 * @param {string} options.id - Stable preset identifier.
 * @param {string} options.label - Human-readable preset label.
 * @param {string} options.variant - Stable bird subset/species variant.
 * @param {object|null} [options.renderVariant=null] - Subset display data.
 * @param {string} options.texture - Module-relative placeholder spritesheet.
 * @param {string|null} [options.populationId=null]
 *   Optional logical population identifier. Defaults to the preset ID.
 * @returns {Readonly<object>} Registered immutable bird preset.
 */
function createAndRegisterBirdPreset({
  id,
  label,
  variant,
  renderVariant = null,
  texture,
  populationId = null,
  rendering = null
}) {
  const validPresetId =
    normaliseRequiredIdentifier(
      id,
      "id"
    );

  const validVariant =
    normaliseRequiredIdentifier(
      variant,
      "variant"
    );

  if (
    BIRD_PRESETS_BY_VARIANT.has(
      validVariant
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | Bird variant "${validVariant}" already has a registered preset.`
    );
  }

  const preset =
    BIRD_CRITTER_TYPE.createPreset({
      id:
        validPresetId,

      label:
        normaliseRequiredIdentifier(
          label,
          "label"
        ),

      populationId:
        normalisePresetPopulationId({
          value:
            populationId,

          fallback:
            validPresetId,

          contextLabel:
            `${validPresetId}.populationId`
        }),

      variant:
        validVariant,

      texture:
        normaliseRequiredIdentifier(
          texture,
          "texture"
        ),

      ...(
        renderVariant === null ||
        renderVariant === undefined
          ? {}
          : {
              renderVariant
            }
      ),

      ...(
        rendering === null ||
        rendering === undefined
          ? {}
          : {
              rendering
            }
      )
    });

  const registeredPreset =
    registerCritterPreset(
      preset
    );

  BIRD_PRESETS_BY_VARIANT.set(
    validVariant,
    registeredPreset
  );

  return registeredPreset;
}

/**
 * Create, validate, and register one spider preset.
 *
 * @param {object} options - Spider preset values.
 * @param {string} options.id - Stable preset identifier.
 * @param {string} options.label - Human-readable preset label.
 * @param {string} options.variant - Stable spider colour variant.
 * @param {object|null} [options.renderVariant=null] - Colour display data.
 * @param {string} options.texture - Module-relative spritesheet path.
 * @param {string|null} [options.populationId=null]
 *   Optional logical population identifier. Defaults to the preset ID.
 * @returns {Readonly<object>} Registered immutable spider preset.
 */
function createAndRegisterSpiderPreset({
  id,
  label,
  variant,
  renderVariant = null,
  texture,
  populationId = null,
  rendering = null
}) {
  const validPresetId =
    normaliseRequiredIdentifier(
      id,
      "id"
    );

  const validVariant =
    normaliseRequiredIdentifier(
      variant,
      "variant"
    );

  if (
    SPIDER_PRESETS_BY_VARIANT.has(
      validVariant
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | Spider variant "${validVariant}" already has a registered preset.`
    );
  }

  const preset =
    SPIDER_CRITTER_TYPE.createPreset({
      id:
        validPresetId,

      label:
        normaliseRequiredIdentifier(
          label,
          "label"
        ),

      populationId:
        normalisePresetPopulationId({
          value:
            populationId,

          fallback:
            validPresetId,

          contextLabel:
            `${validPresetId}.populationId`
        }),

      variant:
        validVariant,

      texture:
        normaliseRequiredIdentifier(
          texture,
          "texture"
        ),

      ...(
        renderVariant === null ||
        renderVariant === undefined
          ? {}
          : {
              renderVariant
            }
      ),

      ...(
        rendering === null ||
        rendering === undefined
          ? {}
          : {
              rendering
            }
      )
    });

  const registeredPreset =
    registerCritterPreset(
      preset
    );

  SPIDER_PRESETS_BY_VARIANT.set(
    validVariant,
    registeredPreset
  );

  return registeredPreset;
}

/**
 * Create, validate, and register one bat preset.
 *
 * @param {object} options - Bat preset values.
 * @param {string} options.id - Stable preset identifier.
 * @param {string} options.label - Human-readable preset label.
 * @param {string} options.variant - Stable bat visual variant.
 * @param {string} options.texture - Module-relative spritesheet path.
 * @param {string|null} [options.populationId=null]
 *   Optional logical population identifier. Defaults to the preset ID.
 * @returns {Readonly<object>} Registered immutable bat preset.
 */
function createAndRegisterBatPreset({
  id,
  label,
  variant,
  texture,
  populationId = null,
  rendering = null
}) {
  const validPresetId =
    normaliseRequiredIdentifier(
      id,
      "id"
    );

  const validVariant =
    normaliseRequiredIdentifier(
      variant,
      "variant"
    );

  if (
    BAT_PRESETS_BY_VARIANT.has(
      validVariant
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | Bat variant "${validVariant}" already has a registered preset.`
    );
  }

  const preset =
    BAT_CRITTER_TYPE.createPreset({
      id:
        validPresetId,

      label:
        normaliseRequiredIdentifier(
          label,
          "label"
        ),

      populationId:
        normalisePresetPopulationId({
          value:
            populationId,

          fallback:
            validPresetId,

          contextLabel:
            `${validPresetId}.populationId`
        }),

      variant:
        validVariant,

      texture:
        normaliseRequiredIdentifier(
          texture,
          "texture"
        ),

      ...(
        rendering === null ||
        rendering === undefined
          ? {}
          : {
              rendering
            }
      )
    });

  const registeredPreset =
    registerCritterPreset(
      preset
    );

  BAT_PRESETS_BY_VARIANT.set(
    validVariant,
    registeredPreset
  );

  return registeredPreset;
}

function createAndRegisterAntPreset({
  id,
  label,
  variant,
  texture,
  populationId = null,
  trailDisturbance = null,
  rendering = null
}) {
  const validPresetId =
    normaliseRequiredIdentifier(
      id,
      "id"
    );

  const validVariant =
    normaliseRequiredIdentifier(
      variant,
      "variant"
    );

  if (
    ANT_PRESETS_BY_VARIANT.has(
      validVariant
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | Ant variant "${validVariant}" already has a registered preset.`
    );
  }

  const basePreset =
    ANT_CRITTER_TYPE.createPreset({
      id:
        validPresetId,

      label:
        normaliseRequiredIdentifier(
          label,
          "label"
        ),

      populationId:
        normalisePresetPopulationId({
          value:
            populationId,

          fallback:
            validPresetId,

          contextLabel:
            `${validPresetId}.populationId`
        }),

      variant:
        validVariant,

      texture:
        normaliseRequiredIdentifier(
          texture,
          "texture"
        ),

      ...(
        rendering === null ||
        rendering === undefined
          ? {}
          : {
              rendering
            }
      )
    });

  const preset =
    withAntPresetTrailDisturbanceTuning(
      basePreset,
      trailDisturbance
    );

  const registeredPreset =
    registerCritterPreset(
      preset
    );

  ANT_PRESETS_BY_VARIANT.set(
    validVariant,
    registeredPreset
  );

  return registeredPreset;
}

/**
 * Create an immutable map of built-in presets from JSON-backed definitions.
 *
 * @param {object} options - Built-in preset map options.
 * @param {unknown} options.definitions - Candidate preset definitions.
 * @param {string} options.speciesLabel - Human-readable species label.
 * @param {Function} options.createPreset - Preset factory and registrar.
 * @param {boolean} [options.requireTrailDisturbance=false]
 *   Whether every definition must include trail disturbance tuning.
 * @returns {Readonly<Record<string, Readonly<object>>>} Presets by ID.
 */
function createBuiltInPresetMap({
  definitions,
  speciesLabel,
  createPreset,
  requireTrailDisturbance = false
}) {
  const presetDefinitions =
    cloneJsonData(
      definitions,
      `built-in ${speciesLabel} preset data`
    );

  validateCritterPresetDefinitions(
    presetDefinitions,
    {
      speciesLabel,
      requireTrailDisturbance
    }
  );

  return Object.freeze(
    Object.fromEntries(
      presetDefinitions.map(
        (definition) => {
          const preset =
            createPreset(
              definition
            );

          return [
            preset.id,
            preset
          ];
        }
      )
    )
  );
}

export const ANT_PRESETS =
  createBuiltInPresetMap({
    definitions:
      antPresetData,

    speciesLabel:
      "ant",

    createPreset:
      createAndRegisterAntPreset,

    requireTrailDisturbance:
      true
  });

export const COCKROACH_PRESETS =
  createBuiltInPresetMap({
    definitions:
      cockroachPresetData,

    speciesLabel:
      "cockroach",

    createPreset:
      createAndRegisterCockroachPreset
  });

export const BUTTERFLY_PRESETS =
  createBuiltInPresetMap({
    definitions:
      butterflyPresetData,

    speciesLabel:
      "butterfly",

    createPreset:
      createAndRegisterButterflyPreset
  });

export const MOTH_PRESETS =
  createBuiltInPresetMap({
    definitions:
      mothPresetData,

    speciesLabel:
      "moth",

    createPreset:
      createAndRegisterMothPreset
  });

export const FLY_PRESETS =
  createBuiltInPresetMap({
    definitions:
      flyPresetData,

    speciesLabel:
      "fly",

    createPreset:
      createAndRegisterFlyPreset
  });

export const FIREFLY_PRESETS =
  createBuiltInPresetMap({
    definitions:
      fireflyPresetData,

    speciesLabel:
      "firefly",

    createPreset:
      createAndRegisterFireflyPreset
  });

export const FISH_PRESETS =
  createBuiltInPresetMap({
    definitions:
      fishPresetData,

    speciesLabel:
      "fish",

    createPreset:
      createAndRegisterFishPreset
  });

export const BIRD_PRESETS =
  createBuiltInPresetMap({
    definitions:
      birdPresetData,

    speciesLabel:
      "bird",

    createPreset:
      createAndRegisterBirdPreset
  });

export const SPIDER_PRESETS =
  createBuiltInPresetMap({
    definitions:
      spiderPresetData,

    speciesLabel:
      "spider",

    createPreset:
      createAndRegisterSpiderPreset
  });

export const BAT_PRESETS =
  createBuiltInPresetMap({
    definitions:
      batPresetData,

    speciesLabel:
      "bat",

    createPreset:
      createAndRegisterBatPreset
  });

export const BUILT_IN_CRITTER_PRESETS =
  Object.freeze({
    ...ANT_PRESETS,
    ...COCKROACH_PRESETS,
    ...BUTTERFLY_PRESETS,
    ...MOTH_PRESETS,
    ...FLY_PRESETS,
    ...FIREFLY_PRESETS,
    ...FISH_PRESETS,
    ...BIRD_PRESETS,
    ...SPIDER_PRESETS,
    ...BAT_PRESETS
  });

/**
 * Return one ant preset by stable preset ID.
 *
 * This helper validates that the requested generic preset belongs to the ant
 * critter type.
 *
 * @param {string} presetId - Stable preset identifier.
 * @returns {Readonly<object>} Registered immutable ant preset.
 */
export function getAntPresetById(
  presetId
) {
  const preset =
    getCritterPreset(
      presetId
    );

  if (
    preset.typeId !==
    ANT_CRITTER_TYPE.typeId
  ) {
    throw new Error(
      `${MODULE_TITLE} | Preset "${preset.id}" is not an ant preset.`
    );
  }

  return preset;
}

/**
 * Return all registered ant presets.
 *
 * Registration order is preserved and a new frozen array is returned on every
 * call.
 *
 * @returns {readonly Readonly<object>[]} Registered ant presets.
 */
export function getRegisteredAntPresets() {
  return Object.freeze(
    Array.from(
      ANT_PRESETS_BY_VARIANT.values()
    )
  );
}

/**
 * Determine whether one preset or preset ID belongs to the ant critter type.
 *
 * Unknown preset IDs and invalid values return false.
 *
 * @param {unknown} presetOrId - Preset object or stable preset ID.
 * @returns {boolean} True when the preset belongs to AntCritterType.
 */
export function isAntPreset(
  presetOrId
) {
  let preset =
    presetOrId;

  if (
    typeof presetOrId ===
      "string"
  ) {
    const normalisedPresetId =
      tryNormaliseIdentifier(
        presetOrId
      );

    if (
      !normalisedPresetId ||
      !CRITTER_PRESETS_BY_ID.has(
        normalisedPresetId
      )
    ) {
      return false;
    }

    preset =
      CRITTER_PRESETS_BY_ID.get(
        normalisedPresetId
      );
  }

  return Boolean(
    preset &&
    typeof preset ===
      "object" &&
    preset.typeId ===
      ANT_CRITTER_TYPE.typeId
  );
}

/**
 * Return one cockroach preset by stable preset ID.
 *
 * This helper validates that the requested generic preset belongs to the
 * cockroach critter type.
 *
 * @param {string} presetId - Stable preset identifier.
 * @returns {Readonly<object>} Registered immutable cockroach preset.
 */
export function getCockroachPresetById(
  presetId
) {
  const preset =
    getCritterPreset(
      presetId
    );

  if (
    preset.typeId !==
    COCKROACH_CRITTER_TYPE.typeId
  ) {
    throw new Error(
      `${MODULE_TITLE} | Preset "${preset.id}" is not a cockroach preset.`
    );
  }

  return preset;
}

/**
 * Return all registered cockroach presets.
 *
 * Registration order is preserved and a new frozen array is returned on every
 * call.
 *
 * @returns {readonly Readonly<object>[]} Registered cockroach presets.
 */
export function getRegisteredCockroachPresets() {
  return Object.freeze(
    Array.from(
      COCKROACH_PRESETS_BY_VARIANT.values()
    )
  );
}

/**
 * Determine whether one preset or preset ID belongs to the cockroach critter
 * type.
 *
 * Unknown preset IDs and invalid values return false.
 *
 * @param {unknown} presetOrId - Preset object or stable preset ID.
 * @returns {boolean} True when the preset belongs to CockroachCritterType.
 */
export function isCockroachPreset(
  presetOrId
) {
  let preset =
    presetOrId;

  if (
    typeof presetOrId ===
      "string"
  ) {
    const normalisedPresetId =
      tryNormaliseIdentifier(
        presetOrId
      );

    if (
      !normalisedPresetId ||
      !CRITTER_PRESETS_BY_ID.has(
        normalisedPresetId
      )
    ) {
      return false;
    }

    preset =
      CRITTER_PRESETS_BY_ID.get(
        normalisedPresetId
      );
  }

  return Boolean(
    preset &&
    typeof preset ===
      "object" &&
    preset.typeId ===
      COCKROACH_CRITTER_TYPE.typeId
  );
}

/**
 * Return one butterfly preset by stable preset ID.
 *
 * @param {string} presetId - Stable preset identifier.
 * @returns {Readonly<object>} Registered immutable butterfly preset.
 */
export function getButterflyPresetById(
  presetId
) {
  const preset =
    getCritterPreset(
      presetId
    );

  if (
    preset.typeId !==
    BUTTERFLY_CRITTER_TYPE.typeId
  ) {
    throw new Error(
      `${MODULE_TITLE} | Preset "${preset.id}" is not a butterfly preset.`
    );
  }

  return preset;
}

/**
 * Return all registered butterfly presets.
 *
 * @returns {readonly Readonly<object>[]} Registered butterfly presets.
 */
export function getRegisteredButterflyPresets() {
  return Object.freeze(
    Array.from(
      BUTTERFLY_PRESETS_BY_VARIANT.values()
    )
  );
}

/**
 * Determine whether one preset or preset ID belongs to the butterfly critter
 * type.
 *
 * @param {unknown} presetOrId - Preset object or stable preset ID.
 * @returns {boolean} True when the preset belongs to ButterflyCritterType.
 */
export function isButterflyPreset(
  presetOrId
) {
  let preset =
    presetOrId;

  if (
    typeof presetOrId ===
      "string"
  ) {
    const normalisedPresetId =
      tryNormaliseIdentifier(
        presetOrId
      );

    if (
      !normalisedPresetId ||
      !CRITTER_PRESETS_BY_ID.has(
        normalisedPresetId
      )
    ) {
      return false;
    }

    preset =
      CRITTER_PRESETS_BY_ID.get(
        normalisedPresetId
      );
  }

  return Boolean(
    preset &&
    typeof preset ===
      "object" &&
    preset.typeId ===
      BUTTERFLY_CRITTER_TYPE.typeId
  );
}

/**
 * Return one moth preset by stable preset ID.
 *
 * @param {string} presetId - Stable preset identifier.
 * @returns {Readonly<object>} Registered immutable moth preset.
 */
export function getMothPresetById(
  presetId
) {
  const preset =
    getCritterPreset(
      presetId
    );

  if (
    preset.typeId !==
    MOTH_CRITTER_TYPE.typeId
  ) {
    throw new Error(
      `${MODULE_TITLE} | Preset "${preset.id}" is not a moth preset.`
    );
  }

  return preset;
}

/**
 * Return all registered moth presets.
 *
 * @returns {readonly Readonly<object>[]} Registered moth presets.
 */
export function getRegisteredMothPresets() {
  return Object.freeze(
    Array.from(
      MOTH_PRESETS_BY_VARIANT.values()
    )
  );
}

/**
 * Determine whether one preset or preset ID belongs to the moth critter type.
 *
 * @param {unknown} presetOrId - Preset object or stable preset ID.
 * @returns {boolean} True when the preset belongs to MothCritterType.
 */
export function isMothPreset(
  presetOrId
) {
  let preset =
    presetOrId;

  if (
    typeof presetOrId ===
      "string"
  ) {
    const normalisedPresetId =
      tryNormaliseIdentifier(
        presetOrId
      );

    if (
      !normalisedPresetId ||
      !CRITTER_PRESETS_BY_ID.has(
        normalisedPresetId
      )
    ) {
      return false;
    }

    preset =
      CRITTER_PRESETS_BY_ID.get(
        normalisedPresetId
      );
  }

  return Boolean(
    preset &&
    typeof preset ===
      "object" &&
    preset.typeId ===
      MOTH_CRITTER_TYPE.typeId
  );
}

/**
 * Return one fly preset by stable preset ID.
 *
 * @param {string} presetId - Stable preset identifier.
 * @returns {Readonly<object>} Registered immutable fly preset.
 */
export function getFlyPresetById(
  presetId
) {
  const preset =
    getCritterPreset(
      presetId
    );

  if (
    preset.typeId !==
    FLY_CRITTER_TYPE.typeId
  ) {
    throw new Error(
      `${MODULE_TITLE} | Preset "${preset.id}" is not a fly preset.`
    );
  }

  return preset;
}

/**
 * Return all registered fly presets.
 *
 * @returns {readonly Readonly<object>[]} Registered fly presets.
 */
export function getRegisteredFlyPresets() {
  return Object.freeze(
    Array.from(
      FLY_PRESETS_BY_VARIANT.values()
    )
  );
}

/**
 * Determine whether one preset or preset ID belongs to the fly critter type.
 *
 * @param {unknown} presetOrId - Preset object or stable preset ID.
 * @returns {boolean} True when the preset belongs to FlyCritterType.
 */
export function isFlyPreset(
  presetOrId
) {
  let preset =
    presetOrId;

  if (
    typeof presetOrId ===
      "string"
  ) {
    const normalisedPresetId =
      tryNormaliseIdentifier(
        presetOrId
      );

    if (
      !normalisedPresetId ||
      !CRITTER_PRESETS_BY_ID.has(
        normalisedPresetId
      )
    ) {
      return false;
    }

    preset =
      CRITTER_PRESETS_BY_ID.get(
        normalisedPresetId
      );
  }

  return Boolean(
    preset &&
    typeof preset ===
      "object" &&
    preset.typeId ===
      FLY_CRITTER_TYPE.typeId
  );
}

/**
 * Return one firefly preset by stable preset ID.
 *
 * @param {string} presetId - Stable preset identifier.
 * @returns {Readonly<object>} Registered immutable firefly preset.
 */
export function getFireflyPresetById(
  presetId
) {
  const preset =
    getCritterPreset(
      presetId
    );

  if (
    preset.typeId !==
    FIREFLY_CRITTER_TYPE.typeId
  ) {
    throw new Error(
      `${MODULE_TITLE} | Preset "${preset.id}" is not a firefly preset.`
    );
  }

  return preset;
}

/**
 * Return all registered firefly presets.
 *
 * @returns {readonly Readonly<object>[]} Registered firefly presets.
 */
export function getRegisteredFireflyPresets() {
  return Object.freeze(
    Array.from(
      FIREFLY_PRESETS_BY_VARIANT.values()
    )
  );
}

/**
 * Determine whether one preset or preset ID belongs to the firefly critter type.
 *
 * @param {unknown} presetOrId - Preset object or stable preset ID.
 * @returns {boolean} True when the preset belongs to FireflyCritterType.
 */
export function isFireflyPreset(
  presetOrId
) {
  let preset =
    presetOrId;

  if (
    typeof presetOrId ===
      "string"
  ) {
    const normalisedPresetId =
      tryNormaliseIdentifier(
        presetOrId
      );

    if (
      !normalisedPresetId ||
      !CRITTER_PRESETS_BY_ID.has(
        normalisedPresetId
      )
    ) {
      return false;
    }

    preset =
      CRITTER_PRESETS_BY_ID.get(
        normalisedPresetId
      );
  }

  return Boolean(
    preset &&
    typeof preset ===
      "object" &&
    preset.typeId ===
      FIREFLY_CRITTER_TYPE.typeId
  );
}

/**
 * Return one fish preset by stable preset ID.
 *
 * @param {string} presetId - Stable preset identifier.
 * @returns {Readonly<object>} Registered immutable fish preset.
 */
export function getFishPresetById(
  presetId
) {
  const preset =
    getCritterPreset(
      presetId
    );

  if (
    preset.typeId !==
    FISH_CRITTER_TYPE.typeId
  ) {
    throw new Error(
      `${MODULE_TITLE} | Preset "${preset.id}" is not a fish preset.`
    );
  }

  return preset;
}

/**
 * Return all registered fish presets.
 *
 * @returns {readonly Readonly<object>[]} Registered fish presets.
 */
export function getRegisteredFishPresets() {
  return Object.freeze(
    Array.from(
      FISH_PRESETS_BY_VARIANT.values()
    )
  );
}

/**
 * Determine whether one preset or preset ID belongs to the fish critter type.
 *
 * @param {unknown} presetOrId - Preset object or stable preset ID.
 * @returns {boolean} True when the preset belongs to FishCritterType.
 */
export function isFishPreset(
  presetOrId
) {
  let preset =
    presetOrId;

  if (
    typeof presetOrId ===
      "string"
  ) {
    const normalisedPresetId =
      tryNormaliseIdentifier(
        presetOrId
      );

    if (
      !normalisedPresetId ||
      !CRITTER_PRESETS_BY_ID.has(
        normalisedPresetId
      )
    ) {
      return false;
    }

    preset =
      CRITTER_PRESETS_BY_ID.get(
        normalisedPresetId
      );
  }

  return Boolean(
    preset &&
    typeof preset ===
      "object" &&
    preset.typeId ===
      FISH_CRITTER_TYPE.typeId
  );
}

/**
 * Return one bird preset by stable preset ID.
 *
 * @param {string} presetId - Stable preset identifier.
 * @returns {Readonly<object>} Registered immutable bird preset.
 */
export function getBirdPresetById(
  presetId
) {
  const preset =
    getCritterPreset(
      presetId
    );

  if (
    preset.typeId !==
    BIRD_CRITTER_TYPE.typeId
  ) {
    throw new Error(
      `${MODULE_TITLE} | Preset "${preset.id}" is not a bird preset.`
    );
  }

  return preset;
}

/**
 * Return all registered bird presets.
 *
 * @returns {readonly Readonly<object>[]} Registered bird presets.
 */
export function getRegisteredBirdPresets() {
  return Object.freeze(
    Array.from(
      BIRD_PRESETS_BY_VARIANT.values()
    )
  );
}

/**
 * Determine whether one preset or preset ID belongs to the bird critter type.
 *
 * @param {unknown} presetOrId - Preset object or stable preset ID.
 * @returns {boolean} True when the preset belongs to BirdCritterType.
 */
export function isBirdPreset(
  presetOrId
) {
  let preset =
    presetOrId;

  if (
    typeof presetOrId ===
      "string"
  ) {
    const normalisedPresetId =
      tryNormaliseIdentifier(
        presetOrId
      );

    if (
      !normalisedPresetId ||
      !CRITTER_PRESETS_BY_ID.has(
        normalisedPresetId
      )
    ) {
      return false;
    }

    preset =
      CRITTER_PRESETS_BY_ID.get(
        normalisedPresetId
      );
  }

  return Boolean(
    preset &&
    typeof preset ===
      "object" &&
    preset.typeId ===
      BIRD_CRITTER_TYPE.typeId
  );
}

/**
 * Return one spider preset by stable preset ID.
 *
 * @param {string} presetId - Stable preset identifier.
 * @returns {Readonly<object>} Registered immutable spider preset.
 */
export function getSpiderPresetById(
  presetId
) {
  const preset =
    getCritterPreset(
      presetId
    );

  if (
    preset.typeId !==
    SPIDER_CRITTER_TYPE.typeId
  ) {
    throw new Error(
      `${MODULE_TITLE} | Preset "${preset.id}" is not a spider preset.`
    );
  }

  return preset;
}

/**
 * Return all registered spider presets.
 *
 * @returns {readonly Readonly<object>[]} Registered spider presets.
 */
export function getRegisteredSpiderPresets() {
  return Object.freeze(
    Array.from(
      SPIDER_PRESETS_BY_VARIANT.values()
    )
  );
}

/**
 * Determine whether one preset or preset ID belongs to the spider critter type.
 *
 * @param {unknown} presetOrId - Preset object or stable preset ID.
 * @returns {boolean} True when the preset belongs to SpiderCritterType.
 */
export function isSpiderPreset(
  presetOrId
) {
  let preset =
    presetOrId;

  if (
    typeof presetOrId ===
      "string"
  ) {
    const normalisedPresetId =
      tryNormaliseIdentifier(
        presetOrId
      );

    if (
      !normalisedPresetId ||
      !CRITTER_PRESETS_BY_ID.has(
        normalisedPresetId
      )
    ) {
      return false;
    }

    preset =
      CRITTER_PRESETS_BY_ID.get(
        normalisedPresetId
      );
  }

  return Boolean(
    preset &&
    typeof preset ===
      "object" &&
    preset.typeId ===
      SPIDER_CRITTER_TYPE.typeId
  );
}

/**
 * Return one bat preset by stable preset ID.
 *
 * @param {string} presetId - Stable preset identifier.
 * @returns {Readonly<object>} Registered immutable bat preset.
 */
export function getBatPresetById(
  presetId
) {
  const preset =
    getCritterPreset(
      presetId
    );

  if (
    preset.typeId !==
    BAT_CRITTER_TYPE.typeId
  ) {
    throw new Error(
      `${MODULE_TITLE} | Preset "${preset.id}" is not a bat preset.`
    );
  }

  return preset;
}

/**
 * Return all registered bat presets.
 *
 * @returns {readonly Readonly<object>[]} Registered bat presets.
 */
export function getRegisteredBatPresets() {
  return Object.freeze(
    Array.from(
      BAT_PRESETS_BY_VARIANT.values()
    )
  );
}

/**
 * Determine whether one preset or preset ID belongs to the bat critter type.
 *
 * @param {unknown} presetOrId - Preset object or stable preset ID.
 * @returns {boolean} True when the preset belongs to BatCritterType.
 */
export function isBatPreset(
  presetOrId
) {
  let preset =
    presetOrId;

  if (
    typeof presetOrId ===
      "string"
  ) {
    const normalisedPresetId =
      tryNormaliseIdentifier(
        presetOrId
      );

    if (
      !normalisedPresetId ||
      !CRITTER_PRESETS_BY_ID.has(
        normalisedPresetId
      )
    ) {
      return false;
    }

    preset =
      CRITTER_PRESETS_BY_ID.get(
        normalisedPresetId
      );
  }

  return Boolean(
    preset &&
    typeof preset ===
      "object" &&
    preset.typeId ===
      BAT_CRITTER_TYPE.typeId
  );
}

/**
 * Return an immutable preset with a guaranteed stable populationId.
 *
 * This registry-level normalisation keeps population identity generic. Current
 * single-preset Scene configuration therefore behaves exactly as before, while
 * future composite populations can opt into a shared populationId across
 * multiple visual presets.
 *
 * @param {object} options - Registration values.
 * @param {Readonly<object>} options.preset - Candidate immutable preset.
 * @param {string} options.presetId - Normalised preset ID.
 * @param {string} options.typeId - Normalised critter type ID.
 * @returns {Readonly<object>} Immutable preset with populationId.
 */
function normalisePresetForRegistration({
  preset,
  presetId,
  typeId
}) {
  const populationId =
    normalisePresetPopulationId({
      value:
        preset.populationId,

      fallback:
        presetId,

      contextLabel:
        `${presetId}.populationId`
    });

  if (
    preset.populationId ===
      populationId
  ) {
    return preset;
  }

  return Object.freeze({
    ...preset,

    typeId,

    populationId
  });
}

/**
 * Return an immutable ant preset with optional preset-level trail disturbance
 * tuning attached.
 *
 * CritterType.createPreset() owns the common ant preset shape. This helper
 * keeps the bridge-specific tuning near preset registration without changing
 * the generic CritterType base class or moving squashing logic into presets.
 *
 * @param {Readonly<object>} preset - Base immutable ant preset.
 * @param {object|null} trailDisturbance - Optional tuning values.
 * @returns {Readonly<object>} Preset with tuning fields.
 */
function withAntPresetTrailDisturbanceTuning(
  preset,
  trailDisturbance
) {
  const tuning =
    normaliseAntPresetTrailDisturbanceTuning(
      trailDisturbance
    );

  if (
    Object.keys(
      tuning
    ).length ===
      0
  ) {
    return preset;
  }

  return Object.freeze({
    ...preset,
    ...tuning
  });
}

/**
 * Normalise optional ant preset-level trail disturbance tuning.
 *
 * The returned field names intentionally match the values consumed by
 * interactions/squashing.js when it bridges confirmed fatal squashes into
 * generic trail ecology disturbance.
 *
 * @param {object|null} trailDisturbance - Candidate tuning object.
 * @returns {Readonly<object>} Normalised top-level preset fields.
 */
function normaliseAntPresetTrailDisturbanceTuning(
  trailDisturbance
) {
  if (
    !trailDisturbance ||
    typeof trailDisturbance !==
      "object" ||
    Array.isArray(
      trailDisturbance
    )
  ) {
    return Object.freeze(
      {}
    );
  }

  const output = {};

  assignOptionalPositiveNumber(
    output,
    "squashTrailDisturbanceRadiusPx",
    trailDisturbance.radiusPx ??
      trailDisturbance.squashTrailDisturbanceRadiusPx,
    "trailDisturbance.radiusPx"
  );

  assignOptionalNonNegativeNumber(
    output,
    "squashTrailDisturbanceStrengthLoss",
    trailDisturbance.strengthLoss ??
      trailDisturbance.squashTrailDisturbanceStrengthLoss,
    "trailDisturbance.strengthLoss"
  );

  assignOptionalBoolean(
    output,
    "squashTrailDisturbanceAddsInfluence",
    trailDisturbance.addsInfluence ??
      trailDisturbance.squashTrailDisturbanceAddsInfluence,
    "trailDisturbance.addsInfluence"
  );

  assignOptionalPositiveNumber(
    output,
    "squashTrailDisturbanceInfluenceRadiusPx",
    trailDisturbance.influenceRadiusPx ??
      trailDisturbance.squashTrailDisturbanceInfluenceRadiusPx,
    "trailDisturbance.influenceRadiusPx"
  );

  assignOptionalNonNegativeNumber(
    output,
    "squashTrailDisturbanceInfluenceMagnitude",
    trailDisturbance.influenceMagnitude ??
      trailDisturbance.squashTrailDisturbanceInfluenceMagnitude,
    "trailDisturbance.influenceMagnitude"
  );

  assignOptionalNonNegativeNumber(
    output,
    "squashTrailDisturbanceInfluenceDurationMs",
    trailDisturbance.influenceDurationMs ??
      trailDisturbance.squashTrailDisturbanceInfluenceDurationMs,
    "trailDisturbance.influenceDurationMs"
  );

  return Object.freeze(
    output
  );
}

/**
 * Assign an optional positive number to a plain object.
 *
 * @param {object} target - Target object.
 * @param {string} propertyName - Target property.
 * @param {unknown} value - Candidate value.
 * @param {string} contextLabel - Error context.
 */
function assignOptionalPositiveNumber(
  target,
  propertyName,
  value,
  contextLabel
) {
  if (
    value ===
      null ||
    value ===
      undefined
  ) {
    return;
  }

  const numericValue =
    Number(
      value
    );

  if (
    !Number.isFinite(
      numericValue
    ) ||
    numericValue <=
      0
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must be a positive finite number.`
    );
  }

  target[propertyName] =
    numericValue;
}

/**
 * Assign an optional non-negative number to a plain object.
 *
 * @param {object} target - Target object.
 * @param {string} propertyName - Target property.
 * @param {unknown} value - Candidate value.
 * @param {string} contextLabel - Error context.
 */
function assignOptionalNonNegativeNumber(
  target,
  propertyName,
  value,
  contextLabel
) {
  if (
    value ===
      null ||
    value ===
      undefined
  ) {
    return;
  }

  const numericValue =
    Number(
      value
    );

  if (
    !Number.isFinite(
      numericValue
    ) ||
    numericValue < 0
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must be a non-negative finite number.`
    );
  }

  target[propertyName] =
    numericValue;
}

/**
 * Assign an optional Boolean to a plain object.
 *
 * @param {object} target - Target object.
 * @param {string} propertyName - Target property.
 * @param {unknown} value - Candidate value.
 * @param {string} contextLabel - Error context.
 */
function assignOptionalBoolean(
  target,
  propertyName,
  value,
  contextLabel
) {
  if (
    value ===
      null ||
    value ===
      undefined
  ) {
    return;
  }

  if (
    typeof value !==
      "boolean"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be boolean.`
    );
  }

  target[propertyName] =
    value;
}

/**
 * Validate the basic shape of one critter preset.
 *
 * Detailed shared and species-specific validation is delegated to the
 * associated registered CritterType.
 *
 * @param {unknown} preset - Candidate preset.
 */
function validatePresetObject(
  preset
) {
  if (
    !preset ||
    typeof preset !==
      "object" ||
    Array.isArray(
      preset
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | A critter preset must be an object.`
    );
  }

  normaliseRequiredIdentifier(
    preset.id,
    "preset.id"
  );

  normaliseRequiredIdentifier(
    preset.typeId,
    `${String(preset.id)}.typeId`
  );

  if (
    preset.populationId !==
      undefined &&
    preset.populationId !==
      null
  ) {
    normalisePresetPopulationId({
      value:
        preset.populationId,

      fallback:
        normaliseRequiredIdentifier(
          preset.id,
          "preset.id"
        ),

      contextLabel:
        `${String(preset.id)}.populationId`
    });
  }
}

/**
 * Normalise an optional population identifier.
 *
 * Missing and empty values fall back to the supplied preset ID. Present
 * non-string values are rejected so future composite-population identifiers are
 * always stable serialisable strings.
 *
 * @param {object} options - Normalisation values.
 * @param {unknown} options.value - Candidate population ID.
 * @param {string} options.fallback - Fallback preset ID.
 * @param {string} options.contextLabel - Human-readable error context.
 * @returns {string} Normalised population ID.
 */
function normalisePresetPopulationId({
  value,
  fallback,
  contextLabel
}) {
  const validFallback =
    normaliseRequiredIdentifier(
      fallback,
      `${contextLabel} fallback`
    );

  if (
    value ===
      undefined ||
    value ===
      null
  ) {
    return validFallback;
  }

  if (
    typeof value !==
      "string"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be a string when provided.`
    );
  }

  const normalisedValue =
    value.trim();

  return normalisedValue.length >
    0
    ? normalisedValue
    : validFallback;
}

/**
 * Normalise and validate one required string identifier.
 *
 * @param {unknown} value - Candidate identifier.
 * @param {string} contextLabel - Human-readable error context.
 * @returns {string} Trimmed non-empty identifier.
 */
function normaliseRequiredIdentifier(
  value,
  contextLabel
) {
  if (
    typeof value !==
      "string"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be a string.`
    );
  }

  const normalisedValue =
    value.trim();

  if (
    normalisedValue.length ===
      0
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} cannot be empty.`
    );
  }

  return normalisedValue;
}

/**
 * Attempt to normalise an identifier without throwing.
 *
 * @param {unknown} value - Candidate identifier.
 * @returns {string|null} Trimmed identifier or null.
 */
function tryNormaliseIdentifier(
  value
) {
  if (
    typeof value !==
      "string"
  ) {
    return null;
  }

  const normalisedValue =
    value.trim();

  return (
    normalisedValue.length >
      0
      ? normalisedValue
      : null
  );
}
