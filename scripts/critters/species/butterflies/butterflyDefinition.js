// scripts/critters/species/butterflies/butterflyDefinition.js

import butterflyTypeData from "../../../../data/critters/butterflies/type.json" with {
  type:
    "json"
};

import {
  cloneJsonData,
  deepFreezeJsonData
} from "../../../data/jsonData.js";

import {
  validateButterflyTypeConfiguration
} from "../../../data/critterDataContracts.js";

/**
 * Shared immutable configuration for every built-in butterfly preset.
 */
export const BUTTERFLY_CONFIG =
  createButterflyConfiguration(
    butterflyTypeData
  );

function createButterflyConfiguration(
  data
) {
  const configuration =
    cloneJsonData(
      data,
      "butterfly type data"
    );

  validateButterflyTypeConfiguration(
    configuration
  );

  return deepFreezeJsonData(
    configuration
  );
}
