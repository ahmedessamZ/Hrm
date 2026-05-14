const MAX_CYCLE_DEPTH = 50;

/**
 * Detects whether setting `newManagerId` as the manager of `userId` would create
 * a circular reporting chain via BFS upward traversal.
 *
 * Returns true if a cycle would be created (including self-reference).
 * Short-circuits at MAX_CYCLE_DEPTH to guard against pathological org trees.
 */
export async function wouldCreateCycle(
  userId: string,
  newManagerId: string,
  getUserManager: (id: string) => Promise<string | null>,
): Promise<boolean> {
  if (userId === newManagerId) return true;

  const visited = new Set<string>();
  let current: string | null = newManagerId;
  let depth = 0;

  while (current !== null && depth < MAX_CYCLE_DEPTH) {
    if (current === userId) return true;
    if (visited.has(current)) break;
    visited.add(current);
    current = await getUserManager(current);
    depth++;
  }

  return false;
}
