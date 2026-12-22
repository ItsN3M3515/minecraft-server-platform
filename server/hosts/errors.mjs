/** An answer the website can show: the code is looked up in its own list of texts. */
export class Refused extends Error {
  constructor(code, status = 409) { super(code); this.code = code; this.status = status; }
}
