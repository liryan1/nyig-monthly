import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { Participant } from "@prisma/client";
import { getRankDisplay } from "@/lib/utils";

interface DivisionRule {
  label: string;
  min: number;
  max: number;
}

interface SeasonRules {
  adult: DivisionRule[];
  youth: DivisionRule[];
}

interface AggregatedParticipant {
  id: string; // agaId
  name: string;
  rank: string;
  rankInt: number;
  scores: Record<string, number>; // key is eventId, value is score
  totalPoints: number;
  divisionLabel: string;
}

interface DivisionGroup {
  division: string;
  participants: AggregatedParticipant[];
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const currentYear = new Date().getFullYear();
  const year = parseInt(searchParams.get("year") || currentYear.toString());
  const circuit = (searchParams.get("circuit") || "youth") as keyof SeasonRules;
  const isYouth = circuit === "youth";

  const season = await prisma.season.findUnique({
    where: { year },
    include: {
      events: {
        orderBy: { date: 'asc' },
        include: {
          scores: {
            include: { participant: true },
          },
        },
      },
    },
  });

  if (!season) {
    return NextResponse.json({ error: "Season not found" }, { status: 404 });
  }

  // Cast JSON rules safely
  const rulesData = season.rules as unknown as SeasonRules;
  const rules: DivisionRule[] = rulesData[circuit] || [];

  const participantMap: Record<string, AggregatedParticipant> = {};

  let latestEventId: string | undefined;
  season.events.forEach((event) => {
    if (event.results) {
      latestEventId = event.id
    }
    event.scores.forEach((score: any) => {
      const p: Participant = score.participant;
      if (p.isYouth !== isYouth) return;

      const rankIntToUse = score.rankInt ?? p.rankInt;
      const division = rules.find((r) => rankIntToUse >= r.min && rankIntToUse <= r.max);
      if (!division) return;

      const mapKey = `${p.agaId}-${division.label}`;

      if (!participantMap[mapKey]) {
        participantMap[mapKey] = {
          id: p.agaId,
          name: p.name,
          rank: getRankDisplay(rankIntToUse),
          rankInt: rankIntToUse,
          scores: {},
          totalPoints: 0,
          divisionLabel: division.label,
        };
      } else {
        // Update the displayed rank to the most recent one in this division
        participantMap[mapKey].rank = getRankDisplay(rankIntToUse);
        participantMap[mapKey].rankInt = rankIntToUse;
      }

      participantMap[mapKey].scores[event.id] = score.value;
      participantMap[mapKey].totalPoints += score.value;
    });
  });

  const allParticipants = Object.values(participantMap);

  const data: DivisionGroup[] = rules.map((rule) => ({
    division: rule.label,
    participants: allParticipants
      .filter((p) => p.divisionLabel === rule.label)
      .sort((a, b) => b.totalPoints - a.totalPoints),
  })).filter((group) => group.participants.length > 0);

  return NextResponse.json({
    events: season.events.map((e) => ({
      id: e.id,
      label: e.label,
      date: e.date,
      resultsAvailable: !!e.results,
      isLatest: e.id === latestEventId && currentYear === year // Mark the latest event
    })),
    data,
  });
}
