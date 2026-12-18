// scripts/foundry/levelCompatibility.js
// Purpose: Resolve scene levels and elevation metadata across native and module providers.

import {logDebug} from '../diagnostics/loggingPolicy.js';

import {
  BASE_CRITTER_LEVEL_ID,
  BASE_CRITTER_LEVEL_LABEL,
  CRITTER_LEVEL_PROVIDERS,
  MODULE_ID,
  MODULE_TITLE
} from "../module/moduleConstants.js";

import {
  detectLevelsModuleSupport,
  detectNativeLevelSupport
} from "./foundryVersionCompatibility.js";

import {
  resolveRegionDocumentLike
} from "./regionDocumentCompatibility.js";

import {
  resolveWallDocumentLike
} from "./wallDocumentCompatibility.js";

import {
  collectLevelOptions,
  createBaseLevelMetadata,
  createBasePointElevationBand,
  createElevationBandLevelId,
  createElevationBandTestSamples,
  firstElevationNumber,
  formatElevationBandLabel,
  freezeElevationBand,
  freezeLevelOptions,
  iterateCollectionValues,
  normaliseElevationBandCandidate,
  normaliseLevelLookupText,
  normaliseLevelOption,
  normaliseLevelProviderValue,
  normaliseOptionalString,
  readDocumentField,
  readDocumentFlag,
  readLevelIdentifierFromValue,
  resolveDocumentElevationBand,
  resolveDocumentLike,
  resolveLevelsInRangeHelper,
  resolveSceneForDocumentLike
} from "./levelSupportCompatibility.js";
/**
 * Resolve one Region's level metadata.
 *
 * Missing elevation metadata falls back to Base Level point elevation 0. This
 * mirrors other Ambient Critters compatibility helpers: policy code receives a
 * stable elevation band without mutating or depending on provider internals.
 *
 * @param {object|null} regionDocumentOrPlaceable - Region document/placeable.
 * @returns {Readonly<object>} Region level metadata.
 */
