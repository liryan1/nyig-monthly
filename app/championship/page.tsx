import ChampionshipPage from "@/components/ChampionshipPage";
import { LogoWithText } from "@/components/Logo";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import YearSelect from "@/components/YearSelect";
import { Circuit } from "@/lib/championship";
import { getCachedSeasonChampionshipData } from "@/lib/championship-server";
import { AlertCircle, ArrowLeftIcon, ScaleIcon } from "lucide-react";
import Link from "next/link";

export const dynamic = "force-dynamic";

interface PageProps {
  searchParams?: Promise<{ circuit?: string; year?: string }>;
}

export default async function Championship({ searchParams }: PageProps) {
  const params = await searchParams;
  const initialCircuit: Circuit =
    params?.circuit === "adult" ? "adult" : "youth";
  const yearStr = params?.year ?? new Date().getFullYear().toString();

  const { pools, savedBrackets, errorMessage } =
    await getCachedSeasonChampionshipData(yearStr);

  return (
    <div className="flex min-h-screen items-center justify-center">
      <main className="min-h-screen w-full max-w-6xl p-4 sm:p-16 pb-0 space-y-6 sm:space-y-10">
        <div className="flex justify-between flex-col sm:flex-row items-center gap-3">
          <LogoWithText h={36} text="Championship Bracket" />
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link href={`/?year=${yearStr}&circuit=${initialCircuit}`}>
                <ArrowLeftIcon />
                Leaderboard
              </Link>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <Link href="/rules2026">
                Rules
                <ScaleIcon />
              </Link>
            </Button>
            <YearSelect />
          </div>
        </div>

        {errorMessage || !pools ? (
          <Alert variant="destructive" className="max-w-2xl mx-auto">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Unable to load championship</AlertTitle>
            <AlertDescription>{errorMessage}</AlertDescription>
          </Alert>
        ) : (
          <ChampionshipPage
            key={yearStr}
            year={yearStr}
            initialCircuit={initialCircuit}
            pools={pools}
            savedBrackets={savedBrackets}
            readOnly
          />
        )}
      </main>
    </div>
  );
}
