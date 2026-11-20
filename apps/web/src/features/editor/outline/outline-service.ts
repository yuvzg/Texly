/**
 * Document Outline service for Texly.
 * Provides hierarchical outline building, parsing with pluggable parsers, and caching.
 */

import type { OutlineItem, OutlineParser } from './types';
import { defaultOutlineParser } from './outline-parser';

/**
 * Builds a nested hierarchical tree from a flat list of OutlineItems based on their level.
 */
export function buildOutlineTree(items: OutlineItem[]): OutlineItem[] {
  const root: OutlineItem[] = [];
  const stack: OutlineItem[] = [];

  for (const item of items) {
    const node: OutlineItem = { ...item, children: [] };

    while (stack.length > 0 && stack[stack.length - 1]!.level >= node.level) {
      stack.pop();
    }

    if (stack.length === 0) {
      root.push(node);
    } else {
      const parent = stack[stack.length - 1]!;
      if (!parent.children) {
        parent.children = [];
      }
      parent.children.push(node);
    }

    stack.push(node);
  }

  return root;
}

/**
 * Parses LaTeX document content into outline items using the provided or default parser.
 */
export function getLatexOutline(
  content: string,
  parser: OutlineParser = defaultOutlineParser,
): OutlineItem[] {
  return parser.parse(content);
}

