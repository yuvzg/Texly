export type ValidationSeverity = 'error' | 'warning' | 'info';

export type ValidatorCode =
  | 'V1_BRACE_BALANCE'
  | 'V2_ENV_MATCHING'
  | 'V3_MATH_DELIMITERS'
  | 'V4_DOCUMENT_SKELETON'
  | 'V5_PACKAGE_COHERENCE'
  | 'V6_REMOVED_LABELS'
  | 'V7_REMOVED_CITATIONS'
  | 'V8_UNRESOLVED_REFS'
  | 'V9_SCOPE_BOUNDARY'
  | 'V10_MASS_DELETION'
  | 'V11_DANGEROUS_PRIMITIVES'
  | 'V12_FORMAT_OVERSIZE'
  | 'V13_ENGINE_COHERENCE';

export interface ValidationIssue {
  code: ValidatorCode;
  severity: ValidationSeverity;
  message: string;
  line?: number | undefined;
  col?: number | undefined;
  details?: Record<string, unknown> | undefined;
}

export interface SelectionRange {
  startLine: number;
  startCol: number;
  endLine: number;
  endCol: number;
}

export interface ValidationInput {
  baseContent: string;
  proposedContent: string;
  scope?: 'file' | 'selection' | 'project' | undefined;
  selectionRange?: SelectionRange | undefined;
  projectFiles?: Record<string, string> | undefined;
  bibFiles?: Record<string, string> | undefined;
  engine?: 'pdflatex' | 'xelatex' | 'lualatex' | undefined;
  promptIntent?: string | undefined;
  maxSizeBytes?: number | undefined;
}

export interface ValidationReport {
  isValid: boolean;
  issues: ValidationIssue[];
  errorCount: number;
  warningCount: number;
  infoCount: number;
}

export type ValidatorFn = (input: ValidationInput) => ValidationIssue[];
