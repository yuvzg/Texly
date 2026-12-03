import type { Token, Position } from '../types/tokens.js';

export interface TokenizeOptions {
  includeWhitespace?: boolean | undefined;
  verbatimEnvironments?: string[] | undefined;
}

const DEFAULT_VERBATIM_ENVS = new Set([
  'verbatim',
  'verbatim*',
  'Verbatim',
  'lstlisting',
  'minted',
  'comment',
  'alltt',
]);

const ESCAPED_CHARS = new Set(['%', '{', '}', '$', '&', '#', '_', '^', '~', '\\']);

export class LatexScanner {
  private input: string;
  private len: number;
  private offset: number = 0;
  private line: number = 1;
  private col: number = 1;
  private verbatimEnvs: Set<string>;

  constructor(input: string, options?: TokenizeOptions) {
    this.input = input;
    this.len = input.length;
    this.verbatimEnvs = options?.verbatimEnvironments
      ? new Set(options.verbatimEnvironments)
      : DEFAULT_VERBATIM_ENVS;
  }

  private currentPos(): Position {
    return { offset: this.offset, line: this.line, column: this.col };
  }

  private advance(count = 1): void {
    for (let i = 0; i < count && this.offset < this.len; i++) {
      if (this.input.charAt(this.offset) === '\n') {
        this.line++;
        this.col = 1;
      } else {
        this.col++;
      }
      this.offset++;
    }
  }

  private peek(ahead = 0): string {
    const idx = this.offset + ahead;
    if (idx >= this.len) return '';
    return this.input.charAt(idx);
  }

  private isAlpha(char: string): boolean {
    return (char >= 'a' && char <= 'z') || (char >= 'A' && char <= 'Z');
  }

