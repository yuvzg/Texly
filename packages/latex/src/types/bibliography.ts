export interface BibField {
  name: string;
  value: string;
}

export interface BibAuthor {
  raw: string;
  lastName?: string;
  firstName?: string;
}

export interface BibEntry {
  type: string;
  key: string;
  fields: Record<string, string>;
  raw: string;
  line: number;
}

