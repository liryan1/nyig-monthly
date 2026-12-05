import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildCombinedStandings, getPlayerKey, getUnifiedStandings } from "@/lib/td/getStandings";
import { Circuit, PlayerData, Rules } from "@/lib/td/models";
import { standingsFormSchema } from "@/lib/td/schema";
import { adult as adultDivisions, youth as youthDivisions } from "@/scripts/divisions";

const mockPrisma = vi.hoisted(() => ({
  season: { findUniqueOrThrow: vi.fn() },
  participant: { findMany: vi.fn(), upsert: vi.fn() },
  event: { update: vi.fn() },
  score: { upsert: vi.fn() },
}));

vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));

import { POST as generatePost } from "@/app/api/td/generate-standings/route";
import { parsePlayerData, POST as publishPost } from "@/app/api/td/publish-standings/route";

const rules: Rules = { youth: youthDivisions, adult: adultDivisions };

function makePlayer(overrides: Partial<PlayerData> & Pick<PlayerData, "rowIndex" | "memberId">): PlayerData {
  return {
    givenName: "Player",
    familyName: overrides.memberId,
    rating: 1500,
    rankId: 30,
    wins: 3,
    sumOfOpponentScores: 10,
    sumOfSumOfOpponentScores: 30,
    roundScores: ["2+", "3+", "4+"],
    ...overrides,
  };
}

describe("1. Form validation (standingsFormSchema)", () => {
  it("requires only tournamentUrl when combined is true", () => {
    const valid = standingsFormSchema.safeParse({
      combined: true,
      tournamentUrl: "https://leago.gg/t/abc1234567",
      youthUrl: "",
      adultUrl: "",
    });
    expect(valid.success).toBe(true);

    const invalid = standingsFormSchema.safeParse({
      combined: true,
      tournamentUrl: "   ",
      youthUrl: "abc1234567",
      adultUrl: "def1234567",
    });
    expect(invalid.success).toBe(false);
    if (!invalid.success) {
      expect(invalid.error.issues[0].path).toEqual(["tournamentUrl"]);
    }
  });

  it("requires both youthUrl and adultUrl when combined is false", () => {
    const valid = standingsFormSchema.safeParse({
      combined: false,
      tournamentUrl: "",
      youthUrl: "abc1234567",
      adultUrl: "def1234567",
    });
    expect(valid.success).toBe(true);

    const missingAdult = standingsFormSchema.safeParse({
      combined: false,
      tournamentUrl: "abc1234567",
      youthUrl: "abc1234567",
      adultUrl: "",
    });
    expect(missingAdult.success).toBe(false);
    if (!missingAdult.success) {
      expect(missingAdult.error.issues[0].path).toEqual(["adultUrl"]);
    }
  });
});

