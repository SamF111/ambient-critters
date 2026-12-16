// scripts/critters/species/flies/flyDefinition.js

import flyTypeData from "../../../../data/critters/flies/type.json" with {
  type:
    "json"
};

import {
  cloneJsonData,
  deepFreezeJsonData
} from "../../../data/jsonData.js";

import {
  validateFlyTypeConfiguration
} from "../../../data/critterDataContracts.js";

/**
 * Shared immutable configuration for every built-in fly preset.
 */
export const FLY_CONFIG =
  createFlyConfiguration(
    flyTypeData
  );

function createFlyConfiguration(
  data
) {
  const configuration =
    cloneJsonData(
      data,
      "fly type data"
    );

  validateFlyTypeConfiguration(
    configuration
  );

  return deepFreezeJsonData(
    configuration
  );
}
