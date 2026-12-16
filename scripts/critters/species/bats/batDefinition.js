// scripts/critters/species/bats/batDefinition.js

import batTypeData from "../../../../data/critters/bats/type.json" with {
  type:
    "json"
};

import {
  cloneJsonData,
  deepFreezeJsonData
} from "../../../data/jsonData.js";

import {
  validateBatTypeConfiguration
} from "../../../data/critterDataContracts.js";

/**
 * Shared immutable configuration for every built-in bat preset.
 */
export const BAT_CONFIG =
  createBatConfiguration(
    batTypeData
  );

function createBatConfiguration(
  data
) {
  const configuration =
    cloneJsonData(
      data,
      "bat type data"
    );

  validateBatTypeConfiguration(
    configuration
  );

  return deepFreezeJsonData(
    configuration
  );
}
