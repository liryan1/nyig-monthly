import { getRankDisplay } from "@/lib/utils";

export type Circuit = "youth" | "adult";
export type MatchSide = "top" | "bottom";

export interface ChampionshipPlayer {
  id: string;
  name: string;
  rank: string;
  points: number;
}

export interface DivisionPool {
  division: string;
  circuit: Circuit;
  players: ChampionshipPlayer[];
}

export interface DivisionBracketState {
  seeds: [
    ChampionshipPlayer | null,
    ChampionshipPlayer | null,
    ChampionshipPlayer | null,
    ChampionshipPlayer | null,
  ];
  sf1Winner: MatchSide | null;
  sf2Winner: MatchSide | null;
  finalWinner: MatchSide | null;
  // "top" = loser of SF1, "bottom" = loser of SF2
  thirdPlaceWinner: MatchSide | null;
}

export interface DivisionRule {
  label: string;
  min: number;
  max: number;
}

export interface SeasonRules {
  adult: DivisionRule[];
  youth: DivisionRule[];
}

export interface SeasonEventInput {
  id: string;
  scores: {
    value: number;
    rankInt: number | null;
    participant: {
      agaId: string;
      name: string;
      rankInt: number;
      isYouth: boolean;
    };
  }[];
}

export function getBest5Total(scores: number[]): number {
  return [...scores]
    .sort((a, b) => b - a)
    .slice(0, 5)
    .reduce((acc, s) => acc + s, 0);
}

export function computeDivisionPools(
  rules: SeasonRules,
  events: SeasonEventInput[]
): Record<Circuit, DivisionPool[]> {
  const buildCircuit = (circuit: Circuit): DivisionPool[] => {
    const isYouth = circuit === "youth";
    const divisionRules = rules[circuit] ?? [];

    const playerMap = new Map<
      string,
      {
        id: string;
        name: string;
        rankInt: number;
        divisionLabel: string;
        scores: Record<string, number>;
      }
    >();

    for (const event of events) {
      for (const score of event.scores) {
        const p = score.participant;
        if (p.isYouth !== isYouth) continue;

        const rankIntToUse = score.rankInt ?? p.rankInt;
        const division = divisionRules.find(
          (r) => rankIntToUse >= r.min && rankIntToUse <= r.max
        );
        if (!division) continue;

        const key = `${p.agaId}-${division.label}`;
        const existing = playerMap.get(key);
        if (!existing) {
          playerMap.set(key, {
            id: p.agaId,
            name: p.name,
            rankInt: rankIntToUse,
            divisionLabel: division.label,
            scores: { [event.id]: score.value },
          });
        } else {
          existing.rankInt = rankIntToUse;
          existing.scores[event.id] = score.value;
        }
      }
    }

    const allPlayers = Array.from(playerMap.values());

    return divisionRules.map((rule) => {
      const players: ChampionshipPlayer[] = allPlayers
        .filter((p) => p.divisionLabel === rule.label)
        .map((p) => {
          const scoreValues = Object.values(p.scores);
          return {
            player: {
              id: p.id,
              name: p.name,
              rank: getRankDisplay(p.rankInt),
              points: getBest5Total(scoreValues),
            },
            totalAll: scoreValues.reduce((a, b) => a + b, 0),
          };
        })
        .sort((a, b) => {
          if (b.player.points !== a.player.points) {
            return b.player.points - a.player.points;
          }
          if (b.totalAll !== a.totalAll) return b.totalAll - a.totalAll;
          return a.player.name.localeCompare(b.player.name);
        })
        .map(({ player }) => player);

      return {
        division: rule.label,
        circuit,
        players,
      };
    });
  };

  return {
    youth: buildCircuit("youth"),
    adult: buildCircuit("adult"),
  };
}

export function createInitialBracketState(
  players: ChampionshipPlayer[]
): DivisionBracketState {
  return {
    seeds: [
      players[0] ?? null,
      players[1] ?? null,
      players[2] ?? null,
      players[3] ?? null,
    ],
    sf1Winner: null,
    sf2Winner: null,
    finalWinner: null,
    thirdPlaceWinner: null,
  };
}