export function resolveRegionLevelMetadata(
  regionDocumentOrPlaceable
) {
  const regionDocument =
    resolveRegionDocumentLike(
      regionDocumentOrPlaceable
    );

  if (!regionDocument) {
    return createBaseLevelMetadata(
      "missing-region"
    );
  }

  const embeddedLevelValue =
    readDocumentField(
      regionDocument,
      [
        "level",
        "levels",
        "floor",
        "floorData",
        "elevationBand",
        "elevationRange",
        "range",
        "levelRange"
      ]
    );

  const explicitLevelId =
    normaliseOptionalString(
      readDocumentFlag(
        regionDocument,
        MODULE_ID,
        "levelId"
      ) ??
      readDocumentFlag(
        regionDocument,
        "levels",
        "levelId"
      ) ??
      readDocumentFlag(
        regionDocument,
        "levels",
        "id"
      ) ??
      readDocumentFlag(
        regionDocument,
        "levels",
        "name"
      ) ??
      readLevelIdentifierFromValue(
        embeddedLevelValue
      ) ??
      readDocumentField(
        regionDocument,
        [
          "levelId",
          "floorId"
        ]
      )
    );

  const provider =
    explicitLevelId
      ? (
        detectLevelsModuleSupport()
          ? CRITTER_LEVEL_PROVIDERS.LEVELS_V13
          : CRITTER_LEVEL_PROVIDERS.FOUNDRY_V14
      )
      : (
        detectNativeLevelSupport()
          ? CRITTER_LEVEL_PROVIDERS.FOUNDRY_V14
          : CRITTER_LEVEL_PROVIDERS.BASE
      );

  const providerLevel =
    explicitLevelId
      ? resolveSceneLevelOptionForDocumentLevelId({
          scene:
            resolveSceneForDocumentLike(
              regionDocument
            ),
          levelId:
            explicitLevelId,
          provider
        })
      : null;

  const explicitElevationBand =
    normaliseElevationBandCandidate(
      embeddedLevelValue
    ) ??
    resolveDocumentElevationBand(
      regionDocument
    );

  const bottom =
    firstElevationNumber(
      explicitElevationBand?.bottom,
      providerLevel?.elevationBand?.bottom,
      readDocumentFlag(
        regionDocument,
        "levels",
        "rangeBottom"
      ),
      readDocumentFlag(
        regionDocument,
        "levels",
        "bottom"
      ),
      readDocumentFlag(
        regionDocument,
        "levels",
        "elevationBottom"
      ),
      readDocumentFlag(
        regionDocument,
        "wall-height",
        "bottom"
      ),
      readDocumentFlag(
        regionDocument,
        "wallHeight",
        "bottom"
      ),
      readDocumentField(
        regionDocument,
        [
          "bottom",
          "elevationBottom",
          "rangeBottom",
          "elevation",
          "elevationMin",
          "minElevation",
          "min",
          "minimum",
          "lower"
        ]
      )
    );

  const top =
    firstElevationNumber(
      explicitElevationBand?.top,
      providerLevel?.elevationBand?.top,
      readDocumentFlag(
        regionDocument,
        "levels",
        "rangeTop"
      ),
      readDocumentFlag(
        regionDocument,
        "levels",
        "top"
      ),
      readDocumentFlag(
        regionDocument,
        "levels",
        "elevationTop"
      ),
      readDocumentFlag(
        regionDocument,
        "wall-height",
        "top"
      ),
      readDocumentFlag(
        regionDocument,
        "wallHeight",
        "top"
      ),
      readDocumentField(
        regionDocument,
        [
          "top",
          "elevationTop",
          "rangeTop",
          "elevationMax",
          "maxElevation",
          "max",
          "maximum",
          "upper"
        ]
      )
    );

  if (
    !explicitLevelId &&
    bottom === null &&
    top === null
  ) {
    return createBaseLevelMetadata(
      "base-fallback"
    );
  }

  if (
    explicitLevelId &&
    bottom === null &&
    top === null
  ) {
    return Object.freeze({
      provider,
      levelProvider:
        provider,
      levelId:
        explicitLevelId,
      levelLabel:
        providerLevel?.levelLabel ??
        explicitLevelId,
      elevationBand:
        createBasePointElevationBand(),
      levelSource:
        "unresolved-region-level"
    });
  }

  const resolvedBottom =
    bottom ??
    top ??
    0;

  const resolvedTop =
    top ??
    bottom ??
    resolvedBottom;

  const elevationBand =
    freezeElevationBand(
      resolvedBottom,
      resolvedTop
    );

  return Object.freeze({
    provider,
    levelProvider:
      provider,
    levelId:
      explicitLevelId ??
      providerLevel?.levelId ??
      createElevationBandLevelId(
        elevationBand.bottom,
        elevationBand.top
      ) ??
      BASE_CRITTER_LEVEL_ID,
    levelLabel:
      providerLevel?.levelLabel ??
      explicitLevelId ??
      formatElevationBandLabel(
        elevationBand
      ),
    elevationBand,
    levelSource:
      explicitLevelId
        ? (
            providerLevel
              ? "region-provider-level"
              : "region"
          )
        : "elevation-band"
  });
}


/**
 * Resolve native Foundry level options for one Scene.
 *
 * Base Level is always included. Unknown native shapes are ignored rather than
 * throwing because v14 level APIs may vary between test worlds and modules.
 *
 * @param {object|null} [scene=null] - Scene document or Scene-like object.
 * @returns {readonly Readonly<object>[]} Level options.
 */
export function resolveAvailableNativeLevels(
  scene = null
) {
  const resolvedScene =
    scene ??
    globalThis.canvas?.scene ??
    null;

  return freezeLevelOptions(
    collectLevelOptions(
      [resolvedScene?.levels ?? resolvedScene?._source?.levels],
      CRITTER_LEVEL_PROVIDERS.FOUNDRY_V14
    )
  );
}

/**
 * Resolve v13 Levels module level options for one Scene.
 *
 * Base Level is always included. Several historical flag shapes are inspected
 * defensively without depending on the module at import time.
 *
 * @param {object|null} [scene=null] - Scene document or Scene-like object.
 * @returns {readonly Readonly<object>[]} Level options.
 */
