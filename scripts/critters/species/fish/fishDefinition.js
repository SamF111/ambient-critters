import fishTypeData from "../../../../data/critters/fish/type.json" with {
  type:
    "json"
};

import {
  cloneJsonData,
  deepFreezeJsonData
} from "../../../data/jsonData.js";

import {
  validateFishTypeConfiguration
} from "../../../data/critterDataContracts.js";

/**
 * Shared immutable configuration for every built-in fish preset.
 */
export const FISH_CONFIG =
  createFishConfiguration(
    fishTypeData
  );

function createFishConfiguration(
  data
) {
  const configuration =
    cloneJsonData(
      data,
      "fish type data"
    );

  validateFishTypeConfiguration(
    configuration
  );

  return deepFreezeJsonData(
    configuration
  );
}
