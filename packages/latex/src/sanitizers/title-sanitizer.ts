const ACCENT_MAP: Record<string, Record<string, string>> = {
  '`': { a: 'à', e: 'è', i: 'ì', o: 'ò', u: 'ù', A: 'À', E: 'È', I: 'Ì', O: 'Ò', U: 'Ù' },
  "'": {
    a: 'á',
    e: 'é',
    i: 'í',
    o: 'ó',
    u: 'ú',
    c: 'ć',
    y: 'ý',
    A: 'Á',
    E: 'É',
    I: 'Í',
    O: 'Ó',
    U: 'Ú',
    C: 'Ć',
    Y: 'Ý',
  },
  '^': { a: 'â', e: 'ê', i: 'î', o: 'ô', u: 'û', A: 'Â', E: 'Ê', I: 'Î', O: 'Ô', U: 'Û' },
  '"': {
    a: 'ä',
    e: 'ë',
    i: 'ï',
    o: 'ö',
    u: 'ü',
    y: 'ÿ',
    A: 'Ä',
    E: 'Ë',
    I: 'Ï',
    O: 'Ö',
    U: 'Ü',
    Y: 'Ÿ',
  },
  '~': { a: 'ã', n: 'ñ', o: 'õ', A: 'Ã', N: 'Ñ', O: 'Õ' },
  '=': { a: 'ā', e: 'ē', i: 'ī', o: 'ō', u: 'ū', A: 'Ā', E: 'Ē', I: 'Ī', O: 'Ō', U: 'Ū' },
  '.': { z: 'ż', Z: 'Ż', c: 'ċ', C: 'Ċ' },
  c: { c: 'ç', C: 'Ç' },
  v: { s: 'š', S: 'Š', c: 'č', C: 'Č', z: 'ž', Z: 'Ž', r: 'ř', R: 'Ř' },
  u: { a: 'ă', A: 'Ă', g: 'ğ', G: 'Ğ' },
  H: { o: 'ő', O: 'Ő', u: 'ű', U: 'Ű' },
};

/**
 * Sanitizes a raw LaTeX string (such as section titles, captions, or headings)
 * into a clean, human-readable plain text string.
 */
export function sanitizeLatexTitle(raw: string): string {
  if (!raw || typeof raw !== 'string') return '';

  let text = raw;

  // 1. Remove comments (% to end of line, unless preceded by an odd number of backslashes)
  text = text.replace(/(^|[^\\])%[^\r\n]*/g, '$1');

  // 2. Remove commands with arguments that shouldn't appear in titles:
  // \label{...}, \footnote{...}, \cite{...}, \citep{...}, \citet{...}, \ref{...}, \pageref{...}
  text = text.replace(/\\(label|footnote|cite[a-z]*|ref|pageref|eqref|autoref)\*?\{[^{}]*\}/g, '');

  // 3. Known LaTeX macros
  text = text.replace(/\\LaTeX/g, 'LaTeX');
  text = text.replace(/\\TeX/g, 'TeX');
  text = text.replace(/\\dots/g, '...');
  text = text.replace(/\\copyright/g, '©');
  text = text.replace(/\\S/g, '§');

  // 4. Accents: e.g. \'{e}, \"{o}, \v{s}, \c{c}, \'e, \"o, etc.
  for (const [accent, mapping] of Object.entries(ACCENT_MAP)) {
    const escapedAccent =
      accent === '^' || accent === '.' || accent === '~' ? `\\${accent}` : accent;
    for (const [letter, accentedLetter] of Object.entries(mapping)) {
      const regexBraced = new RegExp(`\\\\${escapedAccent}\\{${letter}\\}`, 'g');
      text = text.replace(regexBraced, accentedLetter);
      const regexUnbraced = new RegExp(`\\\\${escapedAccent}${letter}`, 'g');
      text = text.replace(regexUnbraced, accentedLetter);
    }
  }

  // 5. Unwrap formatting commands: \textbf{X}, \textit{X}, \emph{X}, etc.
  let prevText = '';
  while (prevText !== text) {
    prevText = text;
    text = text.replace(
      /\\(?:textbf|textit|emph|textsc|textsf|texttt|underline|text|mathrm|mathbf|mathit)\*?\{([^{}]*)\}/g,
      '$1',
    );
  }

  // 6. Convert common math operators e.g. \log, \sin, \cos to plain text
  text = text.replace(/\\(log|sin|cos|tan|exp|ln|max|min|det|lim|deg)\b/g, '$1');

  // 7. Handle inline math: $...$ or \( ... \) -> strip delimiters
  text = text.replace(/\$([^$]+)\$/g, '$1');
  text = text.replace(/\\\(([\s\S]*?)\\\)/g, '$1');

  // 8. Replace special symbols: \$, \%, \&, \#, \_, \{, \}
  text = text.replace(/\\([%$&#_{}])/g, '$1');

  // 9. Replace ties, line breaks, and spaces
  text = text.replace(/~/g, ' ');
  text = text.replace(/\\\\/g, ' ');
  text = text.replace(/\\(?:quad|qquad|,|;|!|\s)/g, ' ');

  // 10. Strip any remaining unknown LaTeX commands: \command or \command*
  text = text.replace(/\\[a-zA-Z]+\*?/g, '');

  // 11. Strip lingering unmatched braces
  text = text.replace(/[{}]/g, '');

  // 12. Normalize whitespace
  text = text.replace(/\s+/g, ' ').trim();

  return text;
}
