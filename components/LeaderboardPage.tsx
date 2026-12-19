import CategoryTabs from "@/components/CategoryTabs";
import CollapsibleLeaderboard from "@/components/Leaderboard";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { getLeaderboardData } from "@/lib/leaderboard-server";
import { AlertCircle } from "lucide-react";
import { Suspense } from "react";
import { LeaderboardSkeleton } from "./LeaderboardSkeleton";

interface LeaderboardProps {
  circuit: string;
  year: string;
}

async function LeaderboardData({ circuit, year }: LeaderboardProps) {
  const normalizedCircuit = circuit === "adult" ? "adult" : "youth";
  const yearNum = parseInt(year, 10);

  let result = null;
  let errorDetail: string | null = null;

  try {
    if (Number.isNaN(yearNum)) {
      errorDetail = "Invalid year";
    } else {
      result = await getLeaderboardData(normalizedCircuit, yearNum);
      if (!result) errorDetail = "Season not found";
    }
  } catch (error) {
    errorDetail = error instanceof Error ? error.message : "Unknown error";
  }

  if (!result) {
    return (
      <Alert variant="destructive" className="max-w-2xl mx-auto my-8">
        <AlertCircle className="h-4 w-4" />
        <AlertTitle>Connection Error</AlertTitle>
        <AlertDescription className="flex flex-col gap-4">
          <p>
            We couldn&apos;t load the leaderboard data for this circuit. Refresh
            the page to try again.
          </p>
          {errorDetail && <p className="text-xs opacity-80">{errorDetail}</p>}
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <CollapsibleLeaderboard
      events={result.events}
      data={result.data}
      year={year}
    />
  );
}

export default async function LeaderboardPage(props: LeaderboardProps) {
  return (
    <div className="container mx-auto space-y-2">
      <p className="text-muted-foreground">
        Click on the month to see tournament results.
      </p>
      <CategoryTabs />

      <Suspense fallback={<LeaderboardSkeleton />}>
        <LeaderboardData {...props} />
      </Suspense>
    </div>
  );
}
