import type { DocumentSymbol, ProjectSymbols } from '../types/symbols.js';
import { extractSymbols } from './symbol-extractor.js';
import { parseBibtex } from '../bibliography/bib-parser.js';

export function extractProjectSymbols(
  files: Record<string, string>,
  bibFiles?: Record<string, string>,
): ProjectSymbols {
  const labels = new Map<string, DocumentSymbol[]>();
  const references: DocumentSymbol[] = [];
  const citations: DocumentSymbol[] = [];
  const bibKeys = new Set<string>();
  const packages = new Map<string, DocumentSymbol[]>();
  const macros = new Map<string, DocumentSymbol[]>();
  const fileInputs: DocumentSymbol[] = [];
  const figures: DocumentSymbol[] = [];

  for (const [filePath, content] of Object.entries(files)) {
    const fileSymbols = extractSymbols(content, filePath);

    for (const sym of fileSymbols) {
      switch (sym.kind) {
        case 'label': {
          const arr = labels.get(sym.name) ?? [];
          arr.push(sym);
          labels.set(sym.name, arr);
          break;
        }
        case 'reference':
          references.push(sym);
          break;
        case 'citation':
          citations.push(sym);
          break;
        case 'package': {
          const arr = packages.get(sym.name) ?? [];
          arr.push(sym);
          packages.set(sym.name, arr);
          break;
        }
        case 'macro_definition': {
          const arr = macros.get(sym.name) ?? [];
          arr.push(sym);
          macros.set(sym.name, arr);
          break;
        }
        case 'file_input':
          fileInputs.push(sym);
          break;
        case 'figure':
          figures.push(sym);
          break;
        case 'bibliography_resource':
          bibKeys.add(sym.name);
          break;
        default:
          break;
      }
    }
  }

  if (bibFiles) {
    for (const [_bibPath, bibContent] of Object.entries(bibFiles)) {
      const bibEntries = parseBibtex(bibContent);
      for (const entry of bibEntries) {
        bibKeys.add(entry.key);
      }
    }
  }

  return {
    labels,
    references,
    citations,
    bibKeys,
    packages,
    macros,
    fileInputs,
    figures,
  };
}
