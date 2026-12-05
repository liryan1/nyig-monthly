import { getRankDisplay } from "@/lib/utils";
import { Circuit, Division, PLACEMENT_POINTS, PlayerData, Rules, UnifiedPlayerResult } from "./models";
import { playerSortLogic } from "./sortPlayers";

const MIN_ROUNDS = 3;

export function convertAgaRankToRankInt(agaRankId: number): number {
  return agaRankId - 30;
}

export function getPlayerKey(player: PlayerData): string {
  return player.memberId || String(player.rowIndex);
}

export function getUnifiedStandings(
  divisions: Division[],
  players: PlayerData[]
): Record<string, UnifiedPlayerResult[]> {
  const allResults: UnifiedPlayerResult[] = [];

  divisions.forEach((division) => {
    const playersInDivision = players
      .filter((p) => {
        const playerRankInt = convertAgaRankToRankInt(p.rankId);
        return playerRankInt >= division.min && playerRankInt <= division.max;
      })
      .sort(playerSortLogic);

    let offset = 0;
    playersInDivision.forEach((player, index) => {
      const position = index + 1;
      let points = PLACEMENT_POINTS[position + offset] ?? 1;

      const playedRounds = player.roundScores.filter((score) => score !== "skip").length;

      if (playedRounds < MIN_ROUNDS && !player.roundScores.every((score) => score !== "skip")) {
        points = 0;
        offset--;
      }

      allResults.push({
        position,
        fullName: `${player.givenName} ${player.familyName}`,
        wins: player.wins,
        rankInt: convertAgaRankToRankInt(player.rankId),
        sos: player.sumOfOpponentScores,
        sosos: player.sumOfSumOfOpponentScores,
        score: points,
        agaId: player.memberId,
        divisionLabel: division.label,
      });
    });
  });

  return allResults.reduce((acc, player) => {
    if (!acc[player.divisionLabel]) acc[player.divisionLabel] = [];
    acc[player.divisionLabel].push(player);
    return acc;
  }, {} as Record<string, UnifiedPlayerResult[]>);
}

export function getStandingsMarkdown(results: Record<string, UnifiedPlayerResult[]>) {
  let markdown = "";

  Object.entries(results).forEach(([division, players]) => {
    markdown += `### Division: ${division}\n\n`;
    markdown += `| Pos | AGA ID | Name | Wins | SOS | SOSOS | Points |\n`;
    markdown += `| :--- | :--- | :--- | :--- | :--- | :--- | :--- |\n`;

    players.forEach((p) => {
      markdown += `| ${p.position} | ${p.agaId} | ${p.fullName} ${getRankDisplay(p.rankInt)} | ${p.wins} | ${p.sos} | ${p.sosos} | **${p.score}** |\n`;
    });

    markdown += "\n";
  });

  return markdown;
}

export function buildCombinedStandings(
  rules: Rules,
  players: PlayerData[],
  circuits: Record<string, Circuit>
): { youth: string; adult: string } {
  const youthPlayers: PlayerData[] = [];
  const adultPlayers: PlayerData[] = [];

  for (const player of players) {
    if (circuits[getPlayerKey(player)] === "youth") {
      youthPlayers.push(player);
    } else {
      adultPlayers.push(player);
    }
  }

  return {
    youth: getStandingsMarkdown(getUnifiedStandings(rules.youth, youthPlayers)),
    adult: getStandingsMarkdown(getUnifiedStandings(rules.adult, adultPlayers)),
  };
}
