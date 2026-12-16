// scripts/critters/species/butterflies/ButterflyCritterType.js

import {
  MODULE_TITLE
} from "../../../module/moduleConstants.js";

import {
  FlyingCritterType
} from "../../base/FlyingCritterType.js";

import {
  BUTTERFLY_CONFIG
} from "./butterflyDefinition.js";

import {
  initialiseButterflyBehaviourState,
  updateButterflyBehaviourState
} from "./butterflyBehaviour.js";

export const BUTTERFLY_CRITTER_TYPE_ID =
  "butterfly";

/**
 * Butterfly implementation of the generic CritterType contract.
 */
export class ButterflyCritterType
  extends FlyingCritterType {
  constructor(
    configuration = BUTTERFLY_CONFIG,
    options = {}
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
        `${MODULE_TITLE} | ButterflyCritterType requires a butterfly configuration object.`
      );
    }

    const safeOptions =
      options &&
      typeof options ===
        "object" &&
      !Array.isArray(
        options
      )
        ? options
        : {};

    super(
      {
        ...configuration
      },
      {
        ...safeOptions,

        typeId:
          configuration.typeId ??
          safeOptions.typeId ??
          BUTTERFLY_CRITTER_TYPE_ID,

        contextLabel:
          "ButterflyCritterType"
      }
    );

    this.validateConfiguration();

    Object.freeze(
      this
    );
  }

  getSharedMovementModel() {
    return "flutter-wander";
  }

  initialiseBehaviourState(
    critter,
    preset
  ) {
    return initialiseButterflyBehaviourState(
      critter,
      preset
    );
  }

  updateBehaviourState(
    critter,
    context
  ) {
    return updateButterflyBehaviourState(
      critter,
      context
    );
  }
}

export const BUTTERFLY_CRITTER_TYPE =
  new ButterflyCritterType();
