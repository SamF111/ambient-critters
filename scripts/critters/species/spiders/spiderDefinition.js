import spiderTypeData from "../../../../data/critters/spiders/type.json" with {
  type:
    "json"
};

import {
  cloneJsonData,
  deepFreezeJsonData
} from "../../../data/jsonData.js";

import {
  validateSpiderTypeConfiguration
} from "../../../data/critterDataContracts.js";

/**
 * Shared immutable configuration for every built-in spider preset.
 */
export const SPIDER_CONFIG =
  createSpiderConfiguration(
    spiderTypeData
  );

function createSpiderConfiguration(
  data
) {
  const configuration =
    cloneJsonData(
      data,
      "spider type data"
    );

  validateSpiderTypeConfiguration(
    configuration
  );

  return deepFreezeJsonData(
    configuration
  );
}