export function resolveAvailableLevelsModuleLevels(
  scene = null
) {
  const resolvedScene =
    scene ??
    globalThis.canvas?.scene ??
    null;

  const levelsModule =
    typeof globalThis.game?.modules?.get === "function"
      ? globalThis.game.modules.get(
        "levels"
      )
      : null;

  const levelsFromFlags =
    readDocumentFlag(
      resolvedScene,
      "levels",
      "levels"
    ) ??
    readDocumentFlag(
      resolvedScene,
      "levels",
      "sceneLevels"
    ) ??
    readDocumentFlag(
      resolvedScene,
      "levels",
      "scene-levels"
    ) ??
    readDocumentFlag(
      resolvedScene,
      "levels",
      "levelData"
    ) ??
    readDocumentFlag(
      resolvedScene,
      "levels",
      "level-data"
    );

  return freezeLevelOptions(
    collectLevelOptions(
      [
        levelsFromFlags,
        resolvedScene?.levels,
        resolvedScene?.regions,
        resolvedScene?._source?.levels,
        resolvedScene?._source?.regions,
        resolvedScene?.flags?.levels,
        resolvedScene?.flags?.levels?.levels,
        resolvedScene?.flags?.levels?.sceneLevels,
        resolvedScene?.flags?.levels?.scenelevels,
        resolvedScene?.flags?.levels?.scene_levels,
        resolvedScene?.flags?.levels?.levelData,
        resolvedScene?.flags?.levels?.level_data,
        globalThis.canvas?.levels,
        globalThis.canvas?.levels?.levels,
        globalThis.canvas?.levels?.sceneLevels,
        globalThis.Levels,
        globalThis.Levels?.levels,
        globalThis.Levels?.sceneLevels,
        globalThis.CONFIG?.Levels?.levels,
        globalThis.CONFIG?.Levels?.sceneLevels,
        levelsModule?.api?.levels,
        levelsModule?.api?.sceneLevels,
        levelsModule?.API?.levels,
        levelsModule?.API?.sceneLevels,
        deriveLevelOptionsFromSceneDocuments(
          resolvedScene,
          CRITTER_LEVEL_PROVIDERS.LEVELS_V13
        )
      ],
      CRITTER_LEVEL_PROVIDERS.LEVELS_V13
    )
  );
}

/**
 * Resolve the actively viewed level when a provider exposes one.
 *
 * @param {object|null} [scene=null] - Scene document or Scene-like object.
 * @returns {Readonly<object>|null} Active viewed level or null.
 */
export function resolveActiveViewedLevel(
  scene = null
) {
  const resolvedScene =
    scene ??
    globalThis.canvas?.scene ??
    null;

  // Native v14 levels belong to the viewed Scene; never borrow another Scene's level.
  if (detectNativeLevelSupport() && (
    resolvedScene === globalThis.canvas?.scene ||
    (resolvedScene?.id && resolvedScene.id === globalThis.canvas?.scene?.id)
  )) {
    const nativeLevel = normaliseLevelOption(
      globalThis.canvas?.level,
      CRITTER_LEVEL_PROVIDERS.FOUNDRY_V14
    );
    if (nativeLevel) return nativeLevel;
  }

  const candidates = [
    globalThis.canvas?.levels?.currentLevel,
    globalThis.canvas?.levels?.activeLevel,
    globalThis.Levels?.currentLevel,
    globalThis.Levels?.activeLevel,
    resolvedScene?.activeLevel,
    resolvedScene?.viewedLevel
  ];

  for (const candidate of candidates) {
    const option =
      normaliseLevelOption(
        candidate,
        null
      );

    if (option) {
      return option;
    }
  }

  const controlledLevel = resolveActiveViewedLevelFromControlledToken();
  if (controlledLevel) return controlledLevel;

  const levelsUi = globalThis.CONFIG?.Levels?.UI;
  if (detectLevelsModuleSupport() && levelsUi?.rangeEnabled &&
    (resolvedScene === globalThis.canvas?.scene || resolvedScene?.id === globalThis.canvas?.scene?.id)) {
    const [bottom, top, name] = Array.isArray(levelsUi.range) ? levelsUi.range : [];
    const bandId = createElevationBandLevelId(bottom, top);
    if (bandId) return normaliseLevelOption({id: bandId, name, bottom, top}, CRITTER_LEVEL_PROVIDERS.LEVELS_V13);
  }

  return null;
}

