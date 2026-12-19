import ChampionshipPage from "@/components/ChampionshipPage";
import { LogoWithText } from "@/components/Logo";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import YearSelect from "@/components/YearSelect";
import { Circuit } from "@/lib/championship";
import { getSeasonChampionshipData } from "@/lib/championship-server";
import { AlertCircle, ArrowLeftIcon, EyeIcon } from "lucide-react";
import Link from "next/link";

export const dynamic = "force-dynamic";

interface PageProps {
  searchParams?: Promise<{ circuit?: string; year?: string }>;
}

export default async function TdChampionship({ searchParams }: PageProps) {
  const params = await searchParams;
  const initialCircuit: Circuit =
    params?.circuit === "adult" ? "adult" : "youth";
  const yearStr = params?.year ?? new Date().getFullYear().toString();

  const { pools, savedBrackets, errorMessage } =
    await getSeasonChampionshipData(yearStr);

  return (
    <div className="flex min-h-screen items-center justify-center">
      <main className="min-h-screen w-full max-w-6xl p-4 sm:p-16 pb-0 space-y-6 sm:space-y-10">
        <div className="flex justify-between flex-col sm:flex-row items-center gap-3">
          <LogoWithText h={36} text="TD Championship" />
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link href="/td">
                <ArrowLeftIcon />
                TD Home
              </Link>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <Link
                href={`/championship?year=${yearStr}&circuit=${initialCircuit}`}
              >
                <EyeIcon />
                Public View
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
          />
        )}
      </main>
    </div>
  );
}
