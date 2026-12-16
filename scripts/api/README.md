# Ambient Critters API Modules

The public API is intentionally thin. `scripts/api.js` builds the external
`globalThis.ambientCritters.api` object and should not own feature
implementation details.

## Module Standard

- Keep `scripts/api.js` as a facade only: API construction, lifecycle wiring,
  and small local helpers.
- Use `{domain}Api.js` files as stable domain export surfaces when callers
  benefit from one import path.
- Put implementation in focused modules named for their responsibility:
  `*StateApi.js`, `*ReadApi.js`, `*MutationApi.js`, `*RuntimeApi.js`,
  `*Results.js`, `*Options.js`, or `*Access.js`.
- Internal API modules should import focused implementation modules directly,
  not domain barrel modules.
- Read-only public methods validate runtime input and return frozen plain
  snapshots via `deepFreezeClone`.
- GM-only mutation methods must call `requireCurrentUserIsGM`, avoid direct
  Foundry document mutation unless explicitly owned by the underlying service,
  refresh public debug diagnostics when the runtime view changes, and return a
  frozen plain result.
- Do not expose mutable runtime collections, PIXI objects, Foundry documents,
  services, or registry instances from public API methods.
- Prefer small modules with one reason to change. If a file starts mixing
  state assembly, service access, command mutation, and serializer helpers,
  split it before adding more behavior.

## Verification

After API edits, run:

```powershell
node --check scripts\api.js
Get-ChildItem scripts\api\*.js | ForEach-Object { node --check $_.FullName }
```