/**
 * Resolve a viewed-elevation anchor from the currently controlled token.
 *
 * Some v13 Levels releases do not expose a stable global "current level"
 * object, but the viewed elevation during play is still represented by the
 * token the GM/player is controlling. This fallback only identifies the
 * viewer's elevation anchor. Render visibility may still allow lower
 * elevations so transparent/overhead tiles can reveal content below. Physical
 * interaction is resolved separately by direct token-vs-critter range checks.
 *
 * @returns {Readonly<object>|null} Controlled-token viewed-elevation anchor or null.
 */
function resolveActiveViewedLevelFromControlledToken() {
  const controlledTokens =
    collectControlledTokens();

  for (const token of controlledTokens) {
    const level =
      createViewedLevelFromToken(
        token
      );

    if (level) {
      return level;
    }
  }

  return null;
}

/** @returns {object[]} Controlled canvas tokens. */
function collectControlledTokens() {
  const controlled =
    globalThis.canvas?.tokens?.controlled;

  if (
    Array.isArray(
      controlled
    )
  ) {
    return controlled.filter(
      Boolean
    );
  }

  if (
    controlled &&
    typeof controlled.values === "function"
  ) {
    try {
      return Array.from(
        controlled.values()
      ).filter(
        Boolean
      );
    } catch (error) {
      logDebug(
        `${MODULE_TITLE} | Could not inspect controlled tokens while resolving active viewed level.`,
        error
      );
    }
  }

  return [];
}

/**
 * Create a viewed-level descriptor from one controlled token.
 *
 * @param {object|null} token - Token placeable or TokenDocument.
 * @returns {Readonly<object>|null} Level descriptor or null.
 */
function createViewedLevelFromToken(
  token
) {
  const document =
    resolveDocumentLike(
      token
    );

  if (!document) {
    return null;
  }

  const band =
    resolveTokenElevationBand(
      document
    );

  const bottom =
    Number(
      band?.bottom
    );

  const top =
    Number(
      band?.top
    );

  if (
    !Number.isFinite(
      bottom
    ) ||
    !Number.isFinite(
      top
    )
  ) {
    return null;
  }

  const elevationBand =
    freezeElevationBand(
      bottom,
      top
    );

  const provider =
    detectLevelsModuleSupport()
      ? CRITTER_LEVEL_PROVIDERS.LEVELS_V13
      : (
        detectNativeLevelSupport()
          ? CRITTER_LEVEL_PROVIDERS.FOUNDRY_V14
          : CRITTER_LEVEL_PROVIDERS.BASE
      );

  const levelId =
    elevationBand.bottom === elevationBand.top
      ? `elevation:${String(elevationBand.bottom)}`
      : `${String(elevationBand.bottom)}:${String(elevationBand.top)}`;

  return Object.freeze({
    provider,
    levelProvider:
      provider,
    levelId,
    levelLabel:
      formatElevationBandLabel(
        elevationBand
      ),
    elevationBand,
    levelSource:
      "controlled-token"
  });
}

/**
 * Resolve one token's elevation band.
 *
 * Missing elevation data falls back to point elevation 0. Token interaction
 * checks must fail closed to the Base elevation rather than becoming compatible
 * with every level.
 *
 * @param {object|null} tokenDocumentOrToken - TokenDocument or Token placeable.
 * @returns {Readonly<{bottom:number,top:number}>} Elevation band.
 */
export function resolveTokenElevationBand(
  tokenDocumentOrToken
) {
  const token =
    resolveDocumentLike(
      tokenDocumentOrToken
    );

  if (!token) {
    return createBasePointElevationBand();
  }

  const bottom =
    firstElevationNumber(
      token.elevation,
      token._source?.elevation,
      token.data?.elevation,
      token.document?.elevation,
      readDocumentFlag(
        token,
        "levels",
        "rangeBottom"
      ),
      readDocumentFlag(
        token,
        "levels",
        "bottom"
      ),
      readDocumentField(
        token,
        [
          "rangeBottom",
          "elevationBottom",
          "bottom"
        ]
      )
    );

  if (bottom === null) {
    return createBasePointElevationBand();
  }

  const top =
    firstElevationNumber(
      token.elevationTop,
      token.heightElevation,
      token._source?.elevationTop,
      token.data?.elevationTop,
      readDocumentFlag(
        token,
        "levels",
        "rangeTop"
      ),
      readDocumentFlag(
        token,
        "levels",
        "top"
      ),
      readDocumentField(
        token,
        [
          "rangeTop",
          "elevationTop",
          "top"
        ]
      )
    ) ??
    bottom;

  return freezeElevationBand(
    bottom,
    top
  );
}

