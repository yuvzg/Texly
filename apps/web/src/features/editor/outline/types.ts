/**
 * Types and interfaces for the LaTeX document outline.
 * Complies with UI_UX_SPECIFICATION.md Section 3.A and establishes the Phase 10 integration boundary.
 */

export type SectionCommand =
  | 'part'
  | 'chapter'
  | 'section'
  | 'subsection'
  | 'subsubsection'
  | 'paragraph';

export interface OutlineItem {
  id: string;
  title: string;
  rawTitle: string;
  level: number;
  line: number;
  column?: number | undefined;
  command: SectionCommand;
  isStarred?: boolean | undefined;
  children?: OutlineItem[] | undefined;
}

/**
 * Outline parser interface for Phase 10 integration boundary.
 * Allows seamless replacement with packages/latex AST parser when available.
 */
export interface OutlineParser {
  name: string;
  parse(content: string): OutlineItem[];
}

