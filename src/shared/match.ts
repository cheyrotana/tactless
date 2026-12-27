/** "hrm mob" finds "HRM / mobile": every word has to be somewhere in the text. */
export function matches(query: string, text: string): boolean {
  const where = text.toLowerCase()
  return query
    .toLowerCase()
    .split(/\s+/)
    .every((word) => where.includes(word))
}
