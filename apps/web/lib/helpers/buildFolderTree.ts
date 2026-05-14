import type { FolderResource } from '@hrm/types';

export interface FolderNode {
  id: string;
  name: string;
  parent_id: string | null;
  color: string;
  is_private: boolean;
  children: FolderNode[];
  childrenCount: number;
  documentsCount: number;
  /** Set when parent_id references a folder absent from the input list. */
  _orphan?: true;
}

/**
 * Pure helper — converts the flat folder list returned by
 * `GET /admin/folders?include_descendants=true` into a nested tree.
 *
 * Orphan handling: a folder whose `parent_id` does not exist in the input
 * list is surfaced at the top level with `_orphan: true` so the UI can flag
 * the data inconsistency without breaking rendering.
 */
export function buildFolderTree(folders: FolderResource[]): FolderNode[] {
  const byId = new Map<string, FolderNode>();
  for (const f of folders) {
    byId.set(f.id, {
      id: f.id,
      name: f.name,
      parent_id: f.parent_id,
      color: f.color,
      is_private: f.is_private,
      children: [],
      childrenCount: f.children_count,
      documentsCount: f.documents_count,
    });
  }

  const roots: FolderNode[] = [];
  for (const f of folders) {
    const node = byId.get(f.id)!;
    if (f.parent_id == null) {
      roots.push(node);
      continue;
    }
    const parent = byId.get(f.parent_id);
    if (parent) {
      parent.children.push(node);
    } else {
      // Parent not in the input list — surface as orphan at root.
      node._orphan = true;
      roots.push(node);
    }
  }

  const sortByName = (a: FolderNode, b: FolderNode) =>
    a.name.localeCompare(b.name);
  const sortRecursive = (nodes: FolderNode[]) => {
    nodes.sort(sortByName);
    for (const n of nodes) sortRecursive(n.children);
  };
  sortRecursive(roots);
  return roots;
}
