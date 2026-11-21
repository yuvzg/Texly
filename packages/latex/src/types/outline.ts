/**
 * Document outline types for sections and document structure.
 */

export type SectionCommand =
  | 'part'
  | 'chapter'
  | 'section'
  | 'subsection'
  | 'subsubsection'
  | 'paragraph'
  | 'subparagraph';

export interface OutlineItem {
  id: string;
  title: string;
  rawTitle: string;
  level: number; // 0 for part/chapter, 1 for section, etc.
  line: number; // 1-based source line
  column?: number | undefined; // 1-based source column
  command: SectionCommand;
  isStarred?: boolean | undefined;
  children?: OutlineItem[] | undefined;
}

export interface OutlineParser {
  name: string;
  parse(content: string): OutlineItem[];
}