export function getFinalists(state: DivisionBracketState): {
  top: ChampionshipPlayer | null;
  bottom: ChampionshipPlayer | null;
} {
  const top =
    state.sf1Winner === "top"
      ? state.seeds[0]
      : state.sf1Winner === "bottom"
        ? state.seeds[3]
        : null;

  const bottom =
    state.sf2Winner === "top"
      ? state.seeds[1]
      : state.sf2Winner === "bottom"
        ? state.seeds[2]
        : null;

  return { top, bottom };
}

export function getSemifinalLosers(state: DivisionBracketState): {
  top: ChampionshipPlayer | null;
  bottom: ChampionshipPlayer | null;
} {
  const top =
    state.sf1Winner === "top"
      ? state.seeds[3]
      : state.sf1Winner === "bottom"
        ? state.seeds[0]
        : null;

  const bottom =
    state.sf2Winner === "top"
      ? state.seeds[2]
      : state.sf2Winner === "bottom"
        ? state.seeds[1]
        : null;

  return { top, bottom };
}

/** Returns [1st, 2nd, 3rd, 4th]; null where the deciding match is unplayed. */
export function getPlacements(
  state: DivisionBracketState
): (ChampionshipPlayer | null)[] {
  const decide = (
    winner: MatchSide | null,
    match: { top: ChampionshipPlayer | null; bottom: ChampionshipPlayer | null }
  ) =>
    winner === "top"
      ? [match.top, match.bottom]
      : winner === "bottom"
        ? [match.bottom, match.top]
        : [null, null];

  return [
    ...decide(state.finalWinner, getFinalists(state)),
    ...decide(state.thirdPlaceWinner, getSemifinalLosers(state)),
  ];
}

// SF1 feeds the "top" slot and SF2 the "bottom" slot of both the final and
// the 3rd-place match, so a semifinal change invalidates results on that side.
function clearDownstream(state: DivisionBracketState, side: MatchSide) {
  return {
    finalWinner: state.finalWinner === side ? null : state.finalWinner,
    thirdPlaceWinner:
      state.thirdPlaceWinner === side ? null : state.thirdPlaceWinner,
  };
}

export function updateBracketSeed(
  state: DivisionBracketState,
  seedIndex: 0 | 1 | 2 | 3,
  player: ChampionshipPlayer | null
): DivisionBracketState {
  const nextSeeds: DivisionBracketState["seeds"] = [...state.seeds];
  nextSeeds[seedIndex] = player;

  const isSf1 = seedIndex === 0 || seedIndex === 3;

  return {
    ...state,
    ...clearDownstream(state, isSf1 ? "top" : "bottom"),
    seeds: nextSeeds,
    sf1Winner: isSf1 ? null : state.sf1Winner,
    sf2Winner: isSf1 ? state.sf2Winner : null,
  };
}

export function setSemifinalWinner(
  state: DivisionBracketState,
  match: "sf1" | "sf2",
  side: MatchSide | null
): DivisionBracketState {
  if (match === "sf1") {
    const nextWinner = state.sf1Winner === side ? null : side;
    return {
      ...state,
      ...clearDownstream(state, "top"),
      sf1Winner: nextWinner,
    };
  }
  const nextWinner = state.sf2Winner === side ? null : side;
  return {
    ...state,
    ...clearDownstream(state, "bottom"),
    sf2Winner: nextWinner,
  };
}

export function setFinalWinner(
  state: DivisionBracketState,
  side: MatchSide | null
): DivisionBracketState {
  const nextWinner = state.finalWinner === side ? null : side;
  return {
    ...state,
    finalWinner: nextWinner,
  };
}

export function setThirdPlaceWinner(
  state: DivisionBracketState,
  side: MatchSide | null
): DivisionBracketState {
  const nextWinner = state.thirdPlaceWinner === side ? null : side;
  return {
    ...state,
    thirdPlaceWinner: nextWinner,
  };
}

export function getDivisionKey(circuit: Circuit, division: string): string {
  return `${circuit}:${division}`;
}
