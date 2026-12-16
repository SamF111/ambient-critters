// scripts/critters/species/moths/mothDefinition.js

import mothTypeData from "../../../../data/critters/moths/type.json" with {
  type:
    "json"
};

import {
  cloneJsonData,
  deepFreezeJsonData
} from "../../../data/jsonData.js";

import {
  validateMothTypeConfiguration
} from "../../../data/critterDataContracts.js";

/**
 * Shared immutable configuration for every built-in moth preset.
 */
export const MOTH_CONFIG =
  createMothConfiguration(
    mothTypeData
  );

function createMothConfiguration(
  data
) {
  const configuration =
    cloneJsonData(
      data,
      "moth type data"
    );

  validateMothTypeConfiguration(
    configuration
  );

  return deepFreezeJsonData(
    configuration
  );
}
