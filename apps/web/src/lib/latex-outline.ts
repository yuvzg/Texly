/**
 * Compatibility bridge for LaTeX document outline utilities.
 * Implementations are maintained modularly in @/features/editor/outline.
 */

export {
  type SectionCommand,
  type OutlineItem,
  type OutlineParser,
} from '@/features/editor/outline/types';

export { sanitizeLatexTitle } from '@/features/editor/outline/title-cleaner';

export {
  COMMAND_LEVELS,
  RegexOutlineParser,
  defaultOutlineParser,
  extractBraceContent,
} from '@/features/editor/outline/outline-parser';

export {
  buildOutlineTree,
  getLatexOutline,
  getLatexOutline as parseLatexOutline,
} from '@/features/editor/outline/outline-service';
