// A refusal the visitor may see. Its code picks the wording in messages.js.
export class Refused extends Error {
  constructor(code, status = 409) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

export const invalidRequest = () => new Refused('INVALID_REQUEST', 400);
export const tooMany = () => new Refused('TOO_MANY', 429);
