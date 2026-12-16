const managedGlobalNames =
  Object.freeze([
    "canvas",
    "game",
    "Hooks",
    "CONFIG",
    "PIXI",
    "ambientCritters",
    "Levels",
    "LevelsAPI"
  ]);

const originalGlobals =
  new Map();

export function installFoundryMocks(overrides = {}) {
  snapshotOriginalGlobals();
  resetFoundryMocks();

  globalThis.Hooks =
    overrides.Hooks ??
    createHooksMock();

  globalThis.game =
    overrides.game ??
    createGameMock();

  globalThis.canvas =
    overrides.canvas ??
    createCanvasMock();

  globalThis.CONFIG =
    overrides.CONFIG ??
    {};

  globalThis.PIXI =
    overrides.PIXI ??
    createPixiMock();

  if (overrides.ambientCritters !== undefined) {
    globalThis.ambientCritters =
      overrides.ambientCritters;
  }

  if (overrides.Levels !== undefined) {
    globalThis.Levels =
      overrides.Levels;
  }

  if (overrides.LevelsAPI !== undefined) {
    globalThis.LevelsAPI =
      overrides.LevelsAPI;
  }

  return {
    canvas:
      globalThis.canvas,
    game:
      globalThis.game,
    Hooks:
      globalThis.Hooks,
    CONFIG:
      globalThis.CONFIG,
    PIXI:
      globalThis.PIXI
  };
}

export function resetFoundryMocks() {
  for (const name of managedGlobalNames) {
    delete globalThis[name];
  }
}

export function restoreFoundryMocks() {
  resetFoundryMocks();

  for (
    const [
      name,
      descriptor
    ] of originalGlobals.entries()
  ) {
    if (descriptor) {
      Object.defineProperty(
        globalThis,
        name,
        descriptor
      );
    }
  }

  originalGlobals.clear();
}

export function createGameMock(overrides = {}) {
  const settingsStore =
    new Map(
      overrides.settingsEntries ??
      []
    );

  return {
    paused:
      false,
    user:
      {
        id:
          "test-user",
        isGM:
          true
      },
    actors:
      new Map(),
    settings:
      {
        get:
          (namespace, key) =>
            settingsStore.get(
              `${namespace}.${key}`
            ),
        set:
          (namespace, key, value) => {
            settingsStore.set(
              `${namespace}.${key}`,
              value
            );

            return value;
          },
        register:
          () => undefined,
        registerMenu:
          () => undefined
      },
    socket:
      {
        emit:
          () => undefined,
        on:
          () => undefined,
        off:
          () => undefined
      },
    ...overrides
  };
}

export function createCanvasMock(overrides = {}) {
  return {
    scene:
      {
        id:
          "scene-1",
        name:
          "Test Scene",
        regions:
          []
      },
    tokens:
      {
        placeables:
          []
      },
    regions:
      {
        placeables:
          []
      },
    dimensions:
      {
        sceneRect:
          {
            x:
              0,
            y:
              0,
            width:
              1000,
            height:
              1000
          }
      },
    ...overrides
  };
}

export function createHooksMock() {
  const events =
    new Map();

  return {
    on:
      (name, callback) => {
        const callbacks =
          events.get(name) ??
          [];

        callbacks.push(callback);
        events.set(name, callbacks);

        return callback;
      },
    once:
      (name, callback) => {
        const wrapper =
          (...args) => {
            events.set(
              name,
              (
                events.get(name) ??
                []
              ).filter(
                (entry) => entry !== wrapper
              )
            );

            return callback(...args);
          };

        return globalThis.Hooks.on(name, wrapper);
      },
    callAll:
      (name, ...args) => {
        for (
          const callback of
          events.get(name) ??
          []
        ) {
          callback(...args);
        }
      },
    events
  };
}

export function createPixiMock() {
  return {
    Point:
      class Point {
        constructor(x = 0, y = 0) {
          this.x =
            x;
          this.y =
            y;
        }
      }
  };
}

function snapshotOriginalGlobals() {
  if (originalGlobals.size > 0) {
    return;
  }

  for (const name of managedGlobalNames) {
    originalGlobals.set(
      name,
      Object.getOwnPropertyDescriptor(
        globalThis,
        name
      ) ?? null
    );
  }
}
