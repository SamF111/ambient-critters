// scripts/time/activitySchedule.js

import {
  MODULE_TITLE
} from "../module/moduleConstants.js";

export const ACTIVITY_BY_HOUR_PROPERTY =
  "activityByHour";

export const INACTIVE_BEHAVIOR_PROPERTY =
  "inactiveBehavior";

export const INACTIVE_FADE_OUT_DURATION_MS_PROPERTY =
  "inactiveFadeOutDurationMs";

export const TIME_SENSITIVITY_INACTIVE_BEHAVIOURS =
  Object.freeze({
    SUPPRESS:
      "suppress",

    ROOST:
      "roost"
  });

const SUPPORTED_INACTIVE_BEHAVIOURS =
  Object.freeze(
    Object.values(
      TIME_SENSITIVITY_INACTIVE_BEHAVIOURS
    )
  );

/**
 * Normalise optional type/preset time-activity fields in-place.
 *
 * @param {object} options - Normalisation values.
 * @param {object} options.values - Mutable configuration object.
 * @param {string} options.contextLabel - Error context.
 * @returns {object} The same values object.
 */
export function normaliseTimeActivityConfigurationContract({
  values,
  contextLabel
}) {
  const target =
    requirePlainObject(
      values,
      contextLabel
    );

  if (
    Object.prototype.hasOwnProperty.call(
      target,
      ACTIVITY_BY_HOUR_PROPERTY
    )
  ) {
    target[ACTIVITY_BY_HOUR_PROPERTY] =
      normaliseActivityByHourSchedule(
        target[ACTIVITY_BY_HOUR_PROPERTY],
        `${contextLabel}.${ACTIVITY_BY_HOUR_PROPERTY}`
      );
  }

  if (
    Object.prototype.hasOwnProperty.call(
      target,
      INACTIVE_BEHAVIOR_PROPERTY
    )
  ) {
    target[INACTIVE_BEHAVIOR_PROPERTY] =
      normaliseInactiveBehavior(
        target[INACTIVE_BEHAVIOR_PROPERTY],
        `${contextLabel}.${INACTIVE_BEHAVIOR_PROPERTY}`
      );
  }

  if (
    Object.prototype.hasOwnProperty.call(
      target,
      INACTIVE_FADE_OUT_DURATION_MS_PROPERTY
    )
  ) {
    target[INACTIVE_FADE_OUT_DURATION_MS_PROPERTY] =
      normaliseNonNegativeFiniteNumber(
        target[INACTIVE_FADE_OUT_DURATION_MS_PROPERTY],
        `${contextLabel}.${INACTIVE_FADE_OUT_DURATION_MS_PROPERTY}`
      );
  }

  return target;
}

/**
 * Validate optional type/preset time-activity fields without mutating them.
 *
 * @param {object} options - Validation values.
 * @param {object} options.values - Candidate configuration object.
 * @param {string} options.contextLabel - Error context.
 * @returns {true} True when valid.
 */
export function validateTimeActivityConfigurationContract({
  values,
  contextLabel
}) {
  const target =
    requirePlainObject(
      values,
      contextLabel
    );

  if (
    Object.prototype.hasOwnProperty.call(
      target,
      ACTIVITY_BY_HOUR_PROPERTY
    )
  ) {
    normaliseActivityByHourSchedule(
      target[ACTIVITY_BY_HOUR_PROPERTY],
      `${contextLabel}.${ACTIVITY_BY_HOUR_PROPERTY}`
    );
  }

  if (
    Object.prototype.hasOwnProperty.call(
      target,
      INACTIVE_BEHAVIOR_PROPERTY
    )
  ) {
    normaliseInactiveBehavior(
      target[INACTIVE_BEHAVIOR_PROPERTY],
      `${contextLabel}.${INACTIVE_BEHAVIOR_PROPERTY}`
    );
  }

  if (
    Object.prototype.hasOwnProperty.call(
      target,
      INACTIVE_FADE_OUT_DURATION_MS_PROPERTY
    )
  ) {
    normaliseNonNegativeFiniteNumber(
      target[INACTIVE_FADE_OUT_DURATION_MS_PROPERTY],
      `${contextLabel}.${INACTIVE_FADE_OUT_DURATION_MS_PROPERTY}`
    );
  }

  return true;
}

/**
 * Normalise an optional activity curve.
 *
 * Each marker is [hour24, multiplier]. Hours are fractional 24-hour clock
 * values in [0, 24). Multipliers are relative active population caps in [0, 1].
 *
 * @param {unknown} value - Candidate schedule.
 * @param {string} contextLabel - Error context.
 * @returns {readonly (readonly [number, number])[]|null} Normalised schedule.
 */
