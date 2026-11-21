export type CatalogCategory =
  | 'structure'
  | 'formatting'
  | 'math'
  | 'tables'
  | 'figures'
  | 'bibliography'
  | 'cross-reference'
  | 'symbols'
  | 'preamble'
  | 'environments';

export interface CommandCatalogEntry {
  name: string;
  category: CatalogCategory;
  description: string;
  snippet?: string;
  package?: string;
  parameters?: Array<{
    name: string;
    optional: boolean;
    description?: string;
  }>;
}

export interface EnvironmentCatalogEntry {
  name: string;
  category: CatalogCategory;
  description: string;
  snippet?: string;
  package?: string;
  mathMode?: boolean;
}

