/** Supplies IDs for newly created records. */
export interface IdGenerator {
  generate(): string
}