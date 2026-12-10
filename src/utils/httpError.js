export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.name = "HttpError";
    this.status = status;
  }
}

// Both import styles work: `import { HttpError }` and `import HttpError`.
export default HttpError;