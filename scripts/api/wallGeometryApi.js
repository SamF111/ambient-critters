// scripts/api/wallGeometryApi.js

import {
  deepFreezeClone,
  validateRuntime
} from "./publicData.js";

import {
  requireCurrentUserIsGM
} from "./foundryAccess.js";

import {
  createWallDiagnosticSnapshot
} from "./wallStateApi.js";

/**
 * Request a diagnostic wall-geometry rebuild.
 *
 * This method is GM-only. It does not mutate WallDocuments directly. When no
 * rebuild hook has been exposed by the wall subsystem, the method returns a
 * clear diagnostic result rather than inventing a second geometry builder in
 * the API layer.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {Promise<Readonly<object>>} Frozen rebuild diagnostic result.
 */
export async function requestPublicWallGeometryRebuild(
  runtime
) {
  validateRuntime(
    runtime
  );

  requireCurrentUserIsGM();

  const before =
    createWallDiagnosticSnapshot(
      runtime
    );

  const rebuilder =
    resolveWallGeometryRebuilder(
      runtime
    );

  if (!rebuilder) {
    return deepFreezeClone({
      rebuilt:
        false,

      reason:
        "No wall geometry rebuild hook is registered on the runtime.",

      before,

      after:
        createWallDiagnosticSnapshot(
          runtime
        )
    });
  }

  await rebuilder.callback.call(
    rebuilder.owner,
    {
      diagnostic:
        true,

      mutateDocuments:
        false
    }
  );

  return deepFreezeClone({
    rebuilt:
      true,

    before,

    after:
      createWallDiagnosticSnapshot(
        runtime
      )
  });
}

/**
 * Resolve a runtime-owned wall rebuild function when one is available.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {object|null} Rebuilder descriptor or null.
 */
function resolveWallGeometryRebuilder(
  runtime
) {
  const candidates = [
    {
      owner:
        runtime,

      callback:
        runtime.rebuildWallGeometry
    },
    {
      owner:
        runtime.wallGeometry,

      callback:
        runtime.wallGeometry?.rebuild
    },
    {
      owner:
        runtime.wallGeometry,

      callback:
        runtime.wallGeometry?.rebuildWallGeometry
    }
  ];

  for (
    const candidate of
    candidates
  ) {
    if (
      typeof candidate.callback ===
        "function"
    ) {
      return candidate;
    }
  }

  return null;
}
