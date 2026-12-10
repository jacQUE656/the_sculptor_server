import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
  connectionTimeoutMillis: 30000, // allow time for a Neon cold start
  idleTimeoutMillis: 10000,       // drop idle connections before Neon does
  keepAlive: true,
});

// Neon closes idle connections; without this handler the process can crash.
pool.on("error", (err) => {
  console.error("Postgres pool error:", err.message);
});

const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

// Row-level lock on a user for the rest of the transaction `tx`.
// Serialises concurrent workout submissions / plan starts for the same user.
const lockUser = (tx, userId) =>
  tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;

const disconnectDB = async () => {
  await prisma.$disconnect();
  try {
    await pool.end();
  } catch {
    // pool already closed by the adapter
  }
};

export { prisma, lockUser, disconnectDB };
export default prisma;