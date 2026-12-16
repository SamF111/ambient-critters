// scripts/foundry/wallDocumentCompatibility.js

import {logDebug} from '../diagnostics/loggingPolicy.js';

import {
  MODULE_TITLE
} from "../module/moduleConstants.js";

import {
  normaliseOptionalFiniteNumber
} from "./compatibilityNumbers.js";

import {
  readObjectPropertySafely
} from "./documentPropertyAccess.js";

import {
  detectFoundryMajorVersion
} from "./foundryVersionCompatibility.js";

/**
 * Resolve one Foundry wall into plain wall-geometry source data.
 *
 * This is the Foundry compatibility boundary for walls. It reads Foundry's
 * WallDocument shape and returns only simple immutable values that later wall
 * snapshot, movement, and threat-occlusion code can use.
 *
 * This function deliberately does not:
 *
 * - Read Ambient Critters wall policy flags.
 * - Decide whether the module wants this wall for a Scene.
 * - Calculate collision geometry.
 * - Query the live canvas wall collection.
 * - Return or store a WallDocument.
 * - Mutate WallDocuments.
 *
 * Physical blocking is resolved only from Foundry wall movement and door data.
 * Vision blocking is resolved only from Foundry wall sight/vision and door
 * data. These are deliberately separate because invisible walls may block
 * movement without blocking sight, and ethereal walls may block sight without
 * blocking movement.
 *
 * Open doors are treated as passable for both movement and vision.
 *
 * @param {object} wallDocument - Foundry WallDocument or Wall-like placeable.
 * @returns {Readonly<object>|null} Plain wall source, or null when coordinates are unusable.
 */
export function resolveWallGeometrySource(
  wallDocument
) {
  const wall =
    resolveWallDocumentLike(
      wallDocument
    );

  if (!wall) {
    return null;
  }

  const coordinates =
    resolveWallCoordinates(
      wall
    );

  if (!coordinates) {
    return null;
  }

  const movementRestriction =
    normaliseOptionalFiniteNumber(
      readWallDocumentValue(
        wall,
        [
          "move",
          "movement",
          "movementRestriction"
        ]
      )
    );

  const sightRestriction =
    normaliseOptionalFiniteNumber(
      readWallDocumentValue(
        wall,
        [
          "sight",
          "vision",
          "sightRestriction",
          "visionRestriction"
        ]
      )
    );

  const lightRestriction =
    normaliseOptionalFiniteNumber(
      readWallDocumentValue(
        wall,
        [
          "light",
          "lightRestriction"
        ]
      )
    );

  const soundRestriction =
    normaliseOptionalFiniteNumber(
      readWallDocumentValue(
        wall,
        [
          "sound",
          "soundRestriction"
        ]
      )
    );

  const doorType =
    normaliseOptionalFiniteNumber(
      readWallDocumentValue(
        wall,
        [
          "door",
          "doorType"
        ]
      )
    );

  const doorState =
    normaliseOptionalFiniteNumber(
      readWallDocumentValue(
        wall,
        [
          "ds",
          "doorState"
        ]
      )
    );

  const isDoor =
    isWallDoorType(
      doorType
    );

  const isOpenDoor =
    isDoor &&
    isWallDoorStateOpen(
      doorState
    );

  const blocksMovement =
    wallMovementRestrictionBlocks(
      movementRestriction
    ) &&
    !isOpenDoor;

  const blocksVision =
    wallSightRestrictionBlocks(
      sightRestriction
    ) &&
    !isOpenDoor;

  return Object.freeze({
    wallId:
      resolveWallId(
        wall
      ),

    x1:
      coordinates.x1,

    y1:
      coordinates.y1,

    x2:
      coordinates.x2,

    y2:
      coordinates.y2,

    c:
      Object.freeze([
        coordinates.x1,
        coordinates.y1,
        coordinates.x2,
        coordinates.y2
      ]),

    movementRestriction,

    sightRestriction,

    visionRestriction:
      sightRestriction,

    lightRestriction,

    soundRestriction,

    doorType,

    doorState,

    isDoor,

    isOpenDoor,

    blocksMovement,

    blocksVision
  });
}

