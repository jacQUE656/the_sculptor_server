import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";

import routes from "./routes/mainRoutes.js";
import { notFound, errorHandler } from "./middleware/errorHandler.js";

const app = express();

// Behind a proxy/load balancer set TRUST_PROXY (e.g. 1) so rate limits see real client IPs.
if (process.env.TRUST_PROXY) {
  const v = process.env.TRUST_PROXY;
  app.set("trust proxy", v === "true" ? true : /^\d+$/.test(v) ? Number(v) : v);
}

app.use(helmet());

const origins = (process.env.CLIENT_URL || "http://localhost:5173")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

app.use(cors({
  origin: origins,
  credentials: true, // Required for httpOnly cookies cross-origin
}));

app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());

app.get("/health", (req, res) => res.status(200).json({ status: "ok" }));

// Generous global cap; the token-minting endpoints have a much tighter one in authRoutes.
app.use("/api/v1", rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 1000,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many requests, please slow down" },
}));
app.use("/api/v1", routes);

app.use(notFound);
app.use(errorHandler);

export default app;