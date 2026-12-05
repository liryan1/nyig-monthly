import { prisma } from '@/lib/prisma';
import {
  buildCombinedStandings,
  getPlayerKey,
  getStandingsMarkdown,
  getUnifiedStandings,
} from '@/lib/td/getStandings';
import { Circuit, CombinedStandingsContext, PlayerData, Rules } from '@/lib/td/models';
import { NextResponse } from 'next/server';

const LEAGO_TOURNAMENT_ID_REGEX = /[a-zA-Z0-9]{10}/;
const LEAGO_URL_FORMAT = "https://api.leago.gg/api/v1/tournaments/TOURNAMENT_ID/standings";

export async function POST(req: Request) {
  try {
    const year = new Date().getFullYear();
    const { combined, tournamentUrl, youthUrl, adultUrl } = await req.json();

    const season = await prisma.season.findUniqueOrThrow({ where: { year } });
    const rules = season.rules as unknown as Rules;

    if (combined) {
      const players = await fetchResultsFromLeago(tournamentUrl);
      const memberIds = players.map((p) => p.memberId).filter(Boolean);

      const existing = await prisma.participant.findMany({
        where: { agaId: { in: memberIds } },
        select: { agaId: true, isYouth: true },
      });
      const knownCircuits = new Map(existing.map((p) => [p.agaId, p.isYouth]));

      const circuits: Record<string, Circuit> = {};
      const unmatchedIds: string[] = [];

      for (const player of players) {
        const key = getPlayerKey(player);
        if (player.memberId && knownCircuits.has(player.memberId)) {
          circuits[key] = knownCircuits.get(player.memberId) ? "youth" : "adult";
        } else {
          circuits[key] = "adult";
          unmatchedIds.push(key);
        }
      }

      const standings = buildCombinedStandings(rules, players, circuits);
      const combinedContext: CombinedStandingsContext = {
        rules,
        players,
        circuits,
        unmatchedIds,
      };

      return NextResponse.json({
        ...standings,
        combined: combinedContext,
      });
    }

    const [results_youth, results_adult] = await Promise.all([
      fetchResultsFromLeago(youthUrl),
      fetchResultsFromLeago(adultUrl),
    ]);

    const youth_standings = getUnifiedStandings(rules["youth"], results_youth);
    const adult_standings = getUnifiedStandings(rules["adult"], results_adult);

    return NextResponse.json({
      youth: getStandingsMarkdown(youth_standings),
      adult: getStandingsMarkdown(adult_standings),
    });
  } catch (error) {
    console.error('Error generating standings:', error);
    return NextResponse.json({ message: 'Internal Server Error' }, { status: 500 });
  }
}

function getLeagoUrl(input: string): string {
  const error = Error("Invalid tournament URL input: " + input)
  if (typeof input !== "string" || input.length > 5000) {
    throw error
  }

  const match = input.match(LEAGO_TOURNAMENT_ID_REGEX);

  if (match && match[0]) {
    return LEAGO_URL_FORMAT.replace("TOURNAMENT_ID", match[0]);
  } else {
    throw error;
  }
}

async function fetchResultsFromLeago(input: string): Promise<PlayerData[]> {
  const url = getLeagoUrl(input)
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch from ${url}: ${response.statusText}`);
  }
  return response.json() as Promise<PlayerData[]>;
}
