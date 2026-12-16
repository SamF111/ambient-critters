// scripts/foundry/visionRefreshState.js
// Purpose: Invalidate cached critter sight after Foundry refreshes vision, without scanning critters in hooks.
let revision = 0;
const registeredHooks = new WeakSet();
const initialRevisionByCritter = new WeakMap();

export function getVisionRefreshRevision() {
  return revision;
}

export function stampInitialCritterVision(critter) {
  initialRevisionByCritter.set(critter, revision);
}

export function hasCurrentInitialCritterVision(critter) {
  return initialRevisionByCritter.get(critter) === revision;
}

/** Foundry v13/v14 emit these after sight data changes, including animated
 * observer motion, lighting and walls. Several events before a render pass
 * still cause only one fresh check per eligible critter. No document writes.
 */
export function registerVisionRefreshHooks(hooks = globalThis.Hooks) {
  if (!hooks?.on || registeredHooks.has(hooks)) return;
  const invalidate = () => { revision += 1; };
  hooks.on("visibilityRefresh", invalidate);
  hooks.on("sightRefresh", invalidate);
  hooks.on("canvasReady", invalidate);
  hooks.on("canvasTearDown", invalidate);
  registeredHooks.add(hooks);
}
