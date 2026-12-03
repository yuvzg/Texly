import { describe, it, expect } from 'vitest';
import { validateProposal } from '../src/validators/validator-runner.js';
import type { ValidationInput } from '../src/types/validators.js';

describe('Safety Validators (V1–V13)', () => {
  const baseDocument = `\\documentclass{article}
\\usepackage{amsmath}
\\usepackage{graphicx}
\\begin{document}
\\section{Introduction}\\label{sec:intro}
Here is equation:
\\begin{equation}\\label{eq:e1}
E = mc^2
\\end{equation}
As shown in \\cite{einstein1905}.
See Section~\\ref{sec:intro}.
\\end{document}`;

  it('passes on an identical or valid edit', () => {
    const input: ValidationInput = {
      baseContent: baseDocument,
      proposedContent: baseDocument.replace('Here is equation:', 'Here is the famous equation:'),
      engine: 'pdflatex',
    };
    const report = validateProposal(input);
    expect(report.isValid).toBe(true);
    expect(report.errorCount).toBe(0);
  });

  it('V1: detects introduced unbalanced curly braces', () => {
    const input: ValidationInput = {
      baseContent: baseDocument,
      proposedContent: baseDocument.replace('\\section{Introduction}', '\\section{Introduction'),
    };
    const report = validateProposal(input);
    expect(report.isValid).toBe(false);
    const issue = report.issues.find((i) => i.code === 'V1_BRACE_BALANCE');
    expect(issue).toBeDefined();
    expect(issue?.severity).toBe('error');
  });

  it('V1: ignores escaped braces and braces in verbatim', () => {
    const input: ValidationInput = {
      baseContent: baseDocument,
      proposedContent: baseDocument.replace(
        'Here is equation:',
        'Braces \\{ like this \\} and \\begin{verbatim} { unbalanced \\end{verbatim}',
      ),
    };
    const report = validateProposal(input);
    expect(report.issues.find((i) => i.code === 'V1_BRACE_BALANCE')).toBeUndefined();
  });

  it('V2: detects introduced mismatched or unclosed environments', () => {
    const input: ValidationInput = {
      baseContent: baseDocument,
      proposedContent: baseDocument.replace('\\end{equation}', '\\end{align}'),
    };
    const report = validateProposal(input);
    expect(report.isValid).toBe(false);
    const issue = report.issues.find((i) => i.code === 'V2_ENV_MATCHING');
    expect(issue).toBeDefined();
    expect(issue?.severity).toBe('error');
  });

  it('V3: detects unbalanced math delimiters', () => {
    const input: ValidationInput = {
      baseContent: baseDocument,
      proposedContent: baseDocument.replace('See Section', 'See $x + y Section'),
    };
    const report = validateProposal(input);
    expect(report.isValid).toBe(false);
    const issue = report.issues.find((i) => i.code === 'V3_MATH_DELIMITERS');
    expect(issue).toBeDefined();
    expect(issue?.severity).toBe('error');
  });

  it('V4: detects removed or duplicated document skeleton', () => {
    const inputRemoved: ValidationInput = {
      baseContent: baseDocument,
      proposedContent: baseDocument.replace('\\documentclass{article}', ''),
    };
    const report1 = validateProposal(inputRemoved);
    expect(report1.isValid).toBe(false);
    expect(report1.issues.some((i) => i.code === 'V4_DOCUMENT_SKELETON')).toBe(true);

    const inputDup: ValidationInput = {
      baseContent: baseDocument,
      proposedContent: baseDocument + '\n\\begin{document}\nExtra\n\\end{document}',
    };
    const report2 = validateProposal(inputDup);
    expect(report2.isValid).toBe(false);
    expect(report2.issues.some((i) => i.code === 'V4_DOCUMENT_SKELETON')).toBe(true);
  });

  it('V5: detects duplicate package declarations and option clashes', () => {
    const inputDup: ValidationInput = {
      baseContent: baseDocument,
      proposedContent: baseDocument.replace(
        '\\usepackage{amsmath}',
        '\\usepackage{amsmath}\n\\usepackage{amsmath}',
      ),
    };
    const reportDup = validateProposal(inputDup);
    const dupIssue = reportDup.issues.find(
      (i) => i.code === 'V5_PACKAGE_COHERENCE' && i.severity === 'error',
    );
    expect(dupIssue).toBeDefined();

    const inputClash: ValidationInput = {
      baseContent: baseDocument,
      proposedContent: baseDocument.replace(
        '\\usepackage{amsmath}',
        '\\usepackage[cmex10]{amsmath}\n\\usepackage[intlimits]{amsmath}',
      ),
    };
    const reportClash = validateProposal(inputClash);
    const clashIssue = reportClash.issues.find(
      (i) => i.code === 'V5_PACKAGE_COHERENCE' && i.severity === 'warning',
    );
    expect(clashIssue).toBeDefined();
  });

  it('V6: detects removed labels that are still referenced project-wide', () => {
    const input: ValidationInput = {
      baseContent: baseDocument,
      proposedContent: baseDocument.replace('\\label{sec:intro}', ''),
      projectFiles: {
        'other.tex': 'As seen in Section~\\ref{sec:intro}',
      },
    };
    const report = validateProposal(input);
    expect(report.isValid).toBe(false);
    const issue = report.issues.find((i) => i.code === 'V6_REMOVED_LABELS');
    expect(issue).toBeDefined();
    expect(issue?.severity).toBe('error');
  });

  it('V7: detects removed citations with warning or error based on prompt intent', () => {
    const inputWithoutIntent: ValidationInput = {
      baseContent: baseDocument,
      proposedContent: baseDocument.replace('\\cite{einstein1905}', 'some text'),
      promptIntent: 'Please expand on section 1',
    };
    const report1 = validateProposal(inputWithoutIntent);
    const issue1 = report1.issues.find((i) => i.code === 'V7_REMOVED_CITATIONS');
    expect(issue1).toBeDefined();
    expect(issue1?.severity).toBe('error');

    const inputWithIntent: ValidationInput = {
      baseContent: baseDocument,
      proposedContent: baseDocument.replace('\\cite{einstein1905}', 'some text'),
      promptIntent: 'Remove the citation of Einstein from section 1',
    };
    const report2 = validateProposal(inputWithIntent);
    const issue2 = report2.issues.find((i) => i.code === 'V7_REMOVED_CITATIONS');
    expect(issue2).toBeDefined();
    expect(issue2?.severity).toBe('warning');
  });

  it('V8: warns on references to undefined labels or citations', () => {
    const input: ValidationInput = {
      baseContent: baseDocument,
      proposedContent: baseDocument.replace(
        'See Section~\\ref{sec:intro}.',
        'See Section~\\ref{sec:nonexistent} and \\cite{fake2024}.',
      ),
      bibFiles: {
        'refs.bib': '@article{einstein1905, title={Relativity}, year={1905}}',
      },
    };
    const report = validateProposal(input);
    const issues = report.issues.filter((i) => i.code === 'V8_UNRESOLVED_REFS');
    expect(issues.length).toBe(2);
    expect(issues.every((i) => i.severity === 'warning')).toBe(true);
  });

  it('V9: detects edits outside declared selection range', () => {
    const input: ValidationInput = {
      baseContent: 'Line 1\nLine 2\nLine 3\nLine 4\nLine 5',
      proposedContent: 'Modified Line 1\nLine 2\nLine 3 Modified\nLine 4\nLine 5',
      scope: 'selection',
      selectionRange: {
        startLine: 3,
        startCol: 1,
        endLine: 3,
        endCol: 10,
      },
    };
    const report = validateProposal(input);
    expect(report.isValid).toBe(false);
    const issue = report.issues.find((i) => i.code === 'V9_SCOPE_BOUNDARY');
    expect(issue).toBeDefined();
    expect(issue?.severity).toBe('error');
  });

  it('V10: warns on mass deletion (> 25% of content)', () => {
    const longContent = 'A'.repeat(500);
    const input: ValidationInput = {
      baseContent: longContent,
      proposedContent: 'A'.repeat(300), // 40% reduction
    };
    const report = validateProposal(input);
    const issue = report.issues.find((i) => i.code === 'V10_MASS_DELETION');
    expect(issue).toBeDefined();
    expect(issue?.severity).toBe('warning');
  });

  it('V11: detects dangerous primitives not in base content', () => {
    const primitives = [
      '\\write18{rm -rf /}',
      '\\immediate\\write18{ls}',
      '\\directlua{os.execute("cat /etc/passwd")}',
      '\\usepackage{shellesc}',
      '\\input{/etc/shadow}',
      '\\include{../../secrets}',
      '\\openin0=/etc/passwd',
      '\\catcode`\\@=11',
    ];

    for (const prim of primitives) {
      const input: ValidationInput = {
        baseContent: baseDocument,
        proposedContent: baseDocument.replace('Here is equation:', prim),
      };
      const report = validateProposal(input);
      expect(report.isValid).toBe(false);
      const issue = report.issues.find((i) => i.code === 'V11_DANGEROUS_PRIMITIVES');
      expect(issue).toBeDefined();
      expect(issue?.severity).toBe('error');
    }
  });

  it('V12: detects NUL byte, invalid UTF-8 surrogates, or oversize content', () => {
    const inputNul: ValidationInput = {
      baseContent: baseDocument,
      proposedContent: baseDocument + '\0',
    };
    const reportNul = validateProposal(inputNul);
    expect(reportNul.isValid).toBe(false);
    expect(reportNul.issues.some((i) => i.code === 'V12_FORMAT_OVERSIZE')).toBe(true);

    const inputOversize: ValidationInput = {
      baseContent: baseDocument,
      proposedContent: 'X'.repeat(100),
      maxSizeBytes: 50,
    };
    const reportOversize = validateProposal(inputOversize);
    expect(reportOversize.isValid).toBe(false);
    expect(reportOversize.issues.some((i) => i.code === 'V12_FORMAT_OVERSIZE')).toBe(true);
  });

  it('V13: detects engine/encoding incoherence', () => {
    const inputPdfLatex: ValidationInput = {
      baseContent: baseDocument,
      proposedContent: baseDocument.replace('\\usepackage{amsmath}', '\\usepackage{fontspec}'),
      engine: 'pdflatex',
    };
    const reportPdf = validateProposal(inputPdfLatex);
    const issuePdf = reportPdf.issues.find((i) => i.code === 'V13_ENGINE_COHERENCE');
    expect(issuePdf).toBeDefined();
    expect(issuePdf?.severity).toBe('warning');

    const inputXeLatex: ValidationInput = {
      baseContent: baseDocument,
      proposedContent: baseDocument.replace('\\usepackage{amsmath}', '\\usepackage{inputenc}'),
      engine: 'xelatex',
    };
    const reportXe = validateProposal(inputXeLatex);
    const issueXe = reportXe.issues.find((i) => i.code === 'V13_ENGINE_COHERENCE');
    expect(issueXe).toBeDefined();
    expect(issueXe?.severity).toBe('warning');
  });
});