/**
 * Return whether the active Levels API can test document elevation ranges.
 *
 * @returns {boolean} True when CONFIG.Levels.helpers.inRange is available.
 */
export function hasLevelsDocumentRangeSupport() {
  return Boolean(
    resolveLevelsInRangeHelper()
  );
}

/**
 * Test whether a document occupies one elevation.
 *
 * The v13 Levels module owns the authoritative answer for document ranges. In
 * Foundry v14 this helper still tolerates a compatible CONFIG.Levels bridge when
 * present, but otherwise returns null so callers may fall back to plain band
 * overlap.
 *
 * @param {object|null} documentOrPlaceable - Document or placeable with document.
 * @param {unknown} elevation - Elevation to test.
 * @returns {boolean|null} Boolean when a provider answered, or null.
 */
export function isDocumentInElevationRange(
  documentOrPlaceable,
  elevation
) {
  const document =
    resolveDocumentLike(
      documentOrPlaceable
    );

  const elevationValue =
    firstElevationNumber(
      elevation
    );

  if (
    !document ||
    elevationValue === null
  ) {
    return null;
  }

  const inRange =
    resolveLevelsInRangeHelper();

  if (!inRange) {
    return null;
  }

  try {
    return inRange(
      document,
      elevationValue
    ) === true;
  } catch (error) {
    logDebug(
      `${MODULE_TITLE} | Levels range test failed for elevation ${String(elevationValue)}.`,
      error
    );

    return null;
  }
}

/**
 * Test whether a document occupies any sampled point in an elevation band.
 *
 * Ambient Critters are currently point-like for level interactions, so the
 * common path is a single bottom/top value. A finite band checks bottom, top,
 * and midpoint as a defensive future-ready approximation when the Levels API
 * only exposes point-in-document testing.
 *
 * @param {object|null} documentOrPlaceable - Document or placeable.
 * @param {object|null} elevationBand - Elevation band to test.
 * @returns {boolean|null} Boolean when a provider answered, or null.
 */
export function isDocumentInElevationBand(
  documentOrPlaceable,
  elevationBand
) {
  const document =
    resolveDocumentLike(
      documentOrPlaceable
    );

  if (!document) {
    return null;
  }

  if (!resolveLevelsInRangeHelper()) {
    return null;
  }

  const samples =
    createElevationBandTestSamples(
      elevationBand
    );

  if (
    samples.length ===
      0
  ) {
    return null;
  }

  for (
    const sample of
    samples
  ) {
    const result =
      isDocumentInElevationRange(
        document,
        sample
      );

    if (result === true) {
      return true;
    }

    if (result === null) {
      return null;
    }
  }

  return false;
}

/**
 * Resolve one wall's elevation band.
 *
 * @param {object|null} wallDocumentOrWall - WallDocument or Wall placeable.
 * @returns {Readonly<{bottom:number,top:number}>} Elevation band.
 */
export function resolveWallElevationBand(
  wallDocumentOrWall
) {
  return resolveWallLevelMetadata(
    wallDocumentOrWall
  ).elevationBand;
}

/**
 * Resolve one wall's level metadata.
 *
 * This reads Foundry/Levels-shaped data only. Ambient Critters level
 * decisions are made later by levelAwareness.js.
 *
 * @param {object|null} wallDocumentOrWall - WallDocument or Wall placeable.
 * @returns {Readonly<object>} Wall level metadata.
 */
