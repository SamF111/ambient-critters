// scripts/critters/species/ants/antConstants.js

export const DEFAULT_WANDER_DURATION_RANGE_MS =
  Object.freeze([
    3000,
    12000
  ]);

export const DEFAULT_TRAIL_SEEK_DURATION_RANGE_MS =
  Object.freeze([
    2000,
    6000
  ]);

export const DEFAULT_TRAIL_DURATION_RANGE_MS =
  Object.freeze([
    15000,
    45000
  ]);

export const DEFAULT_TRAIL_EXIT_DURATION_RANGE_MS =
  Object.freeze([
    500,
    1500
  ]);

export const DEFAULT_TRAIL_OFFSET_RANGE_PX =
  Object.freeze([
    -3,
    3
  ]);

export const DEFAULT_TRAIL_JOIN_DISTANCE_PX = 12;
export const DEFAULT_TRAIL_SEARCH_DISTANCE_PX = 400;
export const DEFAULT_TRAIL_SEEK_TURN_RATE = 4;
export const DEFAULT_TRAIL_FOLLOW_TURN_RATE = 10;
export const DEFAULT_TRAIL_FOLLOW_SPEED_MULTIPLIER = 1;
export const DEFAULT_TRAIL_EXIT_ANGLE_RANGE = Math.PI / 3;

/**
 * Duration of the eased transition from free movement onto a trail.
 *
 * The trail target continues moving during this transition, allowing the ant
 * to merge naturally into the route rather than snapping to one fixed point.
 */
export const DEFAULT_TRAIL_BLEND_DURATION_MS = 1650;

export const DEFAULT_WALL_FOLLOW_DURATION_RANGE_MS =
  Object.freeze([
    650,
    2200
  ]);

export const DEFAULT_WALL_FOLLOW_OFFSET_PX = 4;
export const DEFAULT_WALL_FOLLOW_TURN_RATE = 12;
export const DEFAULT_WALL_FOLLOW_LOST_WALL_GRACE_MS = 300;
export const DEFAULT_WALL_FOLLOW_DIRECTION_LOCK_MS = 450;

export const DEFAULT_WALL_JUNCTION_DISTANCE_PX = 12;
export const DEFAULT_WALL_JUNCTION_COLLISION_WINDOW_MS = 500;
export const DEFAULT_WALL_JUNCTION_CONTACT_DISTANCE_PX = 12;

export const DEFAULT_WALL_JUNCTION_ESCAPE_DURATION_RANGE_MS =
  Object.freeze([
    300,
    900
  ]);

export const DEFAULT_WALL_JUNCTION_ESCAPE_SPEED_MULTIPLIER = 0.85;
export const DEFAULT_WALL_JUNCTION_ESCAPE_ANGLE_RANGE = Math.PI / 8;
export const DEFAULT_WALL_JUNCTION_RECONTACT_COOLDOWN_MS = 700;

/**
 * Generic ecology food-node steering used while ants are freely wandering.
 *
 * The value is intentionally much lower than trail-seeking turn rates. Food
 * should bias ambient wandering rather than snap every ant into a direct homing
 * missile. The node's own radius and strength still decide how far and how
 * strongly the food patch is felt.
 */
export const DEFAULT_FOOD_NODE_WANDER_TURN_RATE = 1.15;

/**
 * Ignore tiny ecology scores so weak edge-of-radius food nodes do not create
 * visible heading jitter.
 */
export const DEFAULT_FOOD_NODE_WANDER_MINIMUM_SCORE = 0.025;

/**
 * Fallback influence radius used only for malformed legacy food nodes.
 */
export const DEFAULT_FOOD_NODE_WANDER_RADIUS_PX = 240;

/**
 * Fallback distance at which wandering ants visibly slow and loiter around a
 * food node. Natural food sources normally carry their own depletion radius,
 * so this value is used only for legacy/manual nodes that do not expose one.
 */
export const DEFAULT_FOOD_NODE_FEEDING_RADIUS_PX = 48;

/**
 * Movement multiplier while an ant is inside a food node's feeding radius.
 * This creates a visible feeding/loiter moment without adding a new hard state
 * to the ant state machine.
 */
export const DEFAULT_FOOD_NODE_FEEDING_SPEED_MULTIPLIER = 0.18;

/**
 * Turn rate used while an ant is close enough to feed. A little local turning
 * makes the ant look alive without making it orbit the food source too fast.
 */
export const DEFAULT_FOOD_NODE_FEEDING_TURN_RATE = 2.4;

/**
 * Small deterministic angular wobble applied while feeding.
 */
export const DEFAULT_FOOD_NODE_FEEDING_TURN_JITTER_RADIANS = Math.PI / 5;

export const MINIMUM_SPEED_PX_PER_SECOND = 1;
