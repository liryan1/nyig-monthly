"use client";

import { useCallback, useMemo, useState } from "react";
import {
  Circuit,
  createInitialBracketState,
  DivisionBracketState,
  DivisionPool,
  getDivisionKey,
  getPlacements,
} from "@/lib/championship";
import { DivisionBracket } from "@/components/DivisionBracket";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Crown, LoaderCircle } from "lucide-react";
import { toast } from "sonner";

interface ChampionshipPageProps {
  year: string;
  initialCircuit: Circuit;
  pools: Record<Circuit, DivisionPool[]>;
  savedBrackets?: Record<string, DivisionBracketState> | null;
  readOnly?: boolean;
}

function buildDefaultBrackets(
  pools: Record<Circuit, DivisionPool[]>
): Record<string, DivisionBracketState> {
  const result: Record<string, DivisionBracketState> = {};
  for (const circuit of ["youth", "adult"] as const) {
    for (const pool of pools[circuit]) {
      result[getDivisionKey(circuit, pool.division)] =
        createInitialBracketState(pool.players);
    }
  }
  return result;
}

export default function ChampionshipPage({
  year,
  initialCircuit,
  pools,
  savedBrackets,
  readOnly = false,
}: ChampionshipPageProps) {
  const defaultBrackets = useMemo(() => buildDefaultBrackets(pools), [pools]);

  const [brackets, setBrackets] = useState<Record<string, DivisionBracketState>>(
    () => ({
      ...defaultBrackets,
      ...(savedBrackets ?? {}),
    })
  );
  const [isSaving, setIsSaving] = useState(false);

  const persistBrackets = useCallback(
    async (next: Record<string, DivisionBracketState>) => {
      setIsSaving(true);
      try {
        const res = await fetch("/api/td/championship", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ year, brackets: next }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => null);
          toast.error(data?.message ?? "Failed to save championship bracket");
        }
      } catch {
        toast.error("Failed to save championship bracket");
      } finally {
        setIsSaving(false);
      }
    },
    [year]
  );

  const updateDivision = (
    circuit: Circuit,
    division: string,
    next: DivisionBracketState
  ) => {
    if (readOnly) return;
    const key = getDivisionKey(circuit, division);
    const nextBrackets = { ...brackets, [key]: next };
    setBrackets(nextBrackets);
    void persistBrackets(nextBrackets);
  };

  const resetDivision = (circuit: Circuit, pool: DivisionPool) => {
    if (readOnly) return;
    const key = getDivisionKey(circuit, pool.division);
    const nextBrackets = {
      ...brackets,
      [key]: createInitialBracketState(pool.players),
    };
    setBrackets(nextBrackets);
    void persistBrackets(nextBrackets);
  };

  const allDivisions = [
    ...pools.youth.map((p) => ({ ...p, circuit: "youth" as const })),
    ...pools.adult.map((p) => ({ ...p, circuit: "adult" as const })),
  ];

  const crownedChampions = allDivisions
    .map((pool) => {
      const state = brackets[getDivisionKey(pool.circuit, pool.division)];
      const champion = state ? getPlacements(state)[0] : null;
      return {
        circuit: pool.circuit,
        division: pool.division,
        champion,
      };
    })
    .filter((item) => item.champion !== null);

  return (
    <div className="space-y-6">
      {!readOnly && isSaving && (
        <div className="flex items-center justify-end gap-1.5 text-xs text-muted-foreground">
          <LoaderCircle className="size-3.5 animate-spin" />
          Saving...
        </div>
      )}

      {crownedChampions.length > 0 && (
        <div className="rounded-xl border bg-amber-500/5 border-amber-500/30 p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-amber-700 dark:text-amber-400">
            <Crown className="size-4" />
            {year} Division Champions
          </div>
          <div className="flex flex-wrap gap-2">
            {crownedChampions.map(({ circuit, division, champion }) => (
              <Badge
                key={getDivisionKey(circuit, division)}
                variant="outline"
                className="bg-background py-1 px-2.5 gap-1.5"
              >
                <span className="uppercase text-[10px] text-muted-foreground font-semibold">
                  {circuit} {division}:
                </span>
                <span className="font-semibold">{champion?.name}</span>
                {champion?.rank && (
                  <span className="text-muted-foreground">
                    ({champion.rank})
                  </span>
                )}
              </Badge>
            ))}
          </div>
        </div>
      )}

      <Tabs defaultValue={initialCircuit}>
        <TabsList className="grid w-full grid-cols-2 h-12 p-1 bg-muted/50 rounded-lg">
          <TabsTrigger
            value="youth"
            className="rounded-md data-[state=active]:bg-background data-[state=active]:shadow-sm font-semibold uppercase tracking-wider"
          >
            Youth Circuit
          </TabsTrigger>
          <TabsTrigger
            value="adult"
            className="rounded-md data-[state=active]:bg-background data-[state=active]:shadow-sm font-semibold uppercase tracking-wider"
          >
            Adult Circuit
          </TabsTrigger>
        </TabsList>

        {(["youth", "adult"] as const).map((circuit) => (
          <TabsContent key={circuit} value={circuit} className="space-y-6 mt-4">
            {pools[circuit].length === 0 ? (
              <div className="rounded-xl border p-8 text-center text-sm text-muted-foreground">
                No divisions found for {circuit} circuit in {year}.
              </div>
            ) : (
              pools[circuit].map((pool) => {
                const key = getDivisionKey(circuit, pool.division);
                const state =
                  brackets[key] ?? createInitialBracketState(pool.players);
                return (
                  <DivisionBracket
                    key={key}
                    pool={pool}
                    state={state}
                    readOnly={readOnly}
                    onChange={(next) =>
                      updateDivision(circuit, pool.division, next)
                    }
                    onReset={() => resetDivision(circuit, pool)}
                  />
                );
              })
            )}
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}
