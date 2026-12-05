import { prisma } from "../lib/prisma";

async function main() {
  console.log("Starting backfill of rankInt on Score records...");

  const scoresWithoutRank = await prisma.score.findMany({
    where: {
      OR: [
        { rankInt: null },
        { rankInt: { isSet: false } }
      ]
    },
    include: {
      participant: true,
    },
  });

  console.log(`Found ${scoresWithoutRank.length} scores to update.`);

  let updatedCount = 0;

  for (const score of scoresWithoutRank) {
    if (score.participant && score.participant.rankInt !== null) {
      await prisma.score.update({
        where: { id: score.id },
        data: { rankInt: score.participant.rankInt },
      });
      updatedCount++;
    }
  }

  console.log(`Successfully updated ${updatedCount} score records.`);
}

main()
  .catch((e) => {
    console.error("Error during backfill:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
