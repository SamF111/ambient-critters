// scripts/critters/species/birds/birdDefinition.js

import birdTypeData from "../../../../data/critters/birds/type.json" with {
  type:
    "json"
};

import {
  cloneJsonData,
  deepFreezeJsonData
} from "../../../data/jsonData.js";

import {
  validateBirdTypeConfiguration
} from "../../../data/critterDataContracts.js";

/**
 * Shared immutable configuration for every built-in small-bird subset.
 */
export const BIRD_CONFIG =
  createBirdConfiguration(
    birdTypeData
  );

function createBirdConfiguration(
  data
) {
  const configuration =
    cloneJsonData(
      data,
      "bird type data"
    );

  validateBirdTypeConfiguration(
    configuration
  );

  return deepFreezeJsonData(
    configuration
  );
}
