/**
 * A new random id. Not `crypto.randomUUID`: browsers only offer that over HTTPS,
 * and a self-hosted copy is often opened over plain HTTP on a home network.
 */
export function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
}
