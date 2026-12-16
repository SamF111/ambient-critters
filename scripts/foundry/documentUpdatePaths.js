// Shared exact-path and descendant traversal for expanded and flattened Foundry differential data.

/**
 * Recursively inspect expanded and flattened differential data.
 *
 * Whole-object replacement of a relevant parent path is treated as relevant
 * because it may add, replace, or remove the configured flag.
 *
 * @param {object} options - Search values.
 * @param {unknown} options.value - Candidate differential object.
 * @param {Set<string>} options.relevantPaths - Relevant exact paths.
 * @param {string} [options.parentPath=""] - Accumulated expanded path.
 * @returns {boolean} True when a relevant path is present.
 */
export function objectContainsRelevantPath({
  value,
  relevantPaths,
  parentPath = ""
}) {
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

  for (
    const [
      key,
      child
    ] of Object.entries(
      value
    )
  ) {
    const path =
      parentPath
        ? `${parentPath}.${key}`
        : key;

    if (
      relevantPaths.has(
        path
      )
    ) {
      return true;
    }

    if (
      child &&
      typeof child ===
        "object" &&
      !Array.isArray(
        child
      ) &&
      objectContainsRelevantPath({
        value:
          child,

        relevantPaths,

        parentPath:
          path
      })
    ) {
      return true;
    }
  }

  return false;
}

/**
 * Recursively inspect expanded and flattened WallDocument differential data.
 *
 * Whole-object replacement of a relevant parent path is treated as relevant
 * because it may add, replace, or remove the configured module flag.
 *
 * @param {object} options - Search values.
 * @param {unknown} options.value - Candidate differential object.
 * @param {Set<string>} options.relevantPaths - Relevant exact paths.
 * @param {string} [options.parentPath=""] - Accumulated expanded path.
 * @returns {boolean} True when a relevant path is present.
 */
export function objectContainsRelevantPathOrDescendant({
  value,
  relevantPaths,
  parentPath = ""
}) {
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

  for (
    const [
      key,
      child
    ] of Object.entries(
      value
    )
  ) {
    const path =
      parentPath
        ? `${parentPath}.${key}`
        : key;

    if (
      relevantPaths.has(
        path
      )
    ) {
      return true;
    }

    if (
      isRelevantDescendantPath({
        path,
        relevantPaths
      })
    ) {
      return true;
    }

    if (
      child &&
      typeof child ===
        "object" &&
      !Array.isArray(
        child
      ) &&
      objectContainsRelevantPathOrDescendant({
        value:
          child,

        relevantPaths,

        parentPath:
          path
      })
    ) {
      return true;
    }
  }

  return false;
}

/**
 * Determine whether one flattened update path points inside a relevant parent
 * namespace.
 *
 * This catches whole-object replacements under the module namespace.
 *
 * @param {object} options - Path test values.
 * @param {string} options.path - Candidate flattened path.
 * @param {Set<string>} options.relevantPaths - Relevant exact paths.
 * @returns {boolean} True when the path is a descendant of a relevant parent.
 */
function isRelevantDescendantPath({
  path,
  relevantPaths
}) {
  for (
    const relevantPath of
    relevantPaths
  ) {
    if (
      path.startsWith(
        `${relevantPath}.`
      )
    ) {
      return true;
    }
  }

  return false;
}
