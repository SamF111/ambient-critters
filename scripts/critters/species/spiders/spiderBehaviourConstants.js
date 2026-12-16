// Purpose: Define spider movement labels and fixed web/predation constants.

export const FULL_ROTATION =
  Math.PI * 2;

export const SPIDER_WEB_ARRIVAL_TOLERANCE_PX =
  1;

export const SPIDER_CONSUMED_UNTIL_FIELD_NAMES =
  Object.freeze([
    "spiderConsumedUntil",
    "predationConsumedUntil",
    "birdConsumedUntil",
    "batConsumedUntil"
  ]);

export const SPIDER_MOVEMENT_STATES =
  Object.freeze({
    WANDERING:
      "wandering",

    HUNTING:
      "hunting",

    WAITING:
      "waiting",

    FLEEING_FROM_WEB:
      "fleeing-from-web"
  });
