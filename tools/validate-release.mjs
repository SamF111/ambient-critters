// Read-only checks against an extracted installation, independent of Git's file list.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import {fileURLToPath} from "node:url";
import {spawnSync} from "node:child_process";

const root = path.resolve(process.argv[2]);
const output = process.argv[3];
const files = [];
function walk(directory) {
  for (const entry of fs.readdirSync(directory, {withFileTypes: true})) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) walk(absolute);
    else files.push(path.relative(root, absolute).split(path.sep).join("/"));
  }
}
walk(root);
const present = new Set(files);
const requirePath = (relative, context) => assert.ok(present.has(relative), `${context}: missing file or incorrect case: ${relative}`);
const relativeTarget = (from, target) => path.posix.normalize(path.posix.join(path.posix.dirname(from), target));
const read = relative => fs.readFileSync(path.join(root, relative), "utf8");
const manifest = JSON.parse(read("module.json"));
assert.equal(manifest.id, "ambient-critters");
assert.deepEqual(manifest.compatibility, {minimum: 13, verified: 14});
assert.ok(!manifest.relationships?.requires?.length, "Companions must remain optional");
for (const field of ["esmodules", "scripts", "styles", "languages"]) {
  for (const entry of manifest[field] ?? []) requirePath(typeof entry === "string" ? entry : entry.path, `manifest ${field}`);
}
for (const field of ["readme", "license"]) {
  if (manifest[field] && !/^https:\/\//u.test(manifest[field])) requirePath(manifest[field], `manifest ${field}`);
}
assert.ok(!files.some(file => /^(?:\.git|\.codex|\.agents|node_modules|coverage|reports|tests|tools|\.github)(?:\/|$)/u.test(file)));
assert.ok(!present.has("manifest.json"), "Old development manifest must not ship");
let imports = 0;
for (const file of files.filter(file => file.endsWith(".js"))) {
  const source = read(file);
  const parsed = new vm.SourceTextModule(source, {identifier: file});
  const dynamic = [...source.matchAll(/\bimport\s*\(\s*["']([^"']+)["']/gu)].map(match => match[1]);
  for (const target of [...parsed.dependencySpecifiers, ...dynamic]) {
    assert.match(target, /^\.\.?\//u, `${file}: unexpected external runtime import ${target}`);
    requirePath(relativeTarget(file, target), file);
    imports++;
  }
}
let jsonFiles = 0, assets = 0, links = 0;
for (const file of files) {
  if (file.endsWith(".json")) {JSON.parse(read(file)); jsonFiles++;}
  if (/\.(?:js|json|hbs)$/u.test(file)) {
    const source = read(file).replaceAll("${MODULE_ID}", "ambient-critters");
    for (const match of source.matchAll(/modules\/ambient-critters\/([\w./-]+\.(?:webp|png|json|hbs|js))/gu)) {
      requirePath(match[1], file); assets++;
    }
  }
  if (file.endsWith(".md")) {
    for (const match of read(file).matchAll(/\]\(([^)\s]+)(?:\s+[^)]*)?\)/gu)) {
      const target = match[1].split("#")[0];
      if (!target || /^[a-z]+:/iu.test(target) || target.startsWith("/")) continue;
      requirePath(relativeTarget(file, decodeURIComponent(target)), file); links++;
    }
  }
}
for (const name of JSON.parse(read("data/scene-presets/index.json")).presets) requirePath(`data/scene-presets/${name}`, "preset index");
const dataCheck = spawnSync(process.execPath, [fileURLToPath(new URL("./validate-data.mjs", import.meta.url)), root],
  {encoding: "utf8", timeout: 30000});
assert.equal(dataCheck.status, 0, `Authored data validation failed:\n${dataCheck.stdout}\n${dataCheck.stderr}`);
const authoredData = JSON.parse(dataCheck.stdout);
assert.equal(authoredData.passed, true);
const credits = read("THIRD_PARTY_LICENSES.md");
for (const file of files.filter(file => file.startsWith("assets/critters/"))) {
  assert.ok(credits.includes(path.posix.basename(file)), `Missing sprite credit: ${file}`);
}
const smoke = [];
for (const generation of [13, 14]) {
  for (const role of ["player", "gm"]) {
    const child = spawnSync(process.execPath, [fileURLToPath(new URL("./release-startup-smoke.mjs", import.meta.url)), root, `${generation}`, role], {encoding: "utf8", timeout: 30000});
    assert.equal(child.status, 0, `Extracted startup ${generation}/${role} failed:\n${child.stdout}\n${child.stderr}`);
    smoke.push(JSON.parse(child.stdout));
  }
}
const result = {passed: true, files: files.length, javascriptFiles: files.filter(file => file.endsWith(".js")).length,
  resolvedImports: imports, parsedJsonFiles: jsonFiles, verifiedAssetReferences: assets, verifiedLocalDocumentLinks: links,
  creditedSprites: files.filter(file => file.startsWith("assets/critters/")).length, authoredData, smoke};
fs.writeFileSync(output, JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
