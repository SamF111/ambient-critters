/**
 * Population-lifetime cache for immutable or read-only derived resources.
 *
 * Species may still use the per-fixed-step speciesFrameCache as an L1 cache.
 * This service is the longer-lived L2 cache owned by PopulationServices.
 */
export class PopulationResourceCacheService {
  constructor(
    options = {}
  ) {
    this.entries =
      new Map();

    this.now =
      typeof options?.now ===
        "function"
        ? options.now
        : () => Date.now();

    this.hitCount =
      0;

    this.missCount =
      0;

    this.buildCount =
      0;

    this.evictionCount =
      0;

    Object.seal(
      this
    );
  }

  /**
   * Return a cached resource, rebuilding it when its revision or maximum age
   * no longer matches.
   *
   * @param {object} options - Cache request.
   * @param {string} options.resourceId - Stable resource identifier.
   * @param {string|number|null} [options.variantKey=null] - Variant key.
   * @param {string|number|null} [options.revision=null] - Source revision.
   * @param {number} [options.maximumAgeMs=Infinity] - Maximum cache age.
   * @param {number|null} [options.currentTime=null] - Caller clock value.
   * @param {Function} options.build - Resource builder.
   * @returns {*} Cached or rebuilt value.
   */
  getOrBuild(
    options = {}
  ) {
    const resourceId =
      requireCacheIdentifier(
        options.resourceId,
        "resourceId"
      );

    if (
      typeof options.build !==
        "function"
    ) {
      throw new TypeError(
        "Ambient Critters | Population resource cache requires a build function."
      );
    }

    const variantKey =
      normaliseCachePart(
        options.variantKey
      );

    const revision =
      normaliseCachePart(
        options.revision
      );

    const maximumAgeMs =
      normaliseMaximumAge(
        options.maximumAgeMs
      );

    const currentTime =
      resolveCurrentTime(
        options.currentTime,
        this.now
      );

    const key =
      createCacheKey(
        resourceId,
        variantKey
      );

    const entry =
      this.entries.get(
        key
      );

    if (
      entry &&
      entry.revision ===
        revision &&
      (
        maximumAgeMs ===
          Infinity ||
        currentTime -
          entry.builtAt <
          maximumAgeMs
      )
    ) {
      this.hitCount +=
        1;

      return entry.value;
    }

    this.missCount +=
      1;

    const value =
      options.build();

    this.buildCount +=
      1;

    if (entry) {
      this.evictionCount +=
        1;
    }

    this.entries.set(
      key,
      {
        resourceId,
        variantKey,
        revision,
        builtAt:
          currentTime,
        value
      }
    );

    return value;
  }

  /**
   * Remove one cached resource variant.
   *
   * @param {string} resourceId - Resource identifier.
   * @param {string|number|null} [variantKey=null] - Variant key.
   * @returns {boolean} True when an entry was removed.
   */
  delete(
    resourceId,
    variantKey = null
  ) {
    const removed =
      this.entries.delete(
        createCacheKey(
          requireCacheIdentifier(
            resourceId,
            "resourceId"
          ),
          normaliseCachePart(
            variantKey
          )
        )
      );

    if (removed) {
      this.evictionCount +=
        1;
    }

    return removed;
  }

  /**
   * Remove all cached resources.
   */
  clear() {
    this.evictionCount +=
      this.entries.size;

    this.entries.clear();
  }

  /**
   * Return compact service diagnostics.
   *
   * @returns {Readonly<object>} Diagnostic snapshot.
   */
  getDiagnostics() {
    return Object.freeze({
      entryCount:
        this.entries.size,
      hitCount:
        this.hitCount,
      missCount:
        this.missCount,
      buildCount:
        this.buildCount,
      evictionCount:
        this.evictionCount
    });
  }
}

function createCacheKey(
  resourceId,
  variantKey
) {
  return JSON.stringify([
    resourceId,
    variantKey
  ]);
}

function requireCacheIdentifier(
  value,
  label
) {
  const text =
    value ===
      null ||
    value ===
      undefined
      ? ""
      : String(
          value
        ).trim();

  if (
    text.length ===
      0
  ) {
    throw new TypeError(
      `Ambient Critters | Population resource cache ${label} must be a non-empty identifier.`
    );
  }

  return text;
}

function normaliseCachePart(
  value
) {
  if (
    value ===
      null ||
    value ===
      undefined
  ) {
    return "";
  }

  if (
    typeof value ===
      "string" ||
    typeof value ===
      "number" ||
    typeof value ===
      "boolean"
  ) {
    return String(
      value
    );
  }

  try {
    return JSON.stringify(
      value
    );
  } catch (_error) {
    return String(
      value
    );
  }
}

function normaliseMaximumAge(
  value
) {
  if (
    value ===
      undefined ||
    value ===
      null ||
    value ===
      Infinity
  ) {
    return Infinity;
  }

  const numericValue =
    Number(
      value
    );

  if (
    !Number.isFinite(
      numericValue
    ) ||
    numericValue <
      0
  ) {
    throw new RangeError(
      "Ambient Critters | Population resource cache maximumAgeMs must be non-negative."
    );
  }

  return numericValue;
}

function resolveCurrentTime(
  value,
  now
) {
  const explicit =
    Number(
      value
    );

  if (
    Number.isFinite(
      explicit
    )
  ) {
    return explicit;
  }

  const resolved =
    Number(
      now()
    );

  return Number.isFinite(
    resolved
  )
    ? resolved
    : Date.now();
}
