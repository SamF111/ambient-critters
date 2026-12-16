// Purpose: Own local programmatic silk display objects independently of web state.
import {createWebStrands} from './webGeometry.js';
import {isCanvasPointVisibleToCurrentUser} from '../foundry/foundryCompatibility.js';

const remove = graphics => {
  graphics.parent?.removeChild?.(graphics);
  if (graphics.destroyed !== true) graphics.destroy?.({children: true});
};

/** Draw only on geometry/capture changes. Population containers supply ordering and masks. */
export class LocalWebRenderer {
  #displays = new Map();
  sync(webs, captures, populations, currentTime) {
    const active = new Set();
    for (const web of webs) {
      if (web.destroyedAt !== null) continue;
      const population = populations.get(web.ownerId);
      const parent = population?.critters?.find(critter => critter.sprite?.parent && critter.sprite.parent.destroyed !== true)?.sprite.parent;
      if (!parent || typeof globalThis.PIXI?.Graphics !== 'function') continue;
      active.add(web.id);
      const caught = captures.filter(capture => capture.webId === web.id);
      const signature = JSON.stringify([web.geometry, caught.map(capture => [capture.entityId, capture.lifecycle, capture.point])]);
      let display = this.#displays.get(web.id);
      if (display && (display.parent !== parent || display.graphics.destroyed === true)) {
        remove(display.graphics); this.#displays.delete(web.id); display = null;
      }
      if (!display) {
        const graphics = new globalThis.PIXI.Graphics();
        graphics.eventMode = 'none'; graphics.interactive = false; graphics.zIndex = -1;
        graphics.name = web.id;
        try {parent.addChild(graphics);} catch (error) {remove(graphics); throw error;}
        display = {graphics, parent, signature: null, nextVisionCheck: -Infinity};
        this.#displays.set(web.id, display);
      }
      if (display.signature !== signature) {
        const paths = [...createWebStrands(web.geometry)];
        for (const capture of caught.slice(0, 128)) for (const radius of [3, 5, 7]) {
          paths.push(Array.from({length: 13}, (_, index) => ({
            x: capture.point.x + Math.cos(index * Math.PI / 6) * radius,
            y: capture.point.y + Math.sin(index * Math.PI / 6) * radius
          })));
        }
        drawSilk(display.graphics, paths);
        display.signature = signature;
      }
      if (currentTime >= display.nextVisionCheck) {
        display.visibleByVision = isCanvasPointVisibleToCurrentUser({
          x: web.geometry.centre.x, y: web.geometry.centre.y,
          elevation: web.elevationBand.bottom, tolerance: 0
        });
        display.nextVisionCheck = currentTime + 100;
      }
      display.graphics.visible = population.visibleByLevel !== false && display.visibleByVision === true;
    }
    for (const [id, display] of this.#displays) if (!active.has(id)) {
      remove(display.graphics); this.#displays.delete(id);
    }
  }
  dispose() {for (const display of this.#displays.values()) remove(display.graphics); this.#displays.clear();}
}

function drawSilk(graphics, paths) {
  graphics.clear();
  // Foundry v13 Graphics uses lineStyle; v14's Graphics can use stroke.
  const legacy = typeof graphics.stroke !== 'function';
  if (legacy) graphics.lineStyle(0.8, 0xe4e1d7, 0.5);
  for (const path of paths) {
    graphics.moveTo(path[0].x, path[0].y);
    for (const point of path.slice(1)) graphics.lineTo(point.x, point.y);
  }
  if (!legacy) graphics.stroke({width: 0.8, color: 0xe4e1d7, alpha: 0.5});
}
