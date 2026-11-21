import { describe, it, expect } from 'vitest';
import { parseLatex } from '../src/parser/ast-parser.js';

describe('LaTeX AST Parser', () => {
  it('parses commands with grouped and optional arguments', () => {
    const ast = parseLatex('\\documentclass[11pt,a4paper]{article}');
    expect(ast.type).toBe('root');
    const cmdNode = ast.children.find((c) => c.type === 'command');
    expect(cmdNode).toBeDefined();
    if (cmdNode && cmdNode.type === 'command') {
      expect(cmdNode.name).toBe('documentclass');
      expect(cmdNode.args.length).toBe(2);
      expect(cmdNode.args[0]?.type).toBe('optional_arg');
      expect(cmdNode.args[1]?.type).toBe('group');
    }
  });

  it('parses environments and their children', () => {
    const ast = parseLatex('\\begin{itemize}\n  \\item First\n\\end{itemize}');
    const envNode = ast.children.find((c) => c.type === 'environment');
    expect(envNode).toBeDefined();
    if (envNode && envNode.type === 'environment') {
      expect(envName(envNode)).toBe('itemize');
      expect(envNode.closed).toBe(true);
      const itemCmd = envNode.children.find((c) => c.type === 'command');
      expect(itemCmd).toBeDefined();
    }

    function envName(node: { name: string }) {
      return node.name;
    }
  });

  it('parses math nodes', () => {
    const ast = parseLatex('$E = mc^2$ and \\[ a^2 + b^2 = c^2 \\]');
    const mathNodes = ast.children.filter((c) => c.type === 'math');
    expect(mathNodes.length).toBe(2);
    if (mathNodes[0]?.type === 'math') {
      expect(mathNodes[0].display).toBe(false);
      expect(mathNodes[0].closed).toBe(true);
    }
    if (mathNodes[1]?.type === 'math') {
      expect(mathNodes[1].display).toBe(true);
      expect(mathNodes[1].closed).toBe(true);
    }
  });

  it('parses comments and text', () => {
    const ast = parseLatex('Hello World % A greeting');
    const comment = ast.children.find((c) => c.type === 'comment');
    expect(comment).toBeDefined();
  });
});

