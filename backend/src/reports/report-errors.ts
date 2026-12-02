export class ReportError extends Error {
  constructor(message: string, readonly statusCode: 400 | 404 | 413) {
    super(message);
    this.name = "ReportError";
  }
}
