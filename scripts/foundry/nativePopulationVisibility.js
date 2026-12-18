// scripts/foundry/nativePopulationVisibility.js
// Purpose: resolve native floor boundaries while allowing lower wildlife through transparent upper artwork.
import {iterateCollectionValues} from './levelSupportCompatibility.js';

/**
 * A height-only overlap test cannot represent floor membership where floors
 * meet. Lower wildlife remains eligible when looking down; elevation-sorted
 * artwork composites over it, and ordinary sight checks still apply.
 * Prefer a saved native Level ID; otherwise the highest containing floor
 * supplies membership for a point elevation (10 belongs to the floor at 10).
 * Return null for custom/legacy shapes without the native visibility contract.
 */
export function resolveNativePopulationVisibility(populationLevel, scene=globalThis.canvas?.scene, viewedBand=globalThis.canvas?.level?.elevation) {
  const levels=collectNativeLevels(scene);
  if(!levels.length) return null;
  const selected=selectNativeLevel(populationLevel,levels);
  if(!selected) return levels.some(entry=>readNativeVisibility(entry.level)!==null)?false:null;
  const visible=readNativeVisibility(selected.level);
  if(visible===null) return null;
  if(typeof viewedBand?.bottom==='number' && selected.bottom<viewedBand.bottom) return true;
  return visible;
}

/** Resolve native floor membership independently of canvas visibility. */
export function resolveNativePopulationLevelId(populationLevel, scene=globalThis.canvas?.scene) {
  const level=selectNativeLevel(populationLevel,collectNativeLevels(scene))?.level;
  return level?.id??level?._id??null;
}

function collectNativeLevels(scene) {
  const levels=[];
  for(const level of iterateCollectionValues(scene?.levels)) {
    const bottom=level?.elevation?.bottom,top=level?.elevation?.top;
    if(typeof bottom!=='number'||typeof top!=='number'||Number.isNaN(bottom)||Number.isNaN(top)||bottom>top) continue;
    levels.push({level,bottom,top});
  }
  return levels;
}

function selectNativeLevel(populationLevel,levels) {
  const explicit=levels.find(entry=>String(entry.level.id??entry.level._id)===populationLevel?.levelId);
  let selected=explicit;
  if(!selected) {
    const band=populationLevel?.elevationBand;
    if(!band || band.bottom!==band.top || !Number.isFinite(band.bottom)) return null;
    for(const entry of levels) {
      if(band.bottom<entry.bottom||band.bottom>entry.top) continue;
      if(!selected||entry.bottom>selected.bottom) selected=entry;
    }
  }
  return selected ?? null;
}

function readNativeVisibility(level) {
  try {
    const visible=level.isVisible;
    return typeof visible==='boolean'?visible:null;
  } catch {
    return null;
  }
}
