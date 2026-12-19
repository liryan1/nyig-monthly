import { prisma } from "@/lib/prisma";
import { getRankDisplay } from "@/lib/utils";
import { unstable_cache } from "next/cache";

interface DivisionRule {
  label: string;
  min: number;
  max: number;
}

interface SeasonRules {
  adult: DivisionRule[];
  youth: DivisionRule[];
}

export interface LeaderboardEvent {
  id: string;
  label: string;
  date: string;
  resultsAvailable: boolean;
  isLatest: boolean;
}

export interface LeaderboardParticipant {
  id: string;
  name: string;
  rank: string;
  rankInt: number;
  scores: Record<string, number>;
  totalPoints: number;
  divisionLabel: string;
}

export interface LeaderboardDivisionGroup {
  division: string;
  participants: LeaderboardParticipant[];
}

export interface LeaderboardDataResult {
  events: LeaderboardEvent[];
  data: LeaderboardDivisionGroup[];
}

const CACHE_INTERVAL = parseInt(process.env.CACHE_INTERVAL_SECONDS ?? "3600", 10);

async function fetchLeaderboardData(
  circuit: keyof SeasonRules,
  year: number
): Promise<LeaderboardDataResult | null> {
  const currentYear = new Date().getFullYear();
  const isYouth = circuit === "youth";

  const season = await prisma.season.findUnique({
    where: { year },
    select: {
      rules: true,
      events: {
        orderBy: { date: "asc" },
        select: {
          id: true,
          label: true,
          date: true,
          results: true,
          scores: {
            where: { participant: { isYouth } },
            select: {
              value: true,
              rankInt: true,
              participant: {
                select: {
                  agaId: true,
                  name: true,
                  rankInt: true,
                },
              },
            },
          },
        },
      },
    },
  });

  if (!season) return null;

  const rulesData = season.rules as unknown as SeasonRules;
  const rules: DivisionRule[] = rulesData[circuit] || [];

  const participantMap: Record<string, LeaderboardParticipant> = {};
  let latestEventId: string | undefined;

  for (const event of season.events) {
    if (event.results) {
      latestEventId = event.id;
    }

    for (const score of event.scores) {
      const p = score.participant;
      const rankIntToUse = score.rankInt ?? p.rankInt;
      const division = rules.find(
        (r) => rankIntToUse >= r.min && rankIntToUse <= r.max
      );
      if (!division) continue;

      const mapKey = `${p.agaId}-${division.label}`;
      const existing = participantMap[mapKey];

      if (!existing) {
        participantMap[mapKey] = {
          id: p.agaId,
          name: p.name,
          rank: getRankDisplay(rankIntToUse),
          rankInt: rankIntToUse,
          scores: { [event.id]: score.value },
          totalPoints: score.value,
          divisionLabel: division.label,
        };
      } else {
        existing.rank = getRankDisplay(rankIntToUse);
        existing.rankInt = rankIntToUse;
        existing.scores[event.id] = score.value;
        existing.totalPoints += score.value;
      }
    }
  }

  const allParticipants = Object.values(participantMap);

  const data: LeaderboardDivisionGroup[] = rules
    .map((rule) => ({
      division: rule.label,
      participants: allParticipants
        .filter((p) => p.divisionLabel === rule.label)
        .sort((a, b) => b.totalPoints - a.totalPoints),
    }))
    .filter((group) => group.participants.length > 0);

  return {
    events: season.events.map((e) => ({
      id: e.id,
      label: e.label,
      date: e.date.toISOString(),
      resultsAvailable: Boolean(e.results),
      isLatest: e.id === latestEventId && currentYear === year,
    })),
    data,
  };
}

export const getLeaderboardData = unstable_cache(
  fetchLeaderboardData,
  ["leaderboard-data"],
  {
    tags: ["leaderboard"],
    revalidate: Number.isNaN(CACHE_INTERVAL) ? 3600 : CACHE_INTERVAL,
  }
);
