import type { Session } from '../redaction/session.ts'

export interface MappingRow {
  placeholders: string[]
  original: string
}

/**
 * The session mapping as a table: one row per entity, not one per placeholder.
 * An entity can hold two placeholders (when pasted text contained its old one,
 * a new number is issued and the old one is kept so earlier output still
 * restores), and two rows with the same name would look like a bug.
 *
 * Rows are grouped by type and original text; the type is the part of the
 * placeholder before its number. Order is the order the placeholders were issued.
 */
export function mappingRows(session: Session): MappingRow[] {
  const rows = new Map<string, MappingRow>()
  for (const [placeholder, original] of Object.entries(session.originalByPlaceholder)) {
    const type = placeholder.slice(1, placeholder.lastIndexOf('_'))
    const key = `${type}|${original}`
    const row = rows.get(key)
    if (row) row.placeholders.push(placeholder)
    else rows.set(key, { placeholders: [placeholder], original })
  }
  return [...rows.values()]
}