describe("2. Standings calculation, min-rounds=3, and circuit switching", () => {
  it("enforces minimum 3 rounds and shifts placement points past ineligible players", () => {
    const players: PlayerData[] = [
      makePlayer({ rowIndex: 1, memberId: "1001", rankId: 31, wins: 2, roundScores: ["2+", "3+", "skip"] }),
      makePlayer({ rowIndex: 2, memberId: "1002", rankId: 31, wins: 2, sumOfOpponentScores: 9, roundScores: ["1-", "3+", "4+"] }),
      makePlayer({ rowIndex: 3, memberId: "1003", rankId: 31, wins: 3, roundScores: ["1-", "2-", "4+", "5+"] }),
      makePlayer({ rowIndex: 4, memberId: "1004", rankId: 31, wins: 2, sumOfOpponentScores: 8, roundScores: ["1+", "2+", "skip", "skip"] }),
      makePlayer({ rowIndex: 5, memberId: "1005", rankId: 31, wins: 2, sumOfOpponentScores: 7, roundScores: ["1+", "2+", "3+", "skip"] }),
    ];

    const grouped = getUnifiedStandings(rules.adult, players);
    expect(grouped["Dan"].map((p) => ({ agaId: p.agaId, pos: p.position, score: p.score }))).toEqual([
      { agaId: "1003", pos: 1, score: 12 },
      { agaId: "1001", pos: 2, score: 0 },
      { agaId: "1002", pos: 3, score: 9 },
      { agaId: "1004", pos: 4, score: 0 },
      { agaId: "1005", pos: 5, score: 7 },
    ]);
  });

  it("splits combined players into separate Youth and Adult divisions with independent points and recalculates on flip", () => {
    const players: PlayerData[] = [
      makePlayer({ rowIndex: 1, memberId: "2001", givenName: "Youth", familyName: "Dan", rankId: 34, wins: 3, sumOfOpponentScores: 12 }),
      makePlayer({ rowIndex: 2, memberId: "2002", givenName: "Adult", familyName: "HighDan", rankId: 34, wins: 3, sumOfOpponentScores: 12 }),
      makePlayer({ rowIndex: 3, memberId: "2003", givenName: "Adult", familyName: "Dan", rankId: 31, wins: 2, sumOfOpponentScores: 10 }),
      makePlayer({ rowIndex: 4, memberId: "2004", givenName: "New", familyName: "Player", rankId: 31, wins: 3, sumOfOpponentScores: 11 }),
    ];

    const initialCircuits: Record<string, Circuit> = {
      "2001": "youth",
      "2002": "adult",
      "2003": "adult",
      "2004": "adult",
    };

    const initial = buildCombinedStandings(rules, players, initialCircuits);
    expect(initial.youth).toContain("### Division: Dan");
    expect(initial.adult).toContain("### Division: High Dan");
    expect(initial.adult).toContain("### Division: Dan");

    expect(parsePlayerData(initial.adult).map((p) => ({ agaId: p.agaId, score: p.score }))).toEqual([
      { agaId: "2002", score: 12 },
      { agaId: "2004", score: 12 },
      { agaId: "2003", score: 9 },
    ]);
    expect(parsePlayerData(initial.youth).map((p) => ({ agaId: p.agaId, score: p.score }))).toEqual([
      { agaId: "2001", score: 12 },
    ]);

    const flipped = buildCombinedStandings(rules, players, { ...initialCircuits, "2004": "youth" });
    expect(parsePlayerData(flipped.adult).map((p) => ({ agaId: p.agaId, score: p.score }))).toEqual([
      { agaId: "2002", score: 12 },
      { agaId: "2003", score: 12 },
    ]);
    expect(parsePlayerData(flipped.youth).map((p) => ({ agaId: p.agaId, score: p.score }))).toEqual([
      { agaId: "2001", score: 12 },
      { agaId: "2004", score: 9 },
    ]);
  });
});

describe("3. POST /api/td/generate-standings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.season.findUniqueOrThrow.mockResolvedValue({ rules });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("fetches single combined Leago URL, looks up circuits in DB, and flags unmatched players", async () => {
    const combinedPlayers: PlayerData[] = [
      makePlayer({ rowIndex: 1, memberId: "3001", givenName: "Known", familyName: "Youth", rankId: 25, wins: 3 }),
      makePlayer({ rowIndex: 2, memberId: "3002", givenName: "Known", familyName: "Adult", rankId: 25, wins: 2 }),
      makePlayer({ rowIndex: 3, memberId: "3003", givenName: "Brand", familyName: "New", rankId: 25, wins: 3 }),
    ];

    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(combinedPlayers), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    mockPrisma.participant.findMany.mockResolvedValue([
      { agaId: "3001", isYouth: true },
      { agaId: "3002", isYouth: false },
    ]);

    const req = new Request("http://localhost/api/td/generate-standings", {
      method: "POST",
      body: JSON.stringify({
        combined: true,
        tournamentUrl: "https://leago.gg/t/comb123456/standings",
      }),
    });

    const res = await generatePost(req);
    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith("https://api.leago.gg/api/v1/tournaments/comb123456/standings");

    const body = await res.json();
    expect(body.combined.unmatchedIds).toEqual(["3003"]);
    expect(body.combined.circuits).toEqual({
      "3001": "youth",
      "3002": "adult",
      "3003": "adult",
    });
    expect(parsePlayerData(body.youth).map((p) => p.agaId)).toEqual(["3001"]);
    expect(parsePlayerData(body.adult).map((p) => p.agaId)).toEqual(["3003", "3002"]);
  });

  it("still supports separate Youth and Adult links when combined is false", async () => {
    const youthOnly = [makePlayer({ rowIndex: 1, memberId: "4001", rankId: 25 })];
    const adultOnly = [makePlayer({ rowIndex: 1, memberId: "4002", rankId: 33 })];

    const fetchMock = vi.fn((url: string) =>
      Promise.resolve(new Response(JSON.stringify(url.includes("youth12345") ? youthOnly : adultOnly), { status: 200 }))
    );
    vi.stubGlobal("fetch", fetchMock);

    const req = new Request("http://localhost/api/td/generate-standings", {
      method: "POST",
      body: JSON.stringify({
        combined: false,
        youthUrl: "youth12345",
        adultUrl: "adult67890",
      }),
    });

    const res = await generatePost(req);
    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const body = await res.json();
    expect(body.combined).toBeUndefined();
    expect(parsePlayerData(body.youth).map((p) => p.agaId)).toEqual(["4001"]);
    expect(parsePlayerData(body.adult).map((p) => p.agaId)).toEqual(["4002"]);
  });
});

