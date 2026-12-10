import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { prisma, disconnectDB } from '../src/config/dbConnect.js';
import { defaultProgressionRows } from '../src/utils/progression.js';

// Creates (or updates) the admin user and sets the password from ADMIN_PASSWORD.
// Re-run this any time you change the admin values in .env.
const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const username = (process.env.ADMIN_USERNAME || 'sculptor_admin').trim().toLowerCase();
const heightCm = Number(process.env.ADMIN_HEIGHT_CM) || 180;
const password = process.env.ADMIN_PASSWORD;

async function main() {
  if (!email) throw new Error('Set ADMIN_EMAIL in .env');
  if (!password) throw new Error('Set ADMIN_PASSWORD in .env');

  const passwordHash = await bcrypt.hash(password, 12);

  const user = await prisma.user.upsert({
    where: { email },
    create: {
      email,
      username,
      heightCm,
      role: 'admin',
      accountStatus: 'active',
      passwordHash,
    },
    update: {
      username,
      role: 'admin',
      accountStatus: 'active',
      passwordHash,
    },
  });

  await prisma.progression.createMany({
    data: defaultProgressionRows().map((r) => ({ userId: user.id, ...r })),
    skipDuplicates: true,
  });

  console.log(`Admin ready: ${email} (id ${user.id}), password set.`);
}

main()
  .catch((err) => {
    console.error('Admin seed failed:', err);
    process.exitCode = 1;
  })
  .finally(() => disconnectDB());