/**
 * Resolve a WallDocument-like object from a Foundry wall or document.
 *
 * @param {unknown} value - Candidate WallDocument or Wall placeable.
 * @returns {object|null} WallDocument-like object, or null.
 */
export function resolveWallDocumentLike(
  value
) {
  if (
    value?.document &&
    typeof value.document === "object"
  ) {
    return value.document;
  }

  if (
    value &&
    typeof value === "object" &&
    !Array.isArray(
      value
    )
  ) {
    return value;
  }

  return null;
}

/**
 * Resolve the stable wall identifier from several Foundry document shapes.
 *
 * @param {object} wallDocument - WallDocument-like object.
 * @returns {string} Stable wall id, or an empty string when unavailable.
 */
function resolveWallId(
  wallDocument
) {
  const candidateId =
    wallDocument.id ??
    wallDocument._id ??
    wallDocument.documentId ??
    wallDocument._source?._id ??
    wallDocument.source?._id ??
    wallDocument.data?._id ??
    "";

  return String(
    candidateId
  );
}

/**
 * Resolve one wall coordinate array from supported Foundry document shapes.
 *
 * Foundry WallDocuments commonly store endpoints as:
 *
 *     c: [x1, y1, x2, y2]
 *
 * This helper also accepts direct coordinate fallbacks so tests and future
 * version-shape changes can still pass plain data through the compatibility
 * boundary.
 *
 * @param {object} wallDocument - WallDocument-like object.
 * @returns {{x1:number,y1:number,x2:number,y2:number}|null}
 *   Finite non-zero-length coordinates, or null.
 */
function resolveWallCoordinates(
  wallDocument
) {
  const coordinateArray =
    readWallDocumentValue(
      wallDocument,
      [
        "c",
        "coords",
        "coordinates"
      ]
    );

  if (
    Array.isArray(
      coordinateArray
    ) &&
    coordinateArray.length >=
      4
  ) {
    return normaliseWallCoordinates(
      coordinateArray[0],
      coordinateArray[1],
      coordinateArray[2],
      coordinateArray[3]
    );
  }

  return normaliseWallCoordinates(
    readWallDocumentValue(
      wallDocument,
      [
        "x1"
      ]
    ),
    readWallDocumentValue(
      wallDocument,
      [
        "y1"
      ]
    ),
    readWallDocumentValue(
      wallDocument,
      [
        "x2"
      ]
    ),
    readWallDocumentValue(
      wallDocument,
      [
        "y2"
      ]
    )
  );
}

/**
 * Normalise and validate four wall endpoint coordinates.
 *
 * @param {unknown} x1 - First endpoint x coordinate.
 * @param {unknown} y1 - First endpoint y coordinate.
 * @param {unknown} x2 - Second endpoint x coordinate.
 * @param {unknown} y2 - Second endpoint y coordinate.
 * @returns {{x1:number,y1:number,x2:number,y2:number}|null}
 *   Finite non-zero-length coordinates, or null.
 */
function normaliseWallCoordinates(
  x1,
  y1,
  x2,
  y2
) {
  const coordinates =
    [
      x1,
      y1,
      x2,
      y2
    ].map(
      Number
    );

  if (
    !coordinates.every(
      Number.isFinite
    )
  ) {
    return null;
  }

  const [
    normalisedX1,
    normalisedY1,
    normalisedX2,
    normalisedY2
  ] =
    coordinates;

  if (
    normalisedX1 ===
      normalisedX2 &&
    normalisedY1 ===
      normalisedY2
  ) {
    return null;
  }

  return {
    x1:
      normalisedX1,

    y1:
      normalisedY1,

    x2:
      normalisedX2,

    y2:
      normalisedY2
  };
}

/**
 * Read a WallDocument field from direct, source, and serialised data shapes.
 *
 * Foundry documents often expose schema fields through accessors or proxies.
 * Earlier code only accepted own properties, which could miss direct getters
 * such as wall.sight or wall.move even though console access showed valid
 * values. This helper accepts both own properties and inherited/accessor
 * properties while still catching unsafe getter failures.
 *
 * @param {object} wallDocument - WallDocument-like object.
 * @param {string[]} keys - Candidate field names in priority order.
 * @returns {unknown} First present value, or undefined.
 */
function readWallDocumentValue(
  wallDocument,
  keys
) {
  const sources =
    createWallDocumentSources(
      wallDocument
    );

  for (
    const source of
    sources
  ) {
    if (
      !source ||
      typeof source !== "object"
    ) {
      continue;
    }

    for (
      const key of
      keys
    ) {
      const value =
        readObjectPropertySafely(
          source,
          key
        );

      if (
        value !==
          undefined
      ) {
        return value;
      }
    }
  }

  return readNestedWallDocumentValue(
    sources,
    keys
  );
}

/**
 * Read supported nested restriction containers used by compatibility wrappers.
 *
 * Foundry's persisted WallData remains flat (`move`, `sight`, `light`,
 * `sound`), but canvas wrappers and tests may expose the same values under a
 * restrictions object. This fallback is only used when every flat source was
 * absent.
 *
 * @param {object[]} sources - Candidate wall data sources.
 * @param {string[]} keys - Requested field aliases.
 * @returns {unknown} First nested value or undefined.
 */
function readNestedWallDocumentValue(
  sources,
  keys
) {
  const nestedContainers = [
    "restrictions",
    "restriction",
    "wallRestrictions"
  ];

  for (
    const source of
    sources
  ) {
    if (
      !source ||
      typeof source !==
        "object"
    ) {
      continue;
    }

    for (
      const containerKey of
      nestedContainers
    ) {
      const container =
        readObjectPropertySafely(
          source,
          containerKey
        );

      if (
        !container ||
        typeof container !==
          "object"
      ) {
        continue;
      }

      for (
        const key of
        keys
      ) {
        const value =
          readObjectPropertySafely(
            container,
            key
          );

        if (
          value !==
            undefined
        ) {
          return value;
        }
      }
    }
  }

  return undefined;
}

/**
 * Create the read order for WallDocument source data.
 *
 * toObject(false) is used only when available and safe. It supports document
 * implementations where direct data access is proxied differently between
 * Foundry versions.
 *
 * @param {object} wallDocument - WallDocument-like object.
 * @returns {object[]} Candidate source objects.
 */
function createWallDocumentSources(
  wallDocument
) {
  const sources =
    [
      wallDocument,
      wallDocument.document,
      wallDocument._source,
      wallDocument.source,
      wallDocument.data,
      wallDocument.system,
      wallDocument.document?._source,
      wallDocument.document?.source,
      wallDocument.document?.data
    ];

  if (
    typeof wallDocument.toObject === "function"
  ) {
    try {
      sources.push(
        wallDocument.toObject(
          false
        )
      );
    } catch (error) {
      logDebug(
        `${MODULE_TITLE} | Could not serialise a WallDocument while resolving wall compatibility data.`,
        error
      );
    }
  }

  return sources;
}

/**
 * Determine whether Foundry's movement restriction blocks ordinary movement.
 *
 * Any finite non-zero movement restriction is treated as physically blocking.
 * This avoids depending on a single Foundry version's numeric enum while still
 * recognising the NONE value when available.
 *
 * @param {number|null} movementRestriction - Foundry wall movement value.
 * @returns {boolean} True when the wall physically restricts movement.
 */
