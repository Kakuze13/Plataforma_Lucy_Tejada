export class EnrollmentError extends Error {
  constructor(message: string, readonly statusCode: 404 | 409) {
    super(message);
    this.name = "EnrollmentError";
  }
}

export class StudentRegistrationError extends Error {
  constructor(message: string, readonly statusCode: 400 | 409 = 400) {
    super(message);
    this.name = "StudentRegistrationError";
  }
}
