// Undo and redo over immutable snapshots. Pure.

const LIMIT = 100;

export function createHistory(initial) {
  let past = [];
  let present = initial;
  let future = [];

  return {
    get current() {
      return present;
    },
    get canUndo() {
      return past.length > 0;
    },
    get canRedo() {
      return future.length > 0;
    },
    push(state) {
      past = [...past, present].slice(-LIMIT);
      present = state;
      future = [];
      return present;
    },
    /** Replaces the current state without an undo step (e.g. live colour picking). */
    replace(state) {
      present = state;
      return present;
    },
    undo() {
      if (!past.length) return present;
      future = [present, ...future];
      present = past.at(-1);
      past = past.slice(0, -1);
      return present;
    },
    redo() {
      if (!future.length) return present;
      past = [...past, present];
      present = future[0];
      future = future.slice(1);
      return present;
    },
  };
}
