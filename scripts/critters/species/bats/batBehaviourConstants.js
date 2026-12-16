// Purpose: Shared bat state labels and fixed movement/perch limits.

export const FULL_ROTATION =
  Math.PI * 2;

export const BAT_WALL_COLLISION_BACKOFF_PX =
  2;

export const BAT_WALL_COLLISION_EPSILON =
  0.000001;

export const BAT_ROUTE_LOOKAHEAD_PX =
  54;

export const BAT_ROUTE_LOOKAHEAD_STEPS =
  4;

export const BAT_PERCH_LOCAL_SPACING_PX =
  96;

export const BAT_PERCH_TARGET_SELECTION_ATTEMPTS =
  12;

export const BAT_MOVEMENT_STATES =
  Object.freeze({
    PERCHED:
      "perched",

    GLIDING:
      "gliding"
  });
