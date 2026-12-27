/** What is wrong with the answers of a setup, and which answer it is about (null: none in particular). */
export class Wrong extends Error {
  constructor(field, message) {
    super(message);
    this.field = field;
  }
}
