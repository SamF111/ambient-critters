// scripts/critters/species/ants/antDefinition.js

import antTypeData from "../../../../data/critters/ants/type.json" with {
  type:
    "json"
};

import {
  cloneJsonData,
  deepFreezeJsonData
} from "../../../data/jsonData.js";

import {
  validateAntTypeConfiguration
} from "../../../data/critterDataContracts.js";

/**
 * Shared immutable configuration for every built-in ant preset.
 *
 * Numeric tuning lives in data/critters/ants/type.json. This adapter keeps the
 * JS boundary responsible for validating and freezing the data before runtime
 * code can consume it.
 */
export const ANT_CONFIG =
  createAntConfiguration(
    antTypeData
  );

function createAntConfiguration(
  data
) {
  const plainData =
    cloneJsonData(
      data,
      "ant type data"
    );

  const candidateConfiguration = {
    ...plainData
  };

  validateAntTypeConfiguration(
    candidateConfiguration
  );

  return deepFreezeJsonData(
    candidateConfiguration
  );
}
