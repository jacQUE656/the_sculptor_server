import 'dotenv/config';
import { prisma, disconnectDB } from '../src/config/dbConnect.js';
import { EXERCISES, buildExerciseDoc } from '../src/data/exercises.js';

async function seed() {
  const force = process.argv.includes('--force');
  const rows = EXERCISES.map((ex) => buildExerciseDoc(ex));

  if (force) {
    // Resets content (names, targets, rest times) to the values in src/data/exercises.js.
    // Media is deliberately left alone: re-seeding must never wipe uploaded Cloudinary ids.
    await prisma.$transaction(
      rows.map((row) => {
        const { imagePublicIds, videoPublicId, mediaType, ...content } = row;
        return prisma.exercise.upsert({ where: { id: row.id }, create: row, update: content });
      })
    );
    console.log(`Overwrote content of / created ${rows.length} exercises (media untouched).`);
  } else {
    const { count } = await prisma.exercise.createMany({ data: rows, skipDuplicates: true });
    console.log(`Seeded ${count} new, skipped ${rows.length - count} existing (of ${rows.length}).`);
  }
}

seed()
  .catch((err) => { console.error('Seed failed:', err); process.exitCode = 1; })
  .finally(() => disconnectDB());