import fireflyTypeData from "../../../../data/critters/fireflies/type.json" with {
  type:
    "json"
};

import {
  cloneJsonData,
  deepFreezeJsonData
} from "../../../data/jsonData.js";

import {
  validateFireflyTypeConfiguration
} from "../../../data/critterDataContracts.js";

/**
 * Shared immutable configuration for every built-in firefly preset.
 */
export const FIREFLY_CONFIG =
  createFireflyConfiguration(
    fireflyTypeData
  );

function createFireflyConfiguration(
  data
) {
  const configuration =
    cloneJsonData(
      data,
      "firefly type data"
    );

  validateFireflyTypeConfiguration(
    configuration
  );

  return deepFreezeJsonData(
    configuration
  );
}