  public tokenize(): Token[] {
    const tokens: Token[] = [];

    while (this.offset < this.len) {
      const char = this.peek();

      // 1. Comments: % starts comment until end of line
      if (char === '%') {
        const startOffset = this.offset;
        const line = this.line;
        const column = this.col;
        let value = '';
        while (this.offset < this.len && this.peek() !== '\n') {
          value += this.peek();
          this.advance();
        }
        tokens.push({
          type: 'comment',
          value,
          start: startOffset,
          end: this.offset,
          line,
          column,
        });
        continue;
      }

      // 2. Whitespace / Newlines
      if (char === '\r' || char === '\n' || char === ' ' || char === '\t') {
        const startOffset = this.offset;
        const line = this.line;
        const column = this.col;
        let value = '';
        while (
          this.offset < this.len &&
          (this.peek() === ' ' ||
            this.peek() === '\t' ||
            this.peek() === '\r' ||
            this.peek() === '\n')
        ) {
          value += this.peek();
          this.advance();
        }
        tokens.push({
          type: 'whitespace',
          value,
          start: startOffset,
          end: this.offset,
          line,
          column,
        });
        continue;
      }

      // 3. Braces and Brackets
      if (char === '{') {
        const startOffset = this.offset;
        const line = this.line;
        const column = this.col;
        this.advance();
        tokens.push({
          type: 'open_brace',
          value: '{',
          start: startOffset,
          end: this.offset,
          line,
          column,
        });
        continue;
      }
      if (char === '}') {
        const startOffset = this.offset;
        const line = this.line;
        const column = this.col;
        this.advance();
        tokens.push({
          type: 'close_brace',
          value: '}',
          start: startOffset,
          end: this.offset,
          line,
          column,
        });
        continue;
      }
      if (char === '[') {
        const startOffset = this.offset;
        const line = this.line;
        const column = this.col;
        this.advance();
        tokens.push({
          type: 'open_bracket',
          value: '[',
          start: startOffset,
          end: this.offset,
          line,
          column,
        });
        continue;
      }
      if (char === ']') {
        const startOffset = this.offset;
        const line = this.line;
        const column = this.col;
        this.advance();
        tokens.push({
          type: 'close_bracket',
          value: ']',
          start: startOffset,
          end: this.offset,
          line,
          column,
        });
        continue;
      }

      // 4. Math delimiter $$ or $
      if (char === '$') {
        const startOffset = this.offset;
        const line = this.line;
        const column = this.col;
        if (this.peek(1) === '$') {
          this.advance(2);
          tokens.push({
            type: 'math_display_delimiter',
            value: '$$',
            start: startOffset,
            end: this.offset,
            line,
            column,
          });
        } else {
          this.advance(1);
          tokens.push({
            type: 'math_inline_delimiter',
            value: '$',
            start: startOffset,
            end: this.offset,
            line,
            column,
          });
        }
        continue;
      }

      // 5. Backslash command or escape or \(, \), \[, \]
      if (char === '\\') {
        const startOffset = this.offset;
        const line = this.line;
        const column = this.col;
        const nextChar = this.peek(1);

        if (!nextChar) {
          this.advance();
          tokens.push({
            type: 'text',
            value: '\\',
            start: startOffset,
            end: this.offset,
            line,
            column,
          });
          break;
        }

        // Special math delimiters: \(, \), \[, \]
        if (nextChar === '(') {
          this.advance(2);
          tokens.push({
            type: 'math_inline_delimiter',
            value: '\\(',
            start: startOffset,
            end: this.offset,
            line,
            column,
          });
          continue;
        }
        if (nextChar === ')') {
          this.advance(2);
          tokens.push({
            type: 'math_inline_delimiter',
            value: '\\)',
            start: startOffset,
            end: this.offset,
            line,
            column,
          });
          continue;
        }
        if (nextChar === '[') {
          this.advance(2);
          tokens.push({
            type: 'math_display_delimiter',
            value: '\\[',
            start: startOffset,
            end: this.offset,
            line,
            column,
          });
          continue;
        }
        if (nextChar === ']') {
          this.advance(2);
          tokens.push({
            type: 'math_display_delimiter',
            value: '\\]',
            start: startOffset,
            end: this.offset,
            line,
            column,
          });
          continue;
        }

        // Escaped characters: \%, \{, \}, \$, \&, \#, \_, \^, \~, \\
        if (ESCAPED_CHARS.has(nextChar)) {
          this.advance(2);
          tokens.push({
            type: 'escaped_char',
            value: `\\${nextChar}`,
            start: startOffset,
            end: this.offset,
            line,
            column,
          });
          continue;
        }

        // Letter command: \alpha, \begin, \section*, etc.
        if (this.isAlpha(nextChar)) {
          let cmd = '\\' + nextChar;
          this.advance(2);
          while (this.offset < this.len && this.isAlpha(this.peek())) {
            cmd += this.peek();
            this.advance();
          }
          if (this.peek() === '*') {
            cmd += '*';
            this.advance();
          }

          tokens.push({
            type: 'command',
            value: cmd,
            start: startOffset,
            end: this.offset,
            line,
            column,
          });

          // Check for verbatim environment opening: \begin{verbatim} etc.
          if (cmd === '\\begin') {
            this.checkAndConsumeVerbatim(tokens);
          }
          continue;
        }

        // Single non-alphanumeric character command e.g. \, \! \' \" etc.
        this.advance(2);
        tokens.push({
          type: 'command',
          value: `\\${nextChar}`,
          start: startOffset,
          end: this.offset,
          line,
          column,
        });
        continue;
      }

      // 6. Generic text
      const startOffset = this.offset;
      const line = this.line;
      const column = this.col;
      let text = '';
      while (
        this.offset < this.len &&
        this.peek() !== '%' &&
        this.peek() !== '{' &&
        this.peek() !== '}' &&
        this.peek() !== '[' &&
        this.peek() !== ']' &&
        this.peek() !== '$' &&
        this.peek() !== '\\' &&
        this.peek() !== '\n' &&
        this.peek() !== '\r' &&
        this.peek() !== ' ' &&
        this.peek() !== '\t'
      ) {
        text += this.peek();
        this.advance();
      }

      if (text.length > 0) {
        tokens.push({
          type: 'text',
          value: text,
          start: startOffset,
          end: this.offset,
          line,
          column,
        });
      }
    }

    return tokens;
  }