export function resolveWallLevelMetadata(
  wallDocumentOrWall
) {
  const wall =
    resolveWallDocumentLike(
      wallDocumentOrWall
    );

  if (!wall) {
    return createBaseLevelMetadata(
      "missing-wall"
    );
  }

  const explicitLevelId =
    normaliseOptionalString(
      readDocumentFlag(
        wall,
        MODULE_ID,
        "levelId"
      ) ??
      readDocumentFlag(
        wall,
        "levels",
        "levelId"
      ) ??
      readDocumentField(
        wall,
        [
          "levelId",
          "level",
          "floorId"
        ]
      )
    );

  const bottom =
    firstElevationNumber(
      readDocumentFlag(
        wall,
        "levels",
        "rangeBottom"
      ),
      readDocumentFlag(
        wall,
        "levels",
        "bottom"
      ),
      readDocumentField(
        wall,
        [
          "bottom",
          "elevationBottom",
          "rangeBottom",
          "elevation"
        ]
      )
    );

  const top =
    firstElevationNumber(
      readDocumentFlag(
        wall,
        "levels",
        "rangeTop"
      ),
      readDocumentFlag(
        wall,
        "levels",
        "top"
      ),
      readDocumentField(
        wall,
        [
          "top",
          "elevationTop",
          "rangeTop"
        ]
      )
    );

  if (
    !explicitLevelId &&
    bottom === null &&
    top === null
  ) {
    return createBaseLevelMetadata(
      "base-fallback"
    );
  }

  const resolvedBottom =
    bottom ??
    0;

  const resolvedTop =
    top ??
    bottom ??
    resolvedBottom;

  const provider =
    explicitLevelId
      ? (
        detectLevelsModuleSupport()
          ? CRITTER_LEVEL_PROVIDERS.LEVELS_V13
          : CRITTER_LEVEL_PROVIDERS.FOUNDRY_V14
      )
      : CRITTER_LEVEL_PROVIDERS.BASE;

  const levelId =
    explicitLevelId ??
    BASE_CRITTER_LEVEL_ID;

  return Object.freeze({
    provider,
    levelProvider:
      provider,
    levelId,
    levelLabel:
      explicitLevelId ??
      BASE_CRITTER_LEVEL_LABEL,
    elevationBand:
      freezeElevationBand(
        resolvedBottom,
        resolvedTop
      ),
    levelSource:
      explicitLevelId
        ? "wall"
        : "elevation-band"
  });
}

/**
 * Derive coarse level options from Scene-owned documents.
 *
 * Some Levels-module versions expose the selected level UI without exposing a
 * stable public collection of named levels. In that case the Scene still tends
 * to contain tiles, regions, walls, or tokens with level/elevation metadata.
 * These inferred options keep Scene Configuration useful while provider-owned
 * APIs remain optional.
 *
 * @param {object|null} scene - Scene document or Scene-like object.
 * @param {string} provider - Provider assigned to inferred levels.
 * @returns {object[]} Derived level option objects.
 */
function deriveLevelOptionsFromSceneDocuments(
  scene,
  provider
) {
  const resolvedScene =
    scene ??
    globalThis.canvas?.scene ??
    null;

  const candidates =
    [
      resolvedScene?.regions,
      resolvedScene?.tiles,
      resolvedScene?.walls,
      resolvedScene?.tokens,
      resolvedScene?._source?.regions,
      resolvedScene?._source?.tiles,
      resolvedScene?._source?.walls,
      resolvedScene?._source?.tokens,
      globalThis.canvas?.regions?.placeables,
      globalThis.canvas?.tiles?.placeables,
      globalThis.canvas?.walls?.placeables,
      globalThis.canvas?.tokens?.placeables
    ];

  const byId =
    new Map();

  for (
    const collection of
    candidates
  ) {
    for (
      const candidate of
      iterateCollectionValues(
        collection
      )
    ) {
      const option =
        createLevelOptionFromDocumentMetadata(
          candidate,
          provider
        );

      if (!option) {
        continue;
      }

      const key =
        `${option.provider}:${option.levelId}`;

      if (
        !byId.has(
          key
        )
      ) {
        byId.set(
          key,
          option
        );
      }
    }
  }

  return Array.from(
    byId.values()
  );
}

/**
 * Create one inferred level option from document metadata.
 *
 * @param {unknown} candidate - Candidate document or placeable.
 * @param {string} provider - Level provider.
 * @returns {Readonly<object>|null} Derived option or null.
 */