export function normaliseActivityByHourSchedule(
  value,
  contextLabel = ACTIVITY_BY_HOUR_PROPERTY
) {
  if (
    value ===
      null ||
    value ===
      undefined
  ) {
    return null;
  }

  if (
    !Array.isArray(
      value
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be an array of [hour, multiplier] markers.`
    );
  }

  if (
    value.length <=
      0
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must contain at least one marker.`
    );
  }

  const seenHours =
    new Set();

  const markers =
    value.map(
      (
        marker,
        index
      ) =>
        normaliseActivityMarker({
          marker,
          index,
          contextLabel,
          seenHours
        })
    );

  markers.sort(
    (first, second) =>
      first[0] -
      second[0]
  );

  return Object.freeze(
    markers.map(
      (marker) =>
        Object.freeze(
          marker
        )
    )
  );
}

/**
 * Resolve a schedule multiplier for one 24-hour fractional hour.
 *
 * @param {unknown} schedule - Activity schedule or null.
 * @param {unknown} hour - Fractional 24-hour clock hour.
 * @returns {number} Relative active population cap.
 */
export function resolveActivityMultiplierAtHour(
  schedule,
  hour
) {
  const markers =
    normaliseActivityScheduleCandidate(
      schedule
    );

  if (
    markers.length <=
      0
  ) {
    return 1;
  }

  if (
    markers.length ===
      1
  ) {
    return markers[0][1];
  }

  const targetHour =
    normaliseHour24(
      hour
    );

  for (
    let index = 0;
    index < markers.length;
    index += 1
  ) {
    const [
      startHour,
      startMultiplier
    ] = markers[index];

    const [
      rawEndHour,
      endMultiplier
    ] = markers[
      (
        index +
        1
      ) %
        markers.length
    ];

    const endHour =
      index ===
        markers.length -
          1
        ? rawEndHour +
          24
        : rawEndHour;

    const wrappedTargetHour =
      targetHour < startHour
        ? targetHour +
          24
        : targetHour;

    if (
      wrappedTargetHour >=
        startHour &&
      wrappedTargetHour <=
        endHour
    ) {
      const t =
        endHour ===
          startHour
          ? 0
          : (
            wrappedTargetHour -
            startHour
          ) /
            (
              endHour -
              startHour
            );

      return clamp01(
        startMultiplier +
          (
            endMultiplier -
            startMultiplier
          ) *
            t
      );
    }
  }

  return markers[0][1];
}

/**
 * Resolve the number of active critter slots for a rendered population.
 *
 * @param {object} options - Count values.
 * @param {unknown} options.renderedPopulation - Rendered slot count.
 * @param {unknown} options.multiplier - Activity multiplier.
 * @returns {number} Active slot cap.
 */
export function resolveActivePopulationCount({
  renderedPopulation,
  multiplier
}) {
  const renderedCount =
    normaliseNonNegativeInteger(
      renderedPopulation,
      "renderedPopulation"
    );

  const activeMultiplier =
    clamp01(
      Number(
        multiplier
      )
    );

  return Math.min(
    renderedCount,
    Math.max(
      0,
      Math.round(
        renderedCount *
          activeMultiplier
      )
    )
  );
}

/**
 * Resolve a configured or default inactive behaviour.
 *
 * @param {unknown} value - Candidate behaviour.
 * @param {string} [fallback="suppress"] - Fallback behaviour.
 * @returns {string} Supported behaviour.
 */
export function resolveInactiveBehavior(
  value,
  fallback = TIME_SENSITIVITY_INACTIVE_BEHAVIOURS.SUPPRESS
) {
  if (
    value ===
      null ||
    value ===
      undefined ||
    value ===
      ""
  ) {
    return SUPPORTED_INACTIVE_BEHAVIOURS.includes(
      fallback
    )
      ? fallback
      : TIME_SENSITIVITY_INACTIVE_BEHAVIOURS.SUPPRESS;
  }

  return normaliseInactiveBehavior(
    value,
    INACTIVE_BEHAVIOR_PROPERTY
  );
}

/**
 * @param {object} options - Marker values.
 * @returns {[number, number]} Marker pair.
 */
function normaliseActivityMarker({
  marker,
  index,
  contextLabel,
  seenHours
}) {
  const markerLabel =
    `${contextLabel}[${index}]`;

  if (
    !Array.isArray(
      marker
    ) ||
    marker.length !==
      2
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${markerLabel} must be [hour, multiplier].`
    );
  }

  const hour =
    normaliseScheduleHour(
      marker[0],
      `${markerLabel}[0]`
    );

  const multiplier =
    normaliseScheduleMultiplier(
      marker[1],
      `${markerLabel}[1]`
    );

  const hourKey =
    String(
      hour
    );

  if (
    seenHours.has(
      hourKey
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} cannot contain duplicate hour marker ${hourKey}.`
    );
  }

  seenHours.add(
    hourKey
  );

  return [
    hour,
    multiplier
  ];
}

