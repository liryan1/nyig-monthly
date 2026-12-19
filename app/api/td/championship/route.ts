import { DivisionBracketState } from "@/lib/championship";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";

export async function POST(req: Request) {
  try {
    const { year, brackets } = (await req.json()) as {
      year?: string | number;
      brackets?: Record<string, DivisionBracketState>;
    };

    const yearNum = typeof year === "number" ? year : parseInt(year ?? "", 10);
    if (Number.isNaN(yearNum) || !brackets) {
      return NextResponse.json(
        { message: "Valid year and brackets are required" },
        { status: 400 }
      );
    }

    await prisma.season.update({
      where: { year: yearNum },
      data: {
        championship: brackets as unknown as Prisma.InputJsonValue,
      },
    });

    revalidateTag("championship", { expire: 0 });

    return NextResponse.json({ message: "Championship bracket saved" });
  } catch (error) {
    console.error("Error saving championship bracket:", error);
    return NextResponse.json(
      { message: "Internal Server Error" },
      { status: 500 }
    );
  }
}
