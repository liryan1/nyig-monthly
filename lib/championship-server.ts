import {
  Circuit,
  computeDivisionPools,
  DivisionBracketState,
  DivisionPool,
  SeasonRules,
} from "@/lib/championship";
import { prisma } from "@/lib/prisma";
import { unstable_cache } from "next/cache";

export interface SeasonChampionshipData {
  pools: Record<Circuit, DivisionPool[]> | null;
  savedBrackets: Record<string, DivisionBracketState> | null;
  errorMessage: string | null;
}

export async function getSeasonChampionshipData(
  yearStr: string
): Promise<SeasonChampionshipData> {
  const yearNum = parseInt(yearStr, 10);
  if (Number.isNaN(yearNum)) {
    return {
      pools: null,
      savedBrackets: null,
      errorMessage: `Invalid year "${yearStr}".`,
    };
  }

  try {
    const season = await prisma.season.findUnique({
      where: { year: yearNum },
      select: {
        rules: true,
        championship: true,
        events: {
          orderBy: { date: "asc" },
          select: {
            id: true,
            scores: {
              select: {
                value: true,
                rankInt: true,
                participant: {
                  select: {
                    agaId: true,
                    name: true,
                    rankInt: true,
                    isYouth: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!season) {
      return {
        pools: null,
        savedBrackets: null,
        errorMessage: `Season ${yearStr} was not found.`,
      };
    }

    const rules = season.rules as unknown as SeasonRules;
    const pools = computeDivisionPools(rules, season.events);
    const saved = season.championship as unknown as Record<
      string,
      DivisionBracketState
    > | null;
    // Brackets saved before the 3rd-place match existed lack thirdPlaceWinner.
    const savedBrackets = saved
      ? Object.fromEntries(
          Object.entries(saved).map(([key, state]) => [
            key,
            { ...state, thirdPlaceWinner: state.thirdPlaceWinner ?? null },
          ])
        )
      : null;

    return { pools, savedBrackets, errorMessage: null };
  } catch {
    return {
      pools: null,
      savedBrackets: null,
      errorMessage: "Could not load season standings from the database.",
    };
  }
}

export const getCachedSeasonChampionshipData = unstable_cache(
  getSeasonChampionshipData,
  ["season-championship-data"],
  { tags: ["championship"], revalidate: 3600 }
);
