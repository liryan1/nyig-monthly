import { getLeaderboardData } from "@/lib/leaderboard-server";
import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const currentYear = new Date().getFullYear();
  const year = parseInt(searchParams.get("year") || currentYear.toString(), 10);
  const circuit = searchParams.get("circuit") === "adult" ? "adult" : "youth";

  if (Number.isNaN(year)) {
    return NextResponse.json({ error: "Invalid year" }, { status: 400 });
  }

  const result = await getLeaderboardData(circuit, year);
  if (!result) {
    return NextResponse.json({ error: "Season not found" }, { status: 404 });
  }

  return NextResponse.json(result);
}