function createLevelOptionFromDocumentMetadata(
  candidate,
  provider
) {
  const document =
    resolveDocumentLike(
      candidate
    );

  if (!document) {
    return null;
  }

  const embeddedLevel =
    readDocumentField(
      document,
      [
        "level",
        "levels",
        "elevationBand"
      ]
    );

  const directOption =
    normaliseLevelOption(
      embeddedLevel,
      provider
    );

  if (
    directOption &&
    directOption.levelId !== BASE_CRITTER_LEVEL_ID
  ) {
    return directOption;
  }

  const bottom =
    firstElevationNumber(
      readDocumentFlag(
        document,
        "levels",
        "rangeBottom"
      ),
      readDocumentFlag(
        document,
        "levels",
        "bottom"
      ),
      readDocumentFlag(
        document,
        "levels",
        "elevationBottom"
      ),
      readDocumentFlag(
        document,
        "wall-height",
        "bottom"
      ),
      readDocumentFlag(
        document,
        "wallHeight",
        "bottom"
      ),
      readDocumentField(
        document,
        [
          "rangeBottom",
          "bottom",
          "elevationBottom",
          "elevation",
          "elevationMin",
          "minElevation"
        ]
      )
    );

  const top =
    firstElevationNumber(
      readDocumentFlag(
        document,
        "levels",
        "rangeTop"
      ),
      readDocumentFlag(
        document,
        "levels",
        "top"
      ),
      readDocumentFlag(
        document,
        "levels",
        "elevationTop"
      ),
      readDocumentFlag(
        document,
        "wall-height",
        "top"
      ),
      readDocumentFlag(
        document,
        "wallHeight",
        "top"
      ),
      readDocumentField(
        document,
        [
          "rangeTop",
          "top",
          "elevationTop",
          "elevationMax",
          "maxElevation"
        ]
      )
    );

  if (
    bottom === null &&
    top === null
  ) {
    return null;
  }

  const normalisedBottom =
    bottom ??
    top ??
    0;

  const normalisedTop =
    top ??
    bottom ??
    normalisedBottom;

  const band =
    freezeElevationBand(
      normalisedBottom,
      normalisedTop
    );

  const levelId =
    normaliseOptionalString(
      readDocumentFlag(
        document,
        "levels",
        "levelId"
      )
    ) ??
    normaliseOptionalString(
      readDocumentFlag(
        document,
        "levels",
        "id"
      )
    ) ??
    `${band.bottom}:${band.top}`;

  const explicitLabel =
    normaliseOptionalString(
      readDocumentFlag(
        document,
        "levels",
        "levelName"
      )
    ) ??
    normaliseOptionalString(
      readDocumentFlag(
        document,
        "levels",
        "label"
      )
    ) ??
    normaliseOptionalString(
      readDocumentFlag(
        document,
        "levels",
        "name"
      )
    );

  return Object.freeze({
    provider:
      normaliseLevelProviderValue(
        provider
      ),
    levelProvider:
      normaliseLevelProviderValue(
        provider
      ),
    levelId,
    levelLabel:
      explicitLabel ??
      formatElevationBandLabel(
        band
      ),
    elevationBand:
      band,
    levelSource:
      "derived-scene-document"
  });
}

/**
 * Resolve a provider level option by id or display label.
 *
 * @param {object} options - Level lookup options.
 * @returns {Readonly<object>|null} Matching level option or null.
 */
function resolveSceneLevelOptionForDocumentLevelId({
  scene,
  levelId,
  provider
}) {
  const lookupId =
    normaliseLevelLookupText(
      levelId
    );

  if (!lookupId) {
    return null;
  }

  const levels =
    provider === CRITTER_LEVEL_PROVIDERS.LEVELS_V13
      ? resolveAvailableLevelsModuleLevels(
          scene
        )
      : provider === CRITTER_LEVEL_PROVIDERS.FOUNDRY_V14
        ? resolveAvailableNativeLevels(
            scene
          )
        : [];

  for (const level of levels) {
    const candidates = [
      level?.levelId,
      level?.id,
      level?.levelLabel,
      level?.label,
      level?.name
    ];

    if (
      candidates.some(
        (candidate) =>
          normaliseLevelLookupText(
            candidate
          ) === lookupId
      )
    ) {
      return level;
    }
  }

  return null;
}
