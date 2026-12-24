/**
 * The workers that still have work. Firefox ends a worker when only waiting code refers to it, and then the
 * answer never comes. This list keeps each worker until its owner ends it.
 */
const inUse = new Set<Worker>();

export function keep(worker: Worker): Worker {
  inUse.add(worker);
  return worker;
}

export function end(worker: Worker): void {
  inUse.delete(worker);
  worker.terminate();
}
