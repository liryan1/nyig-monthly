import { prisma } from "@/lib/prisma";
import { getRankInt } from "@/lib/utils";
import { NextResponse } from "next/server";

export async function POST(req: Request) {
  try {
    const { eventId, youth, adult } = await req.json();
    if (!eventId) {
      return NextResponse.json({ message: "Event is required" }, { status: 400 });
    }

    const youths = parsePlayerData(youth);
    const adults = parsePlayerData(adult);

    const youthIds = new Set(youths.map((y) => y.agaId));
    const duplicates = adults.filter((a) => youthIds.has(a.agaId));
    if (duplicates.length > 0) {
      const names = duplicates.map((d) => `${d.name} (${d.agaId})`).join(", ");
      return NextResponse.json(
        { message: `Players cannot appear in both Youth and Adult standings: ${names}` },
        { status: 400 }
      );
    }

    const content = `## Youth Standings\n\n${youth}\n## Adult Standings\n\n${adult}`;
    const updateEvent = prisma.event.update({
      where: { id: eventId },
      data: { results: content },
    });

    const youth_updates = youths.map((y) => upsertPlayerAndScore({ pd: y, eventId, isYouth: true }));
    const adult_updates = adults.map((a) => upsertPlayerAndScore({ pd: a, eventId, isYouth: false }));

    await Promise.all([updateEvent, ...youth_updates, ...adult_updates]);

    return NextResponse.json({ message: "successfully published results" });
  } catch (error) {
    console.error("Error publishing standings:", error);
    return NextResponse.json({ message: "Internal Server Error" }, { status: 500 });
  }
}

interface PlayerData {
  agaId: string;
  name: string;
  rank: string;
  score: number;
}

export function parsePlayerData(markdown: string): PlayerData[] {
  // Matches: | pos | AGA_ID | NAME RANK | ... | **SCORE** |
  const rowRegex = /\|\s*\d+\s*\|\s*(\d+)\s*\|\s*(.*?)\s+(\d+[kd])\s*\|.*?\*\*(\d+)\*\*\s*\|/g;

  return Array.from(markdown.matchAll(rowRegex), match => ({
    agaId: match[1],
    name: match[2].trim(), // Trim ensures no trailing spaces are left
    rank: match[3],
    score: parseInt(match[4], 10)
  }));
}

async function upsertPlayerAndScore({ pd, eventId, isYouth }: { pd: PlayerData, eventId: string, isYouth?: boolean }) {
  const rankInt = getRankInt(pd.rank)
  if (rankInt === null) {
    throw Error("Invalid rank")
  }

  const participant = await prisma.participant.upsert({
    where: { agaId: pd.agaId },
    update: {
      rankInt,
      isYouth: !!isYouth,
    },
    create: {
      agaId: pd.agaId,
      name: pd.name,
      rankInt,
      isYouth: !!isYouth,
    }
  });

  await prisma.score.upsert({
    where: {
      agaId_eventId: {
        agaId: participant.agaId,
        eventId,
      }
    },
    update: { value: pd.score, rankInt },
    create: {
      value: pd.score,
      rankInt,
      agaId: participant.agaId,
      eventId,
    }
  });
}
