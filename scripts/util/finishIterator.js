// scripts/util/finishIterator.js
// Purpose: Preserve synchronous construction APIs backed by resumable work.
export function finishIterator(iterator) {
  let step;
  do { step = iterator.next(); } while (!step.done);
  return step.value;
}
