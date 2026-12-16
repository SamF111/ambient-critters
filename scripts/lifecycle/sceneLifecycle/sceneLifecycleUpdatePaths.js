// scripts/lifecycle/sceneLifecycle/sceneLifecycleUpdatePaths.js

/**
 * Recursively inspect expanded and flattened differential data for relevant
 * paths.
 *
 * @param {object} options - Search options.
 * @param {unknown} options.value - Differential object.
 * @param {Set<string>} options.pathPrefixes - Relevant prefixes.
 * @param {string} [options.parentPath=""] - Parent path during recursion.
 * @returns {boolean} True when a relevant path is present.
 */
export function objectContainsPathPrefix({
  value,
  pathPrefixes,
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
      pathPrefixes.has(
        path
      ) ||
      doesAnyPathPrefixMatch(
        path,
        pathPrefixes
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
      objectContainsPathPrefix({
        value:
          child,

        pathPrefixes,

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
 * Determine whether a flattened path begins with a relevant prefix.
 *
 * @param {string} path - Candidate path.
 * @param {Set<string>} pathPrefixes - Relevant prefixes.
 * @returns {boolean} True when the path begins with a relevant prefix.
 */
function doesAnyPathPrefixMatch(
  path,
  pathPrefixes
) {
  for (
    const prefix of
    pathPrefixes
  ) {
    if (
      path ===
        prefix ||
      path.startsWith(
        `${prefix}.`
      )
    ) {
      return true;
    }
  }

  return false;
}