function wallMovementRestrictionBlocks(
  movementRestriction
) {
  if (
    movementRestriction === null
  ) {
    return false;
  }

  const movementTypes =
    globalThis.CONST
      ?.WALL_MOVEMENT_TYPES;

  const noneValue =
    normaliseOptionalFiniteNumber(
      movementTypes?.NONE
    );

  if (
    noneValue !== null &&
    movementRestriction === noneValue
  ) {
    return false;
  }

  return movementRestriction !==
    0;
}

/**
 * Determine whether Foundry's sight restriction blocks token perception.
 *
 * Any finite non-zero sight restriction is treated as sight-blocking. This is
 * intentionally independent from movement blocking so invisible walls and
 * ethereal walls retain their distinct meanings.
 *
 * @param {number|null} sightRestriction - Foundry wall sight value.
 * @returns {boolean} True when the wall blocks sight or vision.
 */
function wallSightRestrictionBlocks(
  sightRestriction
) {
  if (
    sightRestriction === null
  ) {
    return false;
  }

  const noneValue =
    resolveSightRestrictionNoneValue();

  if (
    noneValue !== null &&
    sightRestriction === noneValue
  ) {
    return false;
  }

  return sightRestriction !==
    0;
}

/**
 * Resolve Foundry's "no sight restriction" enum value without touching
 * deprecated v14 compatibility aliases.
 *
 * Foundry v14 replaces CONST.WALL_SENSE_TYPES with CONST.EDGE_SENSE_TYPES.
 * Reading the old WALL_SENSE_TYPES getter in v14 emits a compatibility warning,
 * so the legacy constant is only inspected on v13 and earlier.
 *
 * @returns {number|null} NONE restriction value or null when unavailable.
 */
function resolveSightRestrictionNoneValue() {
  if (
    detectFoundryMajorVersion() >=
      14
  ) {
    return (
      normaliseOptionalFiniteNumber(
        globalThis.CONST
          ?.EDGE_SENSE_TYPES
          ?.NONE
      ) ??
      normaliseOptionalFiniteNumber(
        globalThis.CONST
          ?.WALL_RESTRICTION_TYPES
          ?.NONE
      )
    );
  }

  return (
    normaliseOptionalFiniteNumber(
      globalThis.CONST
        ?.WALL_SENSE_TYPES
        ?.NONE
    ) ??
    normaliseOptionalFiniteNumber(
      globalThis.CONST
        ?.WALL_SIGHT_TYPES
        ?.NONE
    ) ??
    normaliseOptionalFiniteNumber(
      globalThis.CONST
        ?.WALL_RESTRICTION_TYPES
        ?.NONE
    )
  );
}

/**
 * Determine whether a Foundry door type represents an actual door.
 *
 * Secret doors are still doors for movement purposes. Door type NONE is not.
 *
 * @param {number|null} doorType - Foundry wall door type.
 * @returns {boolean} True when the wall has a door.
 */
function isWallDoorType(
  doorType
) {
  if (
    doorType === null
  ) {
    return false;
  }

  const doorTypes =
    globalThis.CONST
      ?.WALL_DOOR_TYPES;

  const noneValue =
    normaliseOptionalFiniteNumber(
      doorTypes?.NONE
    );

  if (
    noneValue !== null
  ) {
    return doorType !==
      noneValue;
  }

  return doorType !==
    0;
}

/**
 * Determine whether a Foundry door state represents an open door.
 *
 * @param {number|null} doorState - Foundry wall door state.
 * @returns {boolean} True when the door is open.
 */
function isWallDoorStateOpen(
  doorState
) {
  if (
    doorState === null
  ) {
    return false;
  }

  const doorStates =
    globalThis.CONST
      ?.WALL_DOOR_STATES;

  const openValue =
    normaliseOptionalFiniteNumber(
      doorStates?.OPEN
    );

  if (
    openValue !== null
  ) {
    return doorState ===
      openValue;
  }

  return doorState ===
    1;
}
