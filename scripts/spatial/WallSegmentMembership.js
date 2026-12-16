// scripts/spatial/WallSegmentMembership.js
// Purpose: Retain snapshot membership and ordering while copying only buckets touched by edits.
// Geometry and collision policy remain with the caller.
const hashes=new WeakMap();let nextHash=0;
const BUCKET_COUNT=64;
const bucketOf=key=>{let hash=hashes.get(key);if(hash===undefined)hashes.set(key,hash=nextHash++%BUCKET_COUNT);return hash;};

export class WallSegmentMembership {
  constructor() {this.buckets=new Array(BUCKET_COUNT);this.owned=new Set();this.size=0;}
  fork() {
    const result=new WallSegmentMembership();
    result.buckets=this.buckets.slice();result.size=this.size;
    this.owned.clear();return result;
  }
  get(key) {return this.buckets[hashes.get(key)]?.get(key);}
  has(key) {return this.buckets[hashes.get(key)]?.has(key) ?? false;}
  set(key,value) {
    const index=bucketOf(key),bucket=this.writeBucket(index);
    if(!bucket.has(key))this.size++;
    bucket.set(key,value);return this;
  }
  delete(key) {
    const index=hashes.get(key);
    if(!this.buckets[index]?.has(key))return false;
    this.writeBucket(index).delete(key);this.size--;return true;
  }
  writeBucket(index) {
    if(!this.owned.has(index)) {
      this.buckets[index]=new Map(this.buckets[index]);this.owned.add(index);
    }
    return this.buckets[index];
  }
}
