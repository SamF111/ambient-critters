// Execute only the extracted runtime. Foundry host mocks come from the test harness.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {pathToFileURL} from "node:url";
import {installFoundryMocks, createGameMock} from "../tests/helpers/foundryMocks.js";

const root = path.resolve(process.argv[2]);
const generation = Number(process.argv[3]);
const role = process.argv[4];
const captured = [];
for (const level of ["log", "warn", "error"]) {
  console[level] = (message, ...details) => {
    const error = details.find(detail => detail instanceof Error);
    captured.push({level, message: String(message), ...(error && {error: error.message})});
  };
}
const user = {id: "smoke", isGM: role === "gm", active: true};
installFoundryMocks({game: createGameMock({
  release: {generation}, version: `${generation}.mock`, user,
  modules: new Map([["ambient-critters", {}]]), users: [user], scenes: new Map()
})});
const callbacks = new Map();
Hooks.once = (name, callback) => callbacks.set(name, callback);
globalThis.addEventListener = () => {};
globalThis.document = new EventTarget();

function packagePath(url) {
  const prefix = "modules/ambient-critters/";
  assert.ok(typeof url === "string" && url.startsWith(prefix), `Unexpected package URL: ${url}`);
  const target = path.resolve(root, url.slice(prefix.length));
  assert.ok(target.startsWith(`${root}${path.sep}`), "Package path escaped extracted package");
  return target;
}

class SceneConfig {
  static PARTS = {footer: {}};
  static TABS = {sheet: {tabs: []}};
  _preparePartContext(_partId, context) {return context;}
  _attachPartListeners() {}
}
class BaseTokenConfig {_onRender() {}}
class TokenConfig extends BaseTokenConfig {}
class PrototypeTokenConfig extends BaseTokenConfig {}
const loadedTemplates = new Set();
globalThis.foundry = {applications: {
  sheets: {SceneConfig, TokenConfig, PrototypeTokenConfig},
  handlebars: {async loadTemplates(urls) {
    for (const url of urls) {
      assert.ok(fs.readFileSync(packagePath(url), "utf8").trim(), `Empty template: ${url}`);
      loadedTemplates.add(url);
    }
  }}
}};

globalThis.fetch = async url => {
  const target = packagePath(url);
  if (!fs.existsSync(target)) return {ok: false, status: 404};
  return {ok: true, status: 200, json: async () => JSON.parse(fs.readFileSync(target, "utf8"))};
};
const moduleURL = relative => pathToFileURL(path.join(root, relative)).href;
await import(moduleURL("scripts/ambient-critters.js"));
callbacks.get("init")();
await callbacks.get("ready")();
assert.equal(globalThis.ambientCritters?.ready, true);
assert.ok(globalThis.ambientCritters.api);
assert.ok(Hooks.events.has("canvasReady"));
const types = await import(moduleURL("scripts/critters/registry/critterTypeRegistry.js"));
const presets = await import(moduleURL("scripts/critters/registry/critterPresetRegistry.js"));
assert.equal(types.getRegisteredCritterTypeCount(), 10);
assert.ok(presets.getRegisteredCritterPresetCount() >= 20);
const scenePresets = await import(moduleURL("scripts/config/sceneConfigurationPresets.js"));
const starters = await scenePresets.loadSceneConfigurationPresets({forceReload: true});
assert.equal(starters.length, 6);
const {clearAuthoritativeRespawnOwnership} = await import(moduleURL("scripts/lifecycle/sceneLifecycle/sceneLifecycleAuthority.js"));
clearAuthoritativeRespawnOwnership();
const failures = captured.filter(entry => entry.level === "error" || /bootstrap\.optional-subsystem-load-failed/u.test(entry.message));
assert.deepEqual(failures, [], "Extracted startup reported errors");
if (user.isGM) {
  assert.equal(SceneConfig.PARTS.ambientCritters?.template, "modules/ambient-critters/templates/ui/scene-config.hbs");
  assert.ok(SceneConfig.TABS.sheet.tabs.some(tab => tab.id === "ambientCritters"));
  assert.notEqual(TokenConfig.prototype._onRender, BaseTokenConfig.prototype._onRender);
  assert.notEqual(PrototypeTokenConfig.prototype._onRender, BaseTokenConfig.prototype._onRender);
  for (const name of ["scene", "token", "actor"]) {
    assert.ok(loadedTemplates.has(`modules/ambient-critters/templates/ui/${name}-config.hbs`), `Expected ${name} template preload`);
  }
  for (const hook of ["renderActorSheetV2", "renderWallConfig", "renderRegionConfig", "getSceneControlButtons"]) {
    assert.ok(Hooks.events.has(hook), `Expected GM hook: ${hook}`);
  }
}
process.stdout.write(JSON.stringify({generation, role, ready: true, publicApi: true,
  types: types.getRegisteredCritterTypeCount(), presets: presets.getRegisteredCritterPresetCount(), starters: starters.length,
  mockHostDiagnostics: captured.filter(entry => entry.level !== "log")}));
