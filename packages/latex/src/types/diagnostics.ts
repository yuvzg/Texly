import type { CompilationDiagnostic } from '@texly/shared';

export type DiagnosticSeverity = 'error' | 'warning' | 'info';

export interface ParseLogResult {
  diagnostics: CompilationDiagnostic[];
  errorCount: number;
  warningCount: number;
  pageCount?: number | undefined;
}

export interface ParseLogOptions {
  mainFile?: string | undefined;
  maxDiagnostics?: number | undefined;
}

