import { describe, it, expect } from 'vitest';
import { parseLatexLog } from '../src/diagnostics/log-parser.js';

describe('LaTeX Log Parser', () => {
  it('handles empty or blank logs', () => {
    const res = parseLatexLog('');
    expect(res.diagnostics).toEqual([]);
    expect(res.errorCount).toBe(0);
    expect(res.warningCount).toBe(0);
    expect(res.pageCount).toBeUndefined();
  });

  it('parses -file-line-error format errors and warnings', () => {
    const log = `
This is pdfTeX, Version 3.141592653-2.6-1.40.26
entering extended mode
./sections/intro.tex:14: Undefined control sequence.
l.14 \\badcommand
./main.tex:25: LaTeX Warning: Reference 'fig:missing' on page 1 undefined on input line 25.
Output written on /work/out/main.pdf (2 pages, 12345 bytes).
`;
    const res = parseLatexLog(log, { mainFile: 'main.tex' });
    expect(res.pageCount).toBe(2);
    expect(res.errorCount).toBe(1);
    expect(res.warningCount).toBe(1);
    expect(res.diagnostics.length).toBe(2);

    expect(res.diagnostics[0]).toMatchObject({
      file: 'sections/intro.tex',
      line: 14,
      level: 'error',
      message: 'Undefined control sequence.',
    });

    expect(res.diagnostics[1]).toMatchObject({
      file: 'main.tex',
      line: 25,
      level: 'warning',
    });
  });

  it('parses standard TeX ! errors with line context', () => {
    const log = `
(main.tex
! LaTeX Error: File 'nonexistent.sty' not found.

Type X to quit or <RETURN> to proceed,
or enter new name. (Default extension: sty)

Enter file name: 
! Emergency stop.
<read *> 
         
l.5 \\usepackage
               {nonexistent}
End of search on file nonexistent.sty.
`;
    const res = parseLatexLog(log, { mainFile: 'main.tex' });
    expect(res.errorCount).toBeGreaterThan(0);
    expect(res.diagnostics[0]).toMatchObject({
      file: 'main.tex',
      line: 5,
      level: 'error',
      message: "LaTeX Error: File 'nonexistent.sty' not found.",
      kind: 'missing_file',
    });
  });

  it('parses overfull and underfull hbox diagnostics', () => {
    const log = `
Overfull \\hbox (12.34pt too wide) in paragraph at lines 10--15
Underfull \\hbox (badness 10000) in paragraph at lines 20--25
`;
    const res = parseLatexLog(log);
    expect(res.diagnostics.length).toBe(2);
    expect(res.diagnostics[0]?.level).toBe('info');
    expect(res.diagnostics[0]?.kind).toBe('overfull_hbox');
    expect(res.diagnostics[1]?.level).toBe('info');
    expect(res.diagnostics[1]?.kind).toBe('underfull_hbox');
  });

  it('parses BibTeX and Biber errors and warnings', () => {
    const log = `
I couldn't open database file missing.bib
Warning--I didn't find a database entry for "vaswani2017"
WARN - I didn't find a database entry for 'devlin2018'
ERROR - Cannot find 'refs.bib'!
`;
    const res = parseLatexLog(log);
    expect(res.errorCount).toBe(2);
    expect(res.warningCount).toBe(2);
  });
});

