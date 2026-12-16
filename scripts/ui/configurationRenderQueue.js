// Purpose: Serialize asynchronous form injection while retaining the newest render.

/**
 * Coalesce render bursts independently for each configuration application.
 *
 * A running injection must check isCurrent() before inserting controls. Newer
 * requests replace the queued request; they do not overlap the running work.
 * The first caller waits for the queue to drain. Duplicate callers retain the
 * previous false result, and failures propagate after newer work is attempted.
 *
 * @param {Function} inject - Async form injection receiving options/isCurrent.
 * @returns {Function} Async request function.
 */
export function createConfigurationRenderQueue(inject) {
  const pending = new WeakMap();

  return async function schedule(options) {
    const application = options?.application;
    if (!application || typeof application !== 'object') return false;
    const request = {options};
    const active = pending.get(application);
    if (active) {
      active.latest = request;
      active.next = request;
      return false;
    }

    const state = {latest: request, next: request};
    pending.set(application, state);
    let inserted = false, failed = false, firstError;
    try {
      while (state.next) {
        const current = state.next;
        state.next = null;
        try {
          const result = await inject({...current.options,
            isCurrent: () => pending.get(application) === state && state.latest === current});
          inserted = result === true || inserted;
        } catch (error) {
          if (!failed) firstError = error;
          failed = true;
        }
      }
      if (failed) throw firstError;
      return inserted;
    } finally {
      pending.delete(application);
    }
  };
}
