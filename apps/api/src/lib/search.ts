/** Escapes LIKE wildcards so a search for "100%" matches the text, not everything. */
export const containsPattern = (term: string): string =>
  `%${term.replace(/[\\%_]/g, '\\$&')}%`;
