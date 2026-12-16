import {
  MODULE_TITLE
} from "../../../module/moduleConstants.js";

import {
  FlyingCritterType
} from "../../base/FlyingCritterType.js";

import {
  FIREFLY_CONFIG
} from "./fireflyDefinition.js";

import {
  initialiseFireflyBehaviourState,
  updateFireflyBehaviourState
} from "./fireflyBehaviour.js";

import {
  applyFireflyGlowVisualState,
  destroyFireflyGlowVisual,
  ensureFireflyGlowSprite
} from "./fireflyGlow.js";

export const FIREFLY_CRITTER_TYPE_ID =
  "firefly";

/**
 * Independent docile firefly implementation.
 *
 * Fireflies share only neutral flying and movement infrastructure. They do not
 * inherit from FlyCritterType and never inspect tokens, actors, hit points, or
 * fly-attractor flags.
 */
export class FireflyCritterType
  extends FlyingCritterType {
  constructor(
    configuration = FIREFLY_CONFIG
  ) {
    if (
      !configuration ||
      typeof configuration !==
        "object" ||
      Array.isArray(
        configuration
      )
    ) {
      throw new TypeError(
        `${MODULE_TITLE} | FireflyCritterType requires a firefly configuration object.`
      );
    }

    super(
      {
        ...configuration,

        typeId:
          FIREFLY_CRITTER_TYPE_ID
      },
      {
        typeId:
          FIREFLY_CRITTER_TYPE_ID,

        contextLabel:
          "FireflyCritterType"
      }
    );

    this.validateConfiguration();

    Object.freeze(
      this
    );
  }

  getSharedMovementModel() {
    return "docile-flight-wander";
  }

  createState(
    context
  ) {
    const critter =
      super.createState(
        context
      );

    ensureFireflyGlowSprite(
      critter,
      critter.preset
    );

    return critter;
  }

  resetForRespawn(
    critter,
    context = {}
  ) {
    const resetCritter =
      super.resetForRespawn(
        critter,
        context
      );

    ensureFireflyGlowSprite(
      resetCritter,
      resetCritter.preset
    );

    return resetCritter;
  }

  initialiseBehaviourState(
    critter,
    preset
  ) {
    return initialiseFireflyBehaviourState(
      critter,
      preset
    );
  }

  updateBehaviourState(
    critter,
    context
  ) {
    return updateFireflyBehaviourState(
      critter,
      context
    );
  }

  /**
   * Apply the species-owned glow after the generic renderer has assigned the
   * current body frame, transform, visibility, and alpha.
   *
   * @param {object} critter - Mutable firefly runtime state.
   * @param {object} context - Generic renderer visual-effect context.
   */
  applySpriteEffects(
    critter,
    context = {}
  ) {
    applyFireflyGlowVisualState(
      critter,
      {
        ...context,
        preset:
          context.preset ??
          critter?.preset ??
          this.configuration
      }
    );
  }

  /**
   * Remove species-owned Interface Canvas display objects before the generic
   * body sprite is destroyed. Shared glow texture ownership remains with
   * fireflyGlow.js.
   *
   * @param {object} critter - Mutable firefly runtime state.
   */
  destroySpriteEffects(
    critter
  ) {
    destroyFireflyGlowVisual(
      critter
    );
  }

  createGeneratedStateExtensions({
    index
  }) {
    return {
      flightSpawnIndex:
        index,

      fireflySpawnIndex:
        index
    };
  }

  validateConfiguration() {
    super.validateConfiguration();

    validateFireflyGlowConfiguration(
      this.configuration,
      `Critter type "${this.typeId}"`
    );
  }

  validatePreset(
    preset
  ) {
    super.validatePreset(
      preset
    );

    validateFireflyGlowConfiguration(
      preset,
      `Firefly preset "${String(preset?.id)}"`
    );
  }
}

export const FIREFLY_CRITTER_TYPE =
  new FireflyCritterType();

function validateFireflyGlowConfiguration(
  values,
  contextLabel
) {
  const glow =
    values?.glow;

  if (
    glow === null ||
    glow === undefined
  ) {
    return;
  }

  if (
    typeof glow !== "object" ||
    Array.isArray(
      glow
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel}.glow must be an object.`
    );
  }

  if (
    glow.enabled !== undefined &&
    typeof glow.enabled !== "boolean"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel}.glow.enabled must be boolean.`
    );
  }

  if (
    typeof glow.color !== "string" ||
    !/^#?[0-9a-f]{6}$/iu.test(
      glow.color.trim()
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel}.glow.color must be a six-digit hexadecimal colour.`
    );
  }

  if (
    glow.radiusPercent !== undefined
  ) {
    validatePositiveFiniteNumber(
      glow.radiusPercent,
      `${contextLabel}.glow.radiusPercent`
    );
  } else if (
    glow.sizePercent !== undefined
  ) {
    validatePositiveFiniteNumber(
      glow.sizePercent,
      `${contextLabel}.glow.sizePercent`
    );
  } else {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel}.glow requires radiusPercent.`
    );
  }

  validateFiniteNumber(
    glow.offsetXPercent,
    `${contextLabel}.glow.offsetXPercent`
  );

  validateFiniteNumber(
    glow.offsetYPercent,
    `${contextLabel}.glow.offsetYPercent`
  );

  validateOrderedRange(
    glow.opacityRange,
    `${contextLabel}.glow.opacityRange`,
    {
      minimum:
        0,
      maximum:
        1,
      requirePositive:
        false
    }
  );

  validateOrderedRange(
    glow.pulseFrequencyHzRange,
    `${contextLabel}.glow.pulseFrequencyHzRange`,
    {
      minimum:
        0,
      maximum:
        Infinity,
      requirePositive:
        false
    }
  );

  validateOrderedRange(
    glow.pulseRadiusRange ??
      glow.pulseScaleRange,
    glow.pulseRadiusRange !== undefined
      ? `${contextLabel}.glow.pulseRadiusRange`
      : `${contextLabel}.glow.pulseScaleRange`,
    {
      minimum:
        0,
      maximum:
        Infinity,
      requirePositive:
        true
    }
  );
}

function validateOrderedRange(
  value,
  contextLabel,
  {
    minimum,
    maximum,
    requirePositive
  }
) {
  if (
    !Array.isArray(
      value
    ) ||
    value.length !== 2
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be a two-entry numeric array.`
    );
  }

  const first =
    Number(
      value[0]
    );

  const second =
    Number(
      value[1]
    );

  if (
    !Number.isFinite(
      first
    ) ||
    !Number.isFinite(
      second
    ) ||
    first < minimum ||
    second > maximum ||
    second < first ||
    (
      requirePositive === true &&
      first <= 0
    )
  ) {
    throw new RangeError(
      `${MODULE_TITLE} | ${contextLabel} contains an invalid ordered range.`
    );
  }
}

function validatePositiveFiniteNumber(
  value,
  contextLabel
) {
  const numericValue =
    Number(
      value
    );

  if (
    !Number.isFinite(
      numericValue
    ) ||
    numericValue <= 0
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be a positive finite number.`
    );
  }
}

function validateFiniteNumber(
  value,
  contextLabel
) {
  if (
    !Number.isFinite(
      Number(
        value
      )
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be a finite number.`
    );
  }
}

