import type {
  ASTNode,
  RootNode,
  CommandNode,
  EnvironmentNode,
  GroupNode,
  OptionalArgNode,
  MathNode,
  VerbatimNode,
  CommentNode,
  TextNode,
} from '../types/ast.js';
import type { Token, Position } from '../types/tokens.js';
import { tokenizeLatex } from '../tokenizer/scanner.js';

function startPos(token: Token): Position {
  return { offset: token.start, line: token.line, column: token.column };
}

function endPos(token: Token): Position {
  return { offset: token.end, line: token.line, column: token.column + (token.end - token.start) };
}

export class LatexAstParser {
  private tokens: Token[];
  private idx: number = 0;
  private len: number;

  constructor(tokens: Token[]) {
    this.tokens = tokens;
    this.len = tokens.length;
  }

  private peek(): Token | undefined {
    return this.tokens[this.idx];
  }

  private advance(): Token {
    const token = this.tokens[this.idx];
    this.idx++;
    return token!;
  }

  public parse(): RootNode {
    const firstToken = this.tokens[0];
    const lastToken = this.tokens[this.tokens.length - 1];
    const sPos: Position = firstToken ? startPos(firstToken) : { offset: 0, line: 1, column: 1 };
    const children = this.parseNodesUntil();
    const ePos: Position = lastToken ? endPos(lastToken) : { offset: 0, line: 1, column: 1 };

    return {
      type: 'root',
      children,
      start: sPos,
      end: ePos,
    };
  }

  private parseNodesUntil(stopPredicate?: (token: Token) => boolean): ASTNode[] {
    const nodes: ASTNode[] = [];

    while (this.idx < this.len) {
      const token = this.peek();
      if (!token) break;
      if (stopPredicate && stopPredicate(token)) {
        break;
      }

      const node = this.parseNextNode();
      if (node) {
        nodes.push(node);
      }
    }

    return nodes;
  }

  private parseNextNode(): ASTNode | null {
    if (this.idx >= this.len) return null;
    const token = this.peek();
    if (!token) return null;

    // 1. Comments
    if (token.type === 'comment') {
      this.advance();
      const node: CommentNode = {
        type: 'comment',
        value: token.value,
        start: startPos(token),
        end: endPos(token),
      };
      return node;
    }

    // 2. Whitespace
    if (token.type === 'whitespace') {
      this.advance();
      const node: TextNode = {
        type: 'text',
        value: token.value,
        start: startPos(token),
        end: endPos(token),
      };
      return node;
    }

    // 3. Braced group { ... }
    if (token.type === 'open_brace') {
      const openToken = this.advance();
      const children = this.parseNodesUntil((t) => t.type === 'close_brace');
      let closed = false;
      let ePosition = endPos(openToken);

      const nextToken = this.peek();
      if (nextToken && nextToken.type === 'close_brace') {
        const closeToken = this.advance();
        closed = true;
        ePosition = endPos(closeToken);
      }

      const node: GroupNode = {
        type: 'group',
        children,
        closed,
        start: startPos(openToken),
        end: ePosition,
      };
      return node;
    }

    // 4. Bracketed optional argument [ ... ]
    if (token.type === 'open_bracket') {
      const openToken = this.advance();
      const children = this.parseNodesUntil((t) => t.type === 'close_bracket');
      let closed = false;
      let ePosition = endPos(openToken);

      const nextToken = this.peek();
      if (nextToken && nextToken.type === 'close_bracket') {
        const closeToken = this.advance();
        closed = true;
        ePosition = endPos(closeToken);
      }

      const node: OptionalArgNode = {
        type: 'optional_arg',
        children,
        closed,
        start: startPos(openToken),
        end: ePosition,
      };
      return node;
    }

    // 5. Verbatim block
    if (token.type === 'verbatim') {
      this.advance();
      const node: VerbatimNode = {
        type: 'verbatim',
        environmentName: 'verbatim',
        content: token.value,
        closed: true,
        start: startPos(token),
        end: endPos(token),
      };
      return node;
    }

    // 6. Math delimiters: $, $$, \(, \), \[, \]
    if (token.type === 'math_inline_delimiter' || token.type === 'math_display_delimiter') {
      const openMathToken = this.advance();
      const isDisplay =
        openMathToken.value === '$$' || openMathToken.value === '\\[';
      const isBracket = openMathToken.value === '\\[';
      const isParen = openMathToken.value === '\\(';

      const rawMath = '';
      const _children = this.parseNodesUntil((t) => {
        if (isBracket) return t.value === '\\]';
        if (isParen) return t.value === '\\)';
        if (isDisplay) return t.value === '$$';
        return t.value === '$';
      });

      let closed = false;
      let ePosition = endPos(openMathToken);

      const closeToken = this.peek();
      if (closeToken) {
        this.advance();
        closed = true;
        ePosition = endPos(closeToken);
      }

      const node: MathNode = {
        type: 'math',
        display: isDisplay,
        raw: rawMath,
        closed,
        start: startPos(openMathToken),
        end: ePosition,
      };
      return node;
    }

    // 7. Commands: \begin, \end, \foo, etc.
    if (token.type === 'command') {
      const cmdToken = this.advance();

      // Check if it's \begin{env}
      if (cmdToken.value === '\\begin') {
        return this.parseEnvironment(cmdToken);
      }

      // Check if it's \end{env} outside of parsed environment (orphan end)
      if (cmdToken.value === '\\end') {
        const node: CommandNode = {
          type: 'command',
          name: 'end',
          args: [],
          start: startPos(cmdToken),
          end: endPos(cmdToken),
        };
        return node;
      }

      const args: (GroupNode | OptionalArgNode)[] = [];
      let ePosition = endPos(cmdToken);

      while (this.idx < this.len) {
        const next = this.peek();
        if (next && (next.type === 'open_bracket' || next.type === 'open_brace')) {
          const argNode = this.parseNextNode();
          if (argNode && (argNode.type === 'group' || argNode.type === 'optional_arg')) {
            args.push(argNode);
            ePosition = argNode.end;
          }
        } else {
          break;
        }
      }

      const name = cmdToken.value.startsWith('\\')
        ? cmdToken.value.slice(1)
        : cmdToken.value;

      const node: CommandNode = {
        type: 'command',
        name,
        args,
        start: startPos(cmdToken),
        end: ePosition,
      };
      return node;
    }

    // 8. Escaped characters: \%, \{, etc.
    if (token.type === 'escaped_char') {
      this.advance();
      const node: TextNode = {
        type: 'text',
        value: token.value,
        start: startPos(token),
        end: endPos(token),
      };
      return node;
    }

    // 9. Raw text
    this.advance();
    return {
      type: 'text',
      value: token.value,
      start: startPos(token),
      end: endPos(token),
    };
  }

