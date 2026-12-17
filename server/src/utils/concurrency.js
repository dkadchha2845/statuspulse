/**
 * Runs `task` for every item with at most `limit` tasks running at the same time
 * (a small worker pool). Each worker takes the next item when it finishes one.
 */
export async function forEachWithConcurrency(items, limit, task) {
  let next = 0;

  async function worker() {
    while (next < items.length) {
      const item = items[next];
      next += 1;
      await task(item);
    }
  }

  const workerCount = Math.min(limit, items.length);
  await Promise.all(Array.from({ length: workerCount }, worker));
}
