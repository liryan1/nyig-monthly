import { describe, expect, it } from "vitest";
import {
  ChampionshipPlayer,
  computeDivisionPools,
  createInitialBracketState,
  getBest5Total,
  getFinalists,
  getPlacements,
  getSemifinalLosers,
  SeasonEventInput,
  SeasonRules,
  setFinalWinner,
  setSemifinalWinner,
  setThirdPlaceWinner,
  updateBracketSeed,
} from "@/lib/championship";

const makePlayer = (id: string, name: string, rank = "1d", points = 50): ChampionshipPlayer => ({
  id,
  name,
  rank,
  points,
});

describe("getBest5Total", () => {
  it("sums only the top 5 scores", () => {
    expect(getBest5Total([12, 9, 7, 6, 5, 4, 3])).toBe(39);
    expect(getBest5Total([12, 9])).toBe(21);
    expect(getBest5Total([])).toBe(0);
  });
});

describe("computeDivisionPools", () => {
  const rules: SeasonRules = {
    youth: [
      { label: "Dan", min: 0, max: 9 },
      { label: "SDK", min: -9, max: -1 },
    ],
    adult: [{ label: "Open", min: 3, max: 9 }],
  };

  const events: SeasonEventInput[] = [
    {
      id: "e1",
      scores: [
        { value: 12, rankInt: 1, participant: { agaId: "1", name: "Alice", rankInt: 1, isYouth: true } },
        { value: 9, rankInt: 0, participant: { agaId: "2", name: "Bob", rankInt: 0, isYouth: true } },
        { value: 12, rankInt: 4, participant: { agaId: "3", name: "Carol", rankInt: 4, isYouth: false } },
      ],
    },
    {
      id: "e2",
      scores: [
        { value: 7, rankInt: 1, participant: { agaId: "1", name: "Alice", rankInt: 1, isYouth: true } },
        { value: 12, rankInt: 0, participant: { agaId: "2", name: "Bob", rankInt: 0, isYouth: true } },
      ],
    },
  ];

  it("groups by circuit and division and sorts by Best-5 points descending", () => {
    const pools = computeDivisionPools(rules, events);

    expect(pools.youth).toHaveLength(2);
    expect(pools.youth[0].division).toBe("Dan");
    expect(pools.youth[0].players.map((p) => [p.name, p.points])).toEqual([
      ["Bob", 21],
      ["Alice", 19],
    ]);
    expect(pools.youth[1].players).toEqual([]);

    expect(pools.adult).toHaveLength(1);
    expect(pools.adult[0].players).toEqual([
      { id: "3", name: "Carol", rank: "5d", points: 12 },
    ]);
  });
});

describe("bracket state transitions", () => {
  const p1 = makePlayer("1", "Seed 1", "3d", 60);
  const p2 = makePlayer("2", "Seed 2", "2d", 55);
  const p3 = makePlayer("3", "Seed 3", "1d", 50);
  const p4 = makePlayer("4", "Seed 4", "1d", 45);
  const p5 = makePlayer("5", "Sub 5", "1k", 40);

  it("places top 4 players into seeds 1..4", () => {
    const state = createInitialBracketState([p1, p2, p3, p4, p5]);
    expect(state.seeds).toEqual([p1, p2, p3, p4]);
    expect(getPlacements(state)[0]).toBeNull();
  });

  it("advances semifinal winners to the final and crowns champion", () => {
    let state = createInitialBracketState([p1, p2, p3, p4]);
    state = setSemifinalWinner(state, "sf1", "top"); // p1 wins SF1
    state = setSemifinalWinner(state, "sf2", "bottom"); // p3 wins SF2

    expect(getFinalists(state)).toEqual({ top: p1, bottom: p3 });

    state = setFinalWinner(state, "bottom"); // p3 wins Final
    expect(getPlacements(state)[0]).toEqual(p3);
  });

  it("toggles winner off when clicking the same side again", () => {
    let state = createInitialBracketState([p1, p2, p3, p4]);
    state = setSemifinalWinner(state, "sf1", "top");
    state = setSemifinalWinner(state, "sf2", "top");
    state = setFinalWinner(state, "top");
    expect(getPlacements(state)[0]).toEqual(p1);

    state = setSemifinalWinner(state, "sf1", "top");
    expect(state.sf1Winner).toBeNull();
    expect(state.finalWinner).toBeNull();
    expect(getPlacements(state)[0]).toBeNull();
  });

  it("clears affected semifinal and final winner when a seed player is manually changed", () => {
    let state = createInitialBracketState([p1, p2, p3, p4]);
    state = setSemifinalWinner(state, "sf1", "top");
    state = setSemifinalWinner(state, "sf2", "bottom");
    state = setFinalWinner(state, "top");

    state = updateBracketSeed(state, 0, p5);
    expect(state.seeds[0]).toEqual(p5);
    expect(state.sf1Winner).toBeNull();
    expect(state.sf2Winner).toBe("bottom");
    expect(state.finalWinner).toBeNull();
    expect(getPlacements(state)[0]).toBeNull();
  });

  it("sends semifinal losers to the 3rd-place match and ranks all four", () => {
    let state = createInitialBracketState([p1, p2, p3, p4]);
    state = setSemifinalWinner(state, "sf1", "bottom"); // p4 upsets p1
    state = setSemifinalWinner(state, "sf2", "top"); // p2 beats p3

    expect(getSemifinalLosers(state)).toEqual({ top: p1, bottom: p3 });
    expect(getPlacements(state)).toEqual([null, null, null, null]);

    state = setFinalWinner(state, "top"); // p4 wins Final
    state = setThirdPlaceWinner(state, "bottom"); // p3 beats p1
    expect(getPlacements(state)).toEqual([p4, p2, p3, p1]);
  });

  it("clears the 3rd-place result on the side whose semifinal changed", () => {
    let state = createInitialBracketState([p1, p2, p3, p4]);
    state = setSemifinalWinner(state, "sf1", "top");
    state = setSemifinalWinner(state, "sf2", "top");
    state = setThirdPlaceWinner(state, "top");

    expect(setSemifinalWinner(state, "sf2", "bottom").thirdPlaceWinner).toBe("top");
    expect(setSemifinalWinner(state, "sf1", "bottom").thirdPlaceWinner).toBeNull();
    expect(updateBracketSeed(state, 3, p5).thirdPlaceWinner).toBeNull();
  });
});
