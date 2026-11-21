/**
 * Token definitions for the LaTeX scanner and tokenizer.
 */

export type TokenType =
  | 'command' // \section, \textbf, \alpha
  | 'escaped_char' // \%, \{, \}, \_, \\, etc.
  | 'comment' // % comment text
  | 'open_brace' // {
  | 'close_brace' // }
  | 'open_bracket' // [
  | 'close_bracket' // ]
  | 'math_inline_delimiter' // $ or \( or \)
  | 'math_display_delimiter' // $$ or \[ or \]
  | 'verbatim' // Raw content inside verbatim/lstlisting
  | 'whitespace' // Spaces, tabs, newlines
  | 'text'; // Ordinary text characters

export interface Position {
  line: number; // 1-based line number
  column: number; // 1-based column number
  offset: number; // 0-based character index
}

export interface Token {
  type: TokenType;
  value: string;
  start: number; // 0-based start character offset
  end: number; // 0-based end character offset
  line: number; // 1-based line number
  column: number; // 1-based column number
}

