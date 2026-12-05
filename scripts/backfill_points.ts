import { prisma } from "../lib/prisma";
import { PLACEMENT_POINTS } from "../lib/td/models";

const ROW_REGEX = /\|\s*\d+\s*\|\s*(\d+)\s*\|\s*(.*?)\s+(\d+[kd])\s*\|.*?\*\*(\d+)\*\*\s*\|/g;

async function main() {
  const events = await prisma.event.findMany({
    where: { results: { not: null } },
  });

  for (const event of events) {
    if (!event.results) continue;

    const parts = event.results.split("## Adult Standings");
    if (parts.length !== 2) continue;

    let youthMd = parts[0];
    const adultMd = "## Adult Standings" + parts[1];

    const lines = youthMd.split("\n");
    const offset = 0;
    let modified = false;

    const newLines: string[] = [];
    for (let line of lines) {
      if (line.match(/^\|\s*\d+\s*\|/)) {
        const cols = line.split("|").map((s) => s.trim());
        const pos = parseInt(cols[1], 10);
        const oldScoreMatch = cols[7]?.match(/\*\*(\d+)\*\*/);

        if (oldScoreMatch && parseInt(oldScoreMatch[1], 10) === 0) {
          const expectedPoints = PLACEMENT_POINTS[pos + offset] ?? 1;
          cols[7] = `**${expectedPoints}**`;
          line = "| " + cols.slice(1, cols.length - 1).join(" | ") + " |";
          modified = true;
        }
      }
      newLines.push(line);
    }

    if (modified) {
      youthMd = newLines.join("\n");
      const newResults = youthMd + adultMd;

      console.log(`Updating event ${event.label}`);

      await prisma.event.update({
        where: { id: event.id },
        data: { results: newResults },
      });

      const youthMatches = Array.from(youthMd.matchAll(ROW_REGEX), (match) => ({
        agaId: match[1],
        score: parseInt(match[4], 10),
      }));

      for (const m of youthMatches) {
        await prisma.score.updateMany({
          where: {
            eventId: event.id,
            agaId: m.agaId,
          },
          data: {
            value: m.score,
          },
        });
      }
    }
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
