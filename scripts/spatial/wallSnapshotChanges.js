// scripts/spatial/wallSnapshotChanges.js
// Purpose: Replace changed wall entries while preserving immutable untouched entries and ordering.
const identities=new WeakMap(),changesBySnapshot=new WeakMap(),objectArrays=new WeakSet();

/** Only this builder establishes provenance; tokens do not retain old snapshot arrays. */
export function getWallSnapshotChanges(entries,previous) {
  const changes=changesBySnapshot.get(entries);
  return changes && changes.previous===identities.get(previous) ? changes.entries : null;
}
export const isKnownWallObjectArray=entries=>objectArrays.has(entries);

export function replaceWallSnapshotEntries(entries,replacements,wallId=entry=>entry.wallId) {
  if(!replacements.size)return entries;
  const remaining=new Map(replacements),result=[],changes=[];
  let changed=false;
  for(const entry of entries) {
    const id=wallId(entry);
    if(!remaining.has(id)) {result.push(entry);continue;}
    const replacement=remaining.get(id);remaining.delete(id);
    if(replacement)result.push(replacement);
    if(replacement!==entry) {changed=true;changes.push({previous:entry,next:replacement ?? null});}
  }
  for(const replacement of remaining.values())if(replacement) {result.push(replacement);changed=true;changes.push({previous:null,next:replacement});}
  if(!changed)return entries;
  Object.freeze(result);
  if(!identities.has(entries))identities.set(entries,{});
  changesBySnapshot.set(result,{previous:identities.get(entries),entries:Object.freeze(changes.map(Object.freeze))});
  const candidates=objectArrays.has(entries) ? changes.map(change=>change.next).filter(Boolean) : result;
  if(candidates.every(entry=>entry && typeof entry==='object' && !Array.isArray(entry)))objectArrays.add(result);
  return result;
}
