// scripts/debug/debugOverlayConstants.js

import {
  MODULE_ID
} from "../module/moduleConstants.js";
export const DEBUG_OVERLAY_RUNTIME_KEY =
  "debugOverlay";

export const DEBUG_OVERLAY_CONTAINER_NAME =
  `${MODULE_ID}-debug-overlay`;

export const DEBUG_OVERLAY_SORT_LAYER =
  1000000000;

export const DEBUG_OVERLAY_LABEL_OFFSETS =
  Object.freeze({
    BLOCKING_WALL:
      -28,

    WALL_FOLLOW:
      -40,

    IGNORED_WALL:
      28,

    TRAIL_SOURCE_ENDPOINT:
      -24,

    TRAIL_SINK_ENDPOINT:
      24,

    TRAIL_INFO:
      -34,

    TRAIL_INFLUENCE:
      -30,

    TOKEN_MOVEMENT:
      -44
  });

export const DEBUG_OVERLAY_LAYER_NAMES =
  Object.freeze({
    IGNORED_WALLS:
      "ignoredWalls",

    BLOCKING_WALLS:
      "blockingWalls",

    WALL_FOLLOW_WALLS:
      "wallFollowWalls",

    TRAILS:
      "trails",

    TRAIL_INFLUENCES:
      "trailInfluences",

    RESOURCE_NODES:
      "resourceNodes",

    TOKEN_MOVEMENT:
      "tokenMovement",

    LABELS:
      "labels"
  });

export const DEBUG_OVERLAY_STYLES =
  Object.freeze({
    TRAIL_LINE: {
      colour:
        0x40c4ff,

      alpha:
        0.55,

      width:
        2
    },

    TRAIL_ENDPOINT: {
      colour:
        0x40c4ff,

      alpha:
        0.75,

      radius:
        4
    },

    TRAIL_SOURCE_ENDPOINT: {
      colour:
        0x55ffcc,

      alpha:
        0.9,

      radius:
        5
    },

    TRAIL_SINK_ENDPOINT: {
      colour:
        0xff66cc,

      alpha:
        0.9,

      radius:
        5
    },

    TRAIL_OFF_SCENE_SOURCE_ENDPOINT: {
      colour:
        0x00ff99,

      alpha:
        0.95,

      radius:
        7
    },

    TRAIL_OFF_SCENE_SINK_ENDPOINT: {
      colour:
        0xff3399,

      alpha:
        0.95,

      radius:
        7
    },

    TRAIL_POSITIVE_INFLUENCE: {
      colour:
        0x66ff99,

      alpha:
        0.65,

      radius:
        7,

      width:
        2
    },

    TRAIL_NEGATIVE_INFLUENCE: {
      colour:
        0xff3366,

      alpha:
        0.75,

      radius:
        8,

      width:
        2
    },

    TRAIL_INFLUENCE_RADIUS: {
      alpha:
        0.18,

      width:
        1
    },

    BLOCKING_WALL_LINE: {
      colour:
        0xff5555,

      alpha:
        0.8,

      width:
        3
    },

    WALL_FOLLOW_LINE: {
      colour:
        0xffaa33,

      alpha:
        0.85,

      width:
        4
    },

    IGNORED_WALL_LINE: {
      colour:
        0xb0b0b0,

      alpha:
        0.45,

      width:
        2,

      dashLength:
        12,

      gapLength:
        8
    },

    RESOURCE_NODE: {
      colour:
        0xffdd55,

      alpha:
        0.8,

      radius:
        7
    },

    TOKEN_MOVEMENT_LINE: {
      colour:
        0xffcc33,

      alpha:
        0.85,

      width:
        3
    },

    TOKEN_MOVEMENT_START: {
      colour:
        0x66aaff,

      alpha:
        0.9,

      radius:
        5
    },

    TOKEN_MOVEMENT_END: {
      colour:
        0xffcc33,

      alpha:
        0.95,

      radius:
        6
    },

    TOKEN_MOVEMENT_RADIUS: {
      colour:
        0xffcc33,

      alpha:
        0.24,

      width:
        2
    },

    LABEL_TEXT: {
      fill:
        0xffffff,

      fontSize:
        14,

      stroke:
        0x000000,

      strokeThickness:
        4,

      align:
        "center"
    },

    LABEL_BACKGROUND: {
      colour:
        0x000000,

      alpha:
        0.45,

      padding:
        8
    }
  });
