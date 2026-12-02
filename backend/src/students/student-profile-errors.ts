export class StudentProfileError extends Error {
  constructor(message: string, readonly statusCode: 400 | 404 | 409) {
    super(message);
    this.name = "StudentProfileError";
  }
}
