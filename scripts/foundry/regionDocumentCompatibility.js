// scripts/foundry/regionDocumentCompatibility.js

import {
  iterateCollectionValues,
  normaliseOptionalString,
  safeToObject
} from "./levelSupportCompatibility.js";

import {
  isPointInsideResolvedRegionDocument,
  resolveRegionShapeRecords
} from "./regionContainmentCompatibility.js";

/**
 * Resolve a Region document from a Region document, Region placeable, or
 * Region Configuration application.
 *
 * This is a Foundry compatibility boundary. Callers receive a document-like
 * object or null and should not depend on a particular Foundry version's
 * application shape.
 *
 * @param {unknown} value - Candidate Region, placeable, or application.
 * @returns {object|null} Region document-like object or null.
 */
export function resolveRegionDocumentLike(
  value
) {
  if (
    !value ||
    typeof value !==
      "object"
  ) {
    return null;
  }

  const candidates = [
    value?.document,
    value?.object,
    value?.region,
    value?.options?.document,
    value?.options?.object,
    value
  ];

  for (
    const candidate of
    candidates
  ) {
    const document =
      candidate?.document &&
      typeof candidate.document === "object"
        ? candidate.document
        : candidate;

    if (
      isRegionDocumentLike(
        document
      )
    ) {
      return document;
    }
  }

  return null;
}

/**
 * Resolve the Region document configured by one RegionConfig application.
 *
 * @param {object|null} application - RegionConfig application instance.
 * @returns {object|null} Region document-like object or null.
 */
export function resolveRegionDocumentFromApplication(
  application
) {
  return resolveRegionDocumentLike(
    application
  );
}

/**
 * Collect Region documents belonging to one Scene.
 *
 * Foundry v13 and v14 expose Scene embedded Regions through slightly different
 * collection shapes. This helper returns document-like objects only and leaves
 * all Ambient Critters policy decisions to spatial services.
 *
 * @param {object|null} [scene=null] - Scene document or Scene-like object.
 * @returns {readonly object[]} Region document-like objects.
 */
export function collectSceneRegionDocuments(
  scene = null
) {
  const resolvedScene =
    scene ??
    globalThis.canvas?.scene ??
    null;

  const serialisedScene =
    safeToObject(
      resolvedScene
    );

  const sources = [
    resolvedScene?.regions,
    resolvedScene?._source?.regions,
    resolvedScene?.data?.regions,
    serialisedScene?.regions,
    globalThis.canvas?.scene === resolvedScene
      ? globalThis.canvas?.regions?.placeables
      : null,
    globalThis.canvas?.scene === resolvedScene
      ? globalThis.canvas?.regions?.children
      : null
  ];

  const byId =
    new Map();

  for (
    const source of
    sources
  ) {
    for (
      const candidate of
      iterateCollectionValues(
        source
      )
    ) {
      const regionDocument =
        resolveRegionDocumentLike(
          candidate
        );

      if (!regionDocument) {
        continue;
      }

      const key =
        normaliseOptionalString(
          regionDocument.id ??
          regionDocument._id ??
          regionDocument.documentId ??
          regionDocument._source?._id
        ) ??
        `region-${byId.size}`;

      if (
        !byId.has(
          key
        )
      ) {
        byId.set(
          key,
          regionDocument
        );
      }
    }
  }

  return Object.freeze(
    Array.from(
      byId.values()
    )
  );
}

/**
 * Resolve shape records from one Region document or Region placeable.
 *
 * @param {object|null} regionDocumentOrPlaceable - Region document/placeable.
 * @returns {readonly Readonly<object>[]} Plain shape records.
 */
export function resolveRegionDocumentShapes(
  regionDocumentOrPlaceable
) {
  return resolveRegionShapeRecords(
    resolveRegionDocumentLike(
      regionDocumentOrPlaceable
    )
  );
}

/**
 * Test whether one world-space point is inside a Region document.
 *
 * @param {object|null} regionDocumentOrPlaceable - Region document/placeable.
 * @param {number} x - World-space x coordinate.
 * @param {number} y - World-space y coordinate.
 * @param {object|number|null} [options=null] - Optional elevation or options.
 * @returns {boolean} True when the point is inside the Region.
 */
export function isPointInsideRegionDocument(
  regionDocumentOrPlaceable,
  x,
  y,
  options = null
) {
  return isPointInsideResolvedRegionDocument(
    resolveRegionDocumentLike(
      regionDocumentOrPlaceable
    ),
    x,
    y,
    options
  );
}

/**
 * Determine whether one document-like object is a Foundry Region document.
 *
 * @param {unknown} value - Candidate document.
 * @returns {boolean} True when the value looks like a Region document.
 */
function isRegionDocumentLike(
  value
) {
  if (
    !value ||
    typeof value !==
      "object" ||
    Array.isArray(
      value
    )
  ) {
    return false;
  }

  const documentName =
    String(
      value.documentName ??
        value.constructor?.documentName ??
        value.constructor?.name ??
        ""
    );

  if (
    documentName === "Region" ||
    documentName === "RegionDocument"
  ) {
    return true;
  }

  return Boolean(
    typeof value.getFlag === "function" &&
      (
        value.shapes !== undefined ||
        value._source?.shapes !== undefined ||
        value.behaviors !== undefined ||
        value._source?.behaviors !== undefined ||
        value.name !== undefined ||
        value._source?.name !== undefined
      )
  );
}
