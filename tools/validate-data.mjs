// Validate authored data with runtime contracts; no Foundry host, network or writes required.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath, pathToFileURL} from 'node:url';

const root = path.resolve(process.argv[2] ?? fileURLToPath(new URL('../', import.meta.url)));
const species = [
  ['ants', 'Ant'], ['cockroaches', 'Cockroach'], ['butterflies', 'Butterfly'], ['moths', 'Moth'],
  ['flies', 'Fly'], ['fireflies', 'Firefly'], ['fish', 'Fish'], ['birds', 'Bird'], ['spiders', 'Spider'], ['bats', 'Bat']
];

async function validate() {
  assert.ok(process.argv.length <= 3, 'Usage: node tools/validate-data.mjs [module-directory]');
  const documents = new Map(), covered = new Set();
  function readDirectory(directory) {
    for (const entry of fs.readdirSync(path.join(root, directory), {withFileTypes: true})) {
      const relative = `${directory}/${entry.name}`;
      if (entry.isDirectory()) readDirectory(relative);
      else if (entry.name.toLowerCase().endsWith('.json')) {
        try {documents.set(relative, JSON.parse(fs.readFileSync(path.join(root, relative), 'utf8')));}
        catch (error) {throw new Error(`${relative}: ${error.message}`, {cause: error});}
      }
    }
  }
  readDirectory('data');
  function requireDocument(relative) {
    assert.ok(documents.has(relative), `Missing authored data: ${relative}`);
    covered.add(relative); return documents.get(relative);
  }
  async function load(relative, context) {
    try {return await import(pathToFileURL(path.join(root, relative)).href);}
    catch (error) {throw new Error(`${context}: ${error.message}`, {cause: error});}
  }
  requireDocument('data/module-defaults.json');
  await load('scripts/module/moduleDefaults.js', 'data/module-defaults.json');
  requireDocument('data/scene-configuration-defaults.json');
  await load('scripts/config/sceneConfigurationDefaults.js', 'data/scene-configuration-defaults.json');
  const types = await load('scripts/critters/registry/critterTypeRegistry.js', 'critter type registry');
  for (const [directory, name] of species) {
    const dataPath = `data/critters/${directory}/type.json`;
    requireDocument(dataPath); requireDocument(`data/critters/${directory}/presets.json`);
    const module = await load(`scripts/critters/species/${directory}/${name}CritterType.js`, dataPath);
    types.registerCritterType(module[`${name.toUpperCase()}_CRITTER_TYPE`]);
  }
  const presets = await load('scripts/critters/registry/critterPresetRegistry.js', 'data/critters/*/presets.json');
  const scenePresets = await load('scripts/config/sceneConfigurationPresets.js', 'Scene preset contracts');
  const indexPath = 'data/scene-presets/index.json', index = requireDocument(indexPath);
  assert.ok(Array.isArray(index?.presets) && index.presets.length > 0, `${indexPath}: presets must be a nonempty array`);
  assert.equal(new Set(index.presets).size, index.presets.length, `${indexPath}: duplicate file names`);
  const ids = new Set();
  for (const filename of index.presets) {
    assert.ok(typeof filename === 'string' && /^[\w-]+\.json$/.test(filename) && filename !== 'index.json',
      `${indexPath}: invalid Scene preset file name ${JSON.stringify(filename)}`);
    const relative = `data/scene-presets/${filename}`, data = requireDocument(relative);
    let definition;
    try {definition = scenePresets.normaliseSceneConfigurationPresetDefinition(data, {sourcePath: relative});}
    catch (error) {throw new Error(`${relative}: ${error.message}`, {cause: error});}
    assert.ok(!ids.has(definition.id), `${relative}: duplicate Scene preset id ${definition.id}`); ids.add(definition.id);
    // Runtime normalization tolerates old saved flags. Authored references must
    // resolve explicitly so a typo cannot silently become a default population.
    inspect(data, (key, value) => {
      if (key === 'presetId') assert.ok(typeof value === 'string' && presets.hasCritterPreset(value),
        `${relative}: unknown presetId ${JSON.stringify(value)}`);
    });
  }
  for (const relative of documents.keys()) assert.ok(covered.has(relative), `No data contract/index entry covers ${relative}`);

  let assetReferences = 0;
  for (const [relative, data] of documents) inspect(data, (_key, value) => {
    const prefix = 'modules/ambient-critters/';
    if (typeof value !== 'string' || !value.startsWith(prefix)) return;
    const target = value.slice(prefix.length), parts = target.split('/');
    assert.ok(parts.every(part => part && part !== '.' && part !== '..' && !part.includes('\\')),
      `${relative}: invalid module asset path ${value}`);
    let directory = root;
    for (const part of parts) {
      assert.ok(fs.readdirSync(directory).includes(part), `${relative}: missing file or incorrect case: ${value}`);
      directory = path.join(directory, part);
    }
    assert.ok(fs.statSync(directory).isFile(), `${relative}: asset is not a file: ${value}`); assetReferences++;
  });
  return {passed: true, dataFiles: documents.size, types: types.getRegisteredCritterTypeCount(),
    presets: presets.getRegisteredCritterPresetCount(), scenePresets: ids.size, assetReferences};
}

function inspect(value, visit) {
  if (!value || typeof value !== 'object') return;
  for (const [key, child] of Object.entries(value)) {visit(key, child); inspect(child, visit);}
}

try {process.stdout.write(JSON.stringify(await validate(), null, 2) + '\n');}
catch (error) {process.stderr.write(`Data validation failed: ${error.message}\n`); process.exitCode = 1;}
