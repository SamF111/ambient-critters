// scripts/foundry/foundryVersionCompatibility.js

import {
  firstFiniteNumber
} from "./compatibilityNumbers.js";

/**
 * Detect the active Foundry major version.
 *
 * This helper accepts the common v13/v14 shapes without importing Foundry
 * classes. Missing version data returns zero and lets callers fall back to the
 * Base Level provider.
 *
 * @returns {number} Foundry major version or zero.
 */
export function detectFoundryMajorVersion() {
  const releaseGeneration =
    firstFiniteNumber(
      globalThis.game?.release?.generation
    );

  if (
    Number.isInteger(
      releaseGeneration
    )
  ) {
    return releaseGeneration;
  }

  const versionText =
    String(
      globalThis.game?.version ??
        globalThis.game?.data?.version ??
        globalThis.CONFIG?.version ??
        globalThis.CONST?.FOUNDRY_VERSION ??
        ""
    );

  const majorVersion =
    Number.parseInt(
      versionText.split(
        "."
      )[0],
      10
    );

  return Number.isInteger(
    majorVersion
  )
    ? majorVersion
    : 0;
}

/**
 * Determine whether native Foundry level support may be available.
 *
 * @returns {boolean} True for Foundry v14 or later.
 */
export function detectNativeLevelSupport() {
  return detectFoundryMajorVersion() >=
    14;
}

/**
 * Determine whether the v13 Levels module appears active.
 *
 * @returns {boolean} True when the Levels module is active or globally exposed.
 */
export function detectLevelsModuleSupport() {
  if (detectFoundryMajorVersion() >= 14) {
    return false;
  }

  const modules =
    globalThis.game?.modules;

  const moduleRecord =
    typeof modules?.get === "function"
      ? modules.get(
        "levels"
      )
      : null;

  return Boolean(
    moduleRecord?.active === true ||
      globalThis.Levels ||
      globalThis.canvas?.levels
  );
}

/**
 * Resolve Foundry's RegionConfig ApplicationV2 class when available.
 *
 * Region Configuration is optional in older or reduced test environments. The
 * UI integration still registers the render hook when this class cannot be
 * found during initialisation because Foundry may expose it later in the boot
 * sequence.
 *
 * @returns {Function|null} RegionConfig class or null.
 */
export function resolveRegionConfigClass() {
  const sheets =
    globalThis.foundry
      ?.applications
      ?.sheets;

  const candidates = [
    sheets?.RegionConfig,
    sheets?.RegionSheet,
    sheets?.RegionDocumentConfig
  ];

  for (
    const candidate of
    candidates
  ) {
    if (
      typeof candidate ===
        "function"
    ) {
      return candidate;
    }
  }

  return null;
}