  private checkAndConsumeVerbatim(tokens: Token[]): void {
    const savedOffset = this.offset;
    const savedLine = this.line;
    const savedCol = this.col;

    while (
      this.offset < this.len &&
      (this.peek() === ' ' || this.peek() === '\t' || this.peek() === '\n' || this.peek() === '\r')
    ) {
      this.advance();
    }

    if (this.peek() !== '{') {
      this.offset = savedOffset;
      this.line = savedLine;
      this.col = savedCol;
      return;
    }

    const braceStartOffset = this.offset;
    const braceLine = this.line;
    const braceCol = this.col;
    this.advance(); // consume '{'

    let envName = '';
    while (this.offset < this.len && this.peek() !== '}' && this.peek() !== '\n') {
      envName += this.peek();
      this.advance();
    }

    if (this.peek() !== '}' || !this.verbatimEnvs.has(envName.trim())) {
      this.offset = savedOffset;
      this.line = savedLine;
      this.col = savedCol;
      return;
    }

    const trimmedEnvName = envName.trim();
    const envStartOffset = braceStartOffset + 1;
    const envEndOffset = this.offset;
    const envLine = this.line;
    const envCol = this.col;

    this.advance(); // consume '}'
    const braceEndOffset = this.offset;

    tokens.push({
      type: 'open_brace',
      value: '{',
      start: braceStartOffset,
      end: braceStartOffset + 1,
      line: braceLine,
      column: braceCol,
    });
    tokens.push({
      type: 'text',
      value: trimmedEnvName,
      start: envStartOffset,
      end: envEndOffset,
      line: envLine,
      column: envCol,
    });
    tokens.push({
      type: 'close_brace',
      value: '}',
      start: envEndOffset,
      end: braceEndOffset,
      line: this.line,
      column: this.col,
    });

    const endMarker = `\\end{${trimmedEnvName}}`;
    const verbatimStartOffset = this.offset;
    const verbatimLine = this.line;
    const verbatimCol = this.col;
    let verbatimContent = '';

    while (this.offset < this.len) {
      if (this.input.startsWith(endMarker, this.offset)) {
        break;
      }
      verbatimContent += this.peek();
      this.advance();
    }

    if (verbatimContent.length > 0) {
      tokens.push({
        type: 'verbatim',
        value: verbatimContent,
        start: verbatimStartOffset,
        end: this.offset,
        line: verbatimLine,
        column: verbatimCol,
      });
    }

    if (this.input.startsWith(endMarker, this.offset)) {
      const endCmdStart = this.offset;
      const endLine = this.line;
      const endCol = this.col;
      this.advance(endMarker.length);

      tokens.push({
        type: 'command',
        value: '\\end',
        start: endCmdStart,
        end: endCmdStart + 4,
        line: endLine,
        column: endCol,
      });
      tokens.push({
        type: 'open_brace',
        value: '{',
        start: endCmdStart + 4,
        end: endCmdStart + 5,
        line: endLine,
        column: endCol + 4,
      });
      tokens.push({
        type: 'text',
        value: trimmedEnvName,
        start: endCmdStart + 5,
        end: endCmdStart + 5 + trimmedEnvName.length,
        line: endLine,
        column: endCol + 5,
      });
      tokens.push({
        type: 'close_brace',
        value: '}',
        start: endCmdStart + 5 + trimmedEnvName.length,
        end: this.offset,
        line: this.line,
        column: this.col,
      });
    }
  }
}

export function tokenizeLatex(input: string, options?: TokenizeOptions): Token[] {
  const scanner = new LatexScanner(input, options);
  return scanner.tokenize();
}
