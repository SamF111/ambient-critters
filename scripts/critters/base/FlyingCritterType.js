// scripts/critters/base/FlyingCritterType.js

/**
 * Purpose
 *
 * This flying-specific base preserves the public class used by butterflies,
 * moths, and birds while delegating shared sprite-slot mechanics to the
 * neutral MobileSpriteCritterType. Non-flying species should extend the
 * neutral base directly.
 */

import {
  MODULE_TITLE
} from "../../module/moduleConstants.js";

import {
  MobileSpriteCritterType
} from "./MobileSpriteCritterType.js";

/**
 * Shared runtime implementation for lightweight flying sprite critters.
 */
export class FlyingCritterType
  extends MobileSpriteCritterType {
  constructor(
    configuration,
    options = {}
  ) {
    if (
      new.target ===
      FlyingCritterType
    ) {
      throw new TypeError(
        `${MODULE_TITLE} | FlyingCritterType is abstract and cannot be instantiated directly.`
      );
    }

    super(
      configuration,
      options
    );
  }

  getSharedMovementModel() {
    return "flight-wander";
  }

  createGeneratedStateExtensions({
    index
  }) {
    return {
      flightSpawnIndex:
        index
    };
  }
}