describe("4. POST /api/td/publish-standings & end-to-end combined flow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.season.findUniqueOrThrow.mockResolvedValue({ rules });
    mockPrisma.event.update.mockResolvedValue({});
    mockPrisma.participant.upsert.mockImplementation(async ({ where }: { where: { agaId: string } }) => ({
      agaId: where.agaId,
    }));
    mockPrisma.score.upsert.mockResolvedValue({});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("rejects missing eventId with 400", async () => {
    const req = new Request("http://localhost/api/td/publish-standings", {
      method: "POST",
      body: JSON.stringify({ eventId: "", youth: "", adult: "" }),
    });
    const res = await publishPost(req);
    expect(res.status).toBe(400);
    expect(mockPrisma.event.update).not.toHaveBeenCalled();
  });

  it("rejects duplicate AGA IDs across Youth and Adult markdown without writing to DB", async () => {
    const dupRow =
      "### Division: Dan\n\n| Pos | AGA ID | Name | Wins | SOS | SOSOS | Points |\n| :--- | :--- | :--- | :--- | :--- | :--- | :--- |\n| 1 | 5001 | Alice Smith 2d | 3 | 10 | 30 | **12** |\n";

    const req = new Request("http://localhost/api/td/publish-standings", {
      method: "POST",
      body: JSON.stringify({ eventId: "evt1", youth: dupRow, adult: dupRow }),
    });
    const res = await publishPost(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.message).toContain("5001");
    expect(mockPrisma.event.update).not.toHaveBeenCalled();
    expect(mockPrisma.participant.upsert).not.toHaveBeenCalled();
  });

  it("round-trips generate -> flip unmatched player to Youth -> publish with updated isYouth and scores", async () => {
    const combinedPlayers: PlayerData[] = [
      makePlayer({ rowIndex: 1, memberId: "6001", givenName: "New", familyName: "Kid", rankId: 25, wins: 3 }),
      makePlayer({ rowIndex: 2, memberId: "6002", givenName: "Adult", familyName: "One", rankId: 25, wins: 2 }),
    ];

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify(combinedPlayers), { status: 200 }))
    );
    mockPrisma.participant.findMany.mockResolvedValue([{ agaId: "6002", isYouth: false }]);

    const genRes = await generatePost(
      new Request("http://localhost/api/td/generate-standings", {
        method: "POST",
        body: JSON.stringify({ combined: true, tournamentUrl: "abcd123456" }),
      })
    );
    const generated = await genRes.json();
    expect(generated.combined.unmatchedIds).toEqual(["6001"]);

    const nextCircuits: Record<string, Circuit> = {
      ...generated.combined.circuits,
      [getPlayerKey(combinedPlayers[0])]: "youth",
    };
    const recalculated = buildCombinedStandings(
      generated.combined.rules,
      generated.combined.players,
      nextCircuits
    );

    const pubRes = await publishPost(
      new Request("http://localhost/api/td/publish-standings", {
        method: "POST",
        body: JSON.stringify({ eventId: "evt-dec", ...recalculated }),
      })
    );
    expect(pubRes.status).toBe(200);

    expect(mockPrisma.participant.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { agaId: "6001" },
        update: expect.objectContaining({ isYouth: true }),
        create: expect.objectContaining({ isYouth: true }),
      })
    );
    expect(mockPrisma.participant.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { agaId: "6002" },
        update: expect.objectContaining({ isYouth: false }),
        create: expect.objectContaining({ isYouth: false }),
      })
    );
    expect(mockPrisma.score.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ agaId: "6001", value: 12 }),
      })
    );
    expect(mockPrisma.score.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ agaId: "6002", value: 12 }),
      })
    );
  });
});
