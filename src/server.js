import "./config/env.js"; // loads .env and validates required variables — must run first
import app from "./app.js";
import { prisma, disconnectDB } from "./config/dbConnect.js";

const port = process.env.PORT || 4000;

async function main() {
  // Fail fast with a clear message if the database isn't reachable.
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch (err) {
    console.error("Cannot connect to Postgres. Check DATABASE_URL in .env and that the database is running.");
    console.error(err);
    if (err.cause) console.error("Cause:", err.cause);
    process.exit(1);
  }
  const server = app.listen(port, () => console.log(`Sculptor API listening on :${port}`));

  let shuttingDown = false;
  const shutdown = (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`${signal} received, shutting down…`);
    // Stop accepting connections, let in-flight requests finish, then close the DB.
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
    // Don't hang forever on stuck connections.
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

main();