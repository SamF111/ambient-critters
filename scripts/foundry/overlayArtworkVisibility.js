// Purpose: keep Interface effects from revealing sources beneath native floor artwork.

/**
 * Primary bodies already composite beneath elevated artwork. Interface effects
 * need a separate source-point check. Use Foundry's public cached alpha hit test;
 * do not read image pixels, retain results across movement, or borrow PIXI masks.
 * Older Foundry versions without native levelTextures retain their behaviour.
 */
export function isOverlaySourceCoveredByArtwork(point, elevation, canvas=globalThis.canvas) {
  if(!Number.isFinite(point?.x)||!Number.isFinite(point?.y)||!Number.isFinite(elevation)) return false;
  const textures=canvas?.primary?.levelTextures;
  if(!Array.isArray(textures)) return false;
  for(const mesh of textures) {
    if(mesh?.destroyed===true||mesh?.visible===false||mesh?.renderable===false||
      mesh?.alpha===0||mesh?.worldAlpha===0||!(mesh?.elevation>elevation)||
      typeof mesh?.containsCanvasPoint!=='function') continue;
    if(mesh.containsCanvasPoint(point)) return true;
  }
  return false;
}
