const projectLocks = new Map<string, Promise<void>>();

/**
 * Serializes check-then-create run/drain critical sections within this
 * single Node process. SQLite deployments are single-instance in this demo.
 */
export function withProjectRunLock<T>(projectId: string, task: () => Promise<T>): Promise<T> {
  const previous = projectLocks.get(projectId) ?? Promise.resolve();
  const result = previous.then(task, task);
  const tail = result.then(() => undefined, () => undefined);

  projectLocks.set(projectId, tail);
  void tail.finally(() => {
    if (projectLocks.get(projectId) === tail) projectLocks.delete(projectId);
  });

  return result;
}