/**
 * @param {unknown} value - Candidate schedule.
 * @returns {readonly (readonly [number, number])[]} Schedule or empty array.
 */
function normaliseActivityScheduleCandidate(
  value
) {
  if (
    value ===
      null ||
    value ===
      undefined
  ) {
    return [];
  }

  return normaliseActivityByHourSchedule(
    value
  );
}

/**
 * @param {unknown} value - Candidate hour.
 * @param {string} contextLabel - Error context.
 * @returns {number} Hour in [0, 24).
 */
function normaliseScheduleHour(
  value,
  contextLabel
) {
  const hour =
    Number(
      value
    );

  if (
    !Number.isFinite(
      hour
    ) ||
    hour < 0 ||
    hour >= 24
  ) {
    throw new RangeError(
      `${MODULE_TITLE} | ${contextLabel} must be a finite 24-hour clock value from 0 up to, but not including, 24.`
    );
  }

  return hour;
}

/**
 * @param {unknown} value - Candidate multiplier.
 * @param {string} contextLabel - Error context.
 * @returns {number} Multiplier in [0, 1].
 */
function normaliseScheduleMultiplier(
  value,
  contextLabel
) {
  const multiplier =
    Number(
      value
    );

  if (
    !Number.isFinite(
      multiplier
    ) ||
    multiplier < 0 ||
    multiplier > 1
  ) {
    throw new RangeError(
      `${MODULE_TITLE} | ${contextLabel} must be a finite activity multiplier from 0 to 1.`
    );
  }

  return multiplier;
}

/**
 * @param {unknown} value - Candidate behaviour.
 * @param {string} contextLabel - Error context.
 * @returns {string} Supported inactive behaviour.
 */
function normaliseInactiveBehavior(
  value,
  contextLabel
) {
  if (
    typeof value !==
      "string" ||
    value.trim().length <=
      0
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be a non-empty string.`
    );
  }

  const behaviour =
    value.trim();

  if (
    !SUPPORTED_INACTIVE_BEHAVIOURS.includes(
      behaviour
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must be one of: ${SUPPORTED_INACTIVE_BEHAVIOURS.join(", ")}.`
    );
  }

  return behaviour;
}

/**
 * @param {unknown} value - Candidate number.
 * @param {string} contextLabel - Error context.
 * @returns {number} Non-negative finite number.
 */
function normaliseNonNegativeFiniteNumber(
  value,
  contextLabel
) {
  const numericValue =
    Number(
      value
    );

  if (
    !Number.isFinite(
      numericValue
    ) ||
    numericValue < 0
  ) {
    throw new RangeError(
      `${MODULE_TITLE} | ${contextLabel} must be a non-negative finite number.`
    );
  }

  return numericValue;
}

/**
 * @param {unknown} value - Candidate integer.
 * @param {string} contextLabel - Error context.
 * @returns {number} Non-negative integer.
 */
function normaliseNonNegativeInteger(
  value,
  contextLabel
) {
  const numericValue =
    Number(
      value
    );

  if (
    !Number.isInteger(
      numericValue
    ) ||
    numericValue < 0
  ) {
    throw new RangeError(
      `${MODULE_TITLE} | ${contextLabel} must be a non-negative integer.`
    );
  }

  return numericValue;
}

/**
 * @param {unknown} value - Candidate hour.
 * @returns {number} Hour in [0, 24).
 */
function normaliseHour24(
  value
) {
  const numericValue =
    Number(
      value
    );

  if (
    !Number.isFinite(
      numericValue
    )
  ) {
    return 0;
  }

  return (
    (
      numericValue %
        24
    ) +
    24
  ) %
    24;
}

/**
 * @param {unknown} value - Candidate number.
 * @returns {number} Clamped value.
 */
function clamp01(
  value
) {
  const numericValue =
    Number(
      value
    );

  if (
    !Number.isFinite(
      numericValue
    )
  ) {
    return 0;
  }

  return Math.min(
    1,
    Math.max(
      0,
      numericValue
    )
  );
}

/**
 * @param {unknown} value - Candidate object.
 * @param {string} contextLabel - Error context.
 * @returns {object} Plain object.
 */
function requirePlainObject(
  value,
  contextLabel
) {
  if (
    !value ||
    typeof value !==
      "object" ||
    Array.isArray(
      value
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be an object.`
    );
  }

  return value;
}
