/**
 * Preamble analysis types for document classes, packages, and configuration.
 */

export interface DocumentClassDeclaration {
  name: string;
  options: string[];
  line: number;
}

export interface PackageDeclaration {
  name: string;
  options: string[];
  line: number;
}

export interface MacroDefinition {
  name: string;
  paramCount: number;
  line: number;
  commandType: 'newcommand' | 'renewcommand' | 'def' | 'DeclareRobustCommand';
}

export interface DocumentMetadata {
  title?: string | undefined;
  author?: string | undefined;
  date?: string | undefined;
}

export interface PreambleIssue {
  severity: 'error' | 'warning';
  code: string;
  message: string;
  package?: string | undefined;
  line?: number | undefined;
}

export interface PreambleAnalysis {
  documentClass?: DocumentClassDeclaration | undefined;
  packages: PackageDeclaration[];
  macros: MacroDefinition[];
  metadata: DocumentMetadata;
  issues: PreambleIssue[];
  rawPreamble: string;
}

