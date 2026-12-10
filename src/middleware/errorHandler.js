import { HttpError } from "../utils/httpError.js";

const notFound = (req, res) => res.status(404).json({ error: "Not found" });

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err.type === "entity.parse.failed") return res.status(400).json({ error: "Invalid JSON body" });
  if (err.type === "entity.too.large") return res.status(413).json({ error: "Request body too large" });

  // Our own errors: messages are written by us, safe to show. (Library errors are NOT echoed back.)
  if (err instanceof HttpError) {
    if (err.status >= 500) console.error(err);
    return res.status(err.status).json({ error: err.message });
  }

  // Prisma: unique violation / record not found / bad field type
  if (err.code === "P2002") return res.status(409).json({ error: "Already exists" });
  if (err.code === "P2025") return res.status(404).json({ error: "Not found" });
  if (err.name === "PrismaClientValidationError") return res.status(400).json({ error: "Invalid field value" });

  console.error(err);
  return res.status(500).json({ error: "Internal server error" });
};

export { notFound, errorHandler };