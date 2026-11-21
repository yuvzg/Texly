import type { OutlineItem } from '../types/outline.js';

/**
 * Builds a hierarchical tree from a flat list of outline items based on section levels.
 */
export function buildOutlineTree(items: OutlineItem[]): OutlineItem[] {
  if (items.length === 0) return [];

  const root: OutlineItem[] = [];
  const stack: OutlineItem[] = [];

  for (const rawItem of items) {
    const item: OutlineItem = {
      ...rawItem,
      children: [],
    };

    while (stack.length > 0) {
      const top = stack[stack.length - 1];
      if (top && top.level >= item.level) {
        stack.pop();
      } else {
        break;
      }
    }

    if (stack.length === 0) {
      root.push(item);
    } else {
      const parent = stack[stack.length - 1];
      if (parent) {
        if (!parent.children) {
          parent.children = [];
        }
        parent.children.push(item);
      }
    }

    stack.push(item);
  }

  return root;
}
