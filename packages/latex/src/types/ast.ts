/**
 * AST node types for parsed LaTeX structures.
 */

import type { Position } from './tokens.js';

export type ASTNodeType =
  | 'root'
  | 'text'
  | 'command'
  | 'environment'
  | 'group'
  | 'optional_arg'
  | 'math'
  | 'verbatim'
  | 'comment';

export interface BaseASTNode {
  type: ASTNodeType;
  start: Position;
  end: Position;
}

export interface RootNode extends BaseASTNode {
  type: 'root';
  children: ASTNode[];
}

export interface TextNode extends BaseASTNode {
  type: 'text';
  value: string;
}

export interface CommandNode extends BaseASTNode {
  type: 'command';
  name: string; // Command name without leading backslash (e.g. 'section')
  args: (GroupNode | OptionalArgNode)[];
}

export interface EnvironmentNode extends BaseASTNode {
  type: 'environment';
  name: string; // Environment name (e.g. 'equation', 'figure')
  args: (GroupNode | OptionalArgNode)[];
  children: ASTNode[];
  closed: boolean;
}

export interface GroupNode extends BaseASTNode {
  type: 'group';
  children: ASTNode[];
  closed: boolean;
}

export interface OptionalArgNode extends BaseASTNode {
  type: 'optional_arg';
  children: ASTNode[];
  closed: boolean;
}

export interface MathNode extends BaseASTNode {
  type: 'math';
  display: boolean;
  raw: string;
  closed: boolean;
}

export interface VerbatimNode extends BaseASTNode {
  type: 'verbatim';
  environmentName: string;
  content: string;
  closed: boolean;
}

export interface CommentNode extends BaseASTNode {
  type: 'comment';
  value: string;
}

export type ASTNode =
  | RootNode
  | TextNode
  | CommandNode
  | EnvironmentNode
  | GroupNode
  | OptionalArgNode
  | MathNode
  | VerbatimNode
  | CommentNode;

