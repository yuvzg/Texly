/**
 * Symbol extraction types for labels, references, citations, packages, and macros.
 */

export type SymbolKind =
  | 'label'
  | 'reference'
  | 'citation'
  | 'package'
  | 'macro_definition'
  | 'environment_definition'
  | 'file_input'
  | 'figure'
  | 'bibliography_resource';

export interface DocumentSymbol {
  kind: SymbolKind;
  name: string; // Key or macro name
  file?: string | undefined; // File path where the symbol was found
  line: number; // 1-based line number
  column: number; // 1-based column number
  context?: string | undefined; // Optional context or enclosing environment
  options?: string[] | undefined; // Optional arguments (e.g. package options)
}

export interface ProjectSymbols {
  labels: Map<string, DocumentSymbol[]>; // label name -> declarations
  references: DocumentSymbol[]; // all \ref, \eqref, etc.
  citations: DocumentSymbol[]; // all \cite keys used
  bibKeys: Set<string>; // keys declared in .bib files
  packages: Map<string, DocumentSymbol[]>; // package name -> declarations
  macros: Map<string, DocumentSymbol[]>; // macro name -> definitions
  fileInputs: DocumentSymbol[]; // \input, \include, etc.
  figures: DocumentSymbol[]; // \includegraphics files
}