  private parseEnvironment(beginToken: Token): EnvironmentNode {
    let envName = 'unknown';
    const envArgs: (GroupNode | OptionalArgNode)[] = [];

    const peekToken = this.peek();
    if (peekToken && peekToken.type === 'open_brace') {
      const braceNode = this.parseNextNode() as GroupNode | null;
      if (braceNode && braceNode.children) {
        envName = braceNode.children
          .filter((c) => c.type === 'text')
          .map((c) => (c as TextNode).value)
          .join('')
          .trim();
      }
    }

    while (this.idx < this.len) {
      const next = this.peek();
      if (next && (next.type === 'open_bracket' || next.type === 'open_brace')) {
        const argNode = this.parseNextNode();
        if (argNode && (argNode.type === 'group' || argNode.type === 'optional_arg')) {
          envArgs.push(argNode);
        }
      } else {
        break;
      }
    }

    const children: ASTNode[] = [];
    let closed = false;
    let ePosition = endPos(beginToken);

    while (this.idx < this.len) {
      const token = this.peek();
      if (!token) break;

      if (token.type === 'command' && token.value === '\\end') {
        const token1 = this.tokens[this.idx + 1];
        let isMatch = false;
        if (token1 && token1.type === 'open_brace') {
          let checkIdx = this.idx + 2;
          let closeEnvName = '';
          while (checkIdx < this.len) {
            const t = this.tokens[checkIdx];
            if (!t || t.type === 'close_brace') break;
            closeEnvName += t.value;
            checkIdx++;
          }
          if (closeEnvName.trim() === envName) {
            isMatch = true;
          }
        }

        if (isMatch) {
          this.advance(); // consume \end
          const nextAfterEnd = this.peek();
          if (nextAfterEnd && nextAfterEnd.type === 'open_brace') {
            const closeBraceNode = this.parseNextNode();
            if (closeBraceNode) {
              ePosition = closeBraceNode.end;
              closed = true;
            }
          }
          break;
        }
      }

      const child = this.parseNextNode();
      if (child) {
        children.push(child);
        ePosition = child.end;
      }
    }

    return {
      type: 'environment',
      name: envName,
      args: envArgs,
      children,
      closed,
      start: startPos(beginToken),
      end: ePosition,
    };
  }
}

export function parseLatex(input: string | Token[]): RootNode {
  const tokens = typeof input === 'string' ? tokenizeLatex(input) : input;
  const parser = new LatexAstParser(tokens);
  return parser.parse();
}
