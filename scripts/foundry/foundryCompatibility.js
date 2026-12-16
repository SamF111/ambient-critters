// scripts/foundry/foundryCompatibility.js

/**
 * Foundry compatibility public facade.
 *
 * Keep subsystem implementations in focused sibling modules and expose them
 * here for stable imports from the rest of the module.
 */

export {
  getSceneRect,
  isCanvasPointVisibleToCurrentUser,
  isCanvasUsable,
  isCanvasVisionUnrestrictedForCurrentUser,
  isCurrentUserGM,
  resolveSceneTokenVisionEnabled
} from "./canvasCompatibility.js";

export {
  attachCritterContainer,
  attachDebugOverlayContainer,
  createFrameTexture,
  destroyFrameTexture,
  detachCritterContainer,
  detachDebugOverlayContainer,
  resolveCanvasParentForCritterLayer,
  resolveCritterParent
} from "./displayCompatibility.js";

export {
  detectFoundryMajorVersion,
  detectLevelsModuleSupport,
  detectNativeLevelSupport,
  resolveRegionConfigClass
} from "./foundryVersionCompatibility.js";

export {
  resolveWallGeometrySource
} from "./wallDocumentCompatibility.js";

export {
  collectSceneRegionDocuments,
  isPointInsideRegionDocument,
  resolveRegionDocumentFromApplication,
  resolveRegionDocumentLike,
  resolveRegionDocumentShapes
} from "./regionDocumentCompatibility.js";

export {
  hasLevelsDocumentRangeSupport,
  isDocumentInElevationBand,
  isDocumentInElevationRange,
  resolveActiveViewedLevel,
  resolveAvailableLevelsModuleLevels,
  resolveAvailableNativeLevels,
  resolveRegionLevelMetadata,
  resolveTokenElevationBand,
  resolveWallElevationBand,
  resolveWallLevelMetadata
} from "./levelCompatibility.js";

export {
  getActorCompatibilityCapabilities,
  getActorHitPoints,
  isActorAtZeroHitPoints,
  doesActorUpdateAffectHitPoints
} from "./systems/systemActorCompatibility.js";
