"use client";

import { RefObject, useEffect, useRef, useState } from "react";
import {
  ChampionshipPlayer,
  DivisionBracketState,
  DivisionPool,
  getFinalists,
  getPlacements,
  getSemifinalLosers,
  MatchSide,
  setFinalWinner,
  setSemifinalWinner,
  setThirdPlaceWinner,
  updateBracketSeed,
} from "@/lib/championship";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Check, Crown, Pencil, RotateCcw, Trophy } from "lucide-react";

interface DivisionBracketProps {
  pool: DivisionPool;
  state: DivisionBracketState;
  readOnly?: boolean;
  onChange?: (next: DivisionBracketState) => void;
  onReset?: () => void;
}

interface PlayerSlotProps {
  seedLabel?: string;
  placeholder: string;
  player: ChampionshipPlayer | null;
  isWinner: boolean;
  isEliminated: boolean;
  readOnly?: boolean;
  compact?: boolean;
  canMarkWinner: boolean;
  onToggleWinner?: () => void;
  onEdit?: () => void;
}

function PlayerSlot({
  seedLabel,
  placeholder,
  player,
  isWinner,
  isEliminated,
  readOnly,
  compact,
  canMarkWinner,
  onToggleWinner,
  onEdit,
}: PlayerSlotProps) {
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-sm transition-colors",
        compact && "px-2.5 py-1 text-xs",
        isWinner && "border-emerald-500 bg-emerald-500/10",
        isEliminated && "opacity-55 bg-muted/30",
        !isWinner && !isEliminated && "bg-background"
      )}
    >
      <div className="flex items-center gap-2 min-w-0 flex-1">
        {seedLabel && (
          <span className="text-xs font-mono font-semibold text-muted-foreground shrink-0 w-5">
            {seedLabel}
          </span>
        )}
        {player ? (
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            <span className="font-medium truncate">{player.name}</span>
            {player.rank && (
              <Badge
                variant="outline"
                className="px-1.5 py-0 text-[length:inherit]"
              >
                {player.rank}
              </Badge>
            )}
          </div>
        ) : (
            <span className="text-xs text-muted-foreground italic truncate pr-0.5">
            {placeholder}
          </span>
        )}
      </div>

      <div className="flex items-center gap-1 shrink-0">
        {!readOnly && onEdit && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-muted-foreground hover:text-foreground"
            onClick={onEdit}
            title="Change player"
          >
            <Pencil className="size-3.5" />
          </Button>
        )}
        {readOnly ? (
          isWinner && (
            <Badge
              className={cn(
                "h-6 px-2 text-xs gap-1 bg-emerald-600 text-white border-0",
                compact && "h-5 px-1.5 text-[10px]"
              )}
            >
              <Check className="size-3" />
              Won
            </Badge>
          )
        ) : (
          <Button
            type="button"
            variant={isWinner ? "default" : "outline"}
            size="sm"
            disabled={!canMarkWinner}
            onClick={onToggleWinner}
            className={cn(
              "h-7 px-2 text-xs gap-1",
              compact && "h-6",
              isWinner && "bg-emerald-600 hover:bg-emerald-700 text-white"
            )}
            title={isWinner ? "Unmark winner" : "Mark as winner"}
          >
            <Check className="size-3" />
            <span className="hidden sm:inline">{isWinner ? "Won" : "Win"}</span>
          </Button>
        )}
      </div>
    </div>
  );
}

const PLACES = [
  { label: "1st", className: "text-amber-500" },
  { label: "2nd", className: "text-slate-400" },
  { label: "3rd", className: "text-orange-600" },
  { label: "4th", className: "text-muted-foreground" },
];

type MatchSlot = Pick<
  PlayerSlotProps,
  "player" | "placeholder" | "seedLabel" | "onEdit"
>;

interface MatchProps {
  title: string;
  winner: MatchSide | null;
  slots: Record<MatchSide, MatchSlot>;
  readOnly?: boolean;
  compact?: boolean;
  anchor?: string;
  className?: string;
  onToggle: (side: MatchSide) => void;
}

function Match({
  title,
  winner,
  slots,
  readOnly,
  compact,
  anchor,
  className,
  onToggle,
}: MatchProps) {
  return (
    <div className={cn("space-y-2", className)}>
      <div
        className={cn(
          "text-xs font-semibold uppercase tracking-wider text-muted-foreground",
          compact && "text-[10px]"
        )}
      >
        {title}
      </div>
      <div className="space-y-1.5" data-anchor={anchor}>
        {(["top", "bottom"] as const).map((side) => (
          <PlayerSlot
            key={side}
            {...slots[side]}
            isWinner={winner === side}
            isEliminated={winner !== null && winner !== side}
            readOnly={readOnly}
            compact={compact}
            canMarkWinner={Boolean(slots[side].player)}
            onToggleWinner={() => onToggle(side)}
          />
        ))}
      </div>
    </div>
  );
}

// Elbow lines from each semifinal pairing into the final, measured from the
// data-anchor elements so they follow the layout as it resizes.
function useBracketLines(ref: RefObject<HTMLDivElement | null>) {
  const [lines, setLines] = useState<string[]>([]);

  useEffect(() => {
    const container = ref.current;
    if (!container) return;

    const observer = new ResizeObserver(() => {
      const origin = container.getBoundingClientRect();
      const rect = (anchor: string) =>
        container
          .querySelector(`[data-anchor="${anchor}"]`)!
          .getBoundingClientRect();
      const final = rect("final");
      const endX = final.left - origin.left;
      const endY = final.top + final.height / 2 - origin.top;

      setLines(
        ["sf1", "sf2"].map((anchor) => {
          const sf = rect(anchor);
          const startX = sf.right - origin.left;
          const startY = sf.top + sf.height / 2 - origin.top;
          return `M${startX} ${startY}H${(startX + endX) / 2}V${endY}H${endX}`;
        })
      );
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [ref]);

  return lines;
}

export function DivisionBracket({
  pool,
  state,
  readOnly = false,
  onChange,
  onReset,
}: DivisionBracketProps) {
  const [editingSeed, setEditingSeed] = useState<0 | 1 | 2 | 3 | null>(null);
  const [search, setSearch] = useState("");
  const [customName, setCustomName] = useState("");
  const [customRank, setCustomRank] = useState("");
  const bracketRef = useRef<HTMLDivElement>(null);
  const bracketLines = useBracketLines(bracketRef);

  const finalists = getFinalists(state);
  const semifinalLosers = getSemifinalLosers(state);
  const placements = getPlacements(state);
  const champion = placements[0];

  const openEditDialog = (seedIdx: 0 | 1 | 2 | 3) => {
    setEditingSeed(seedIdx);
    setSearch("");
    setCustomName("");
    setCustomRank("");
  };

  const handleSelectPlayer = (player: ChampionshipPlayer | null) => {
    if (editingSeed === null || readOnly) return;
    onChange?.(updateBracketSeed(state, editingSeed, player));
    setEditingSeed(null);
  };

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = customName.trim();
    if (!trimmedName || editingSeed === null) return;

    handleSelectPlayer({
      id: `custom-${Date.now()}`,
      name: trimmedName,
      rank: customRank.trim(),
      points: 0,
    });
  };

  const filteredPlayers = pool.players.filter((p) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      p.id.toLowerCase().includes(q) ||
      p.rank.toLowerCase().includes(q)
    );
  });

  const seedSlot = (i: 0 | 1 | 2 | 3): MatchSlot => ({
    seedLabel: `#${i + 1}`,
    placeholder: `Seed ${i + 1} (Empty)`,
    player: state.seeds[i],
    onEdit: () => openEditDialog(i),
  });

  return (
    <Card className="overflow-hidden gap-4 pt-0">
      <CardHeader className="border-b bg-muted/20 gap-0 pt-4 [.border-b]:pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <CardTitle className="text-lg uppercase tracking-wide">
              {pool.division}
            </CardTitle>
            {champion && (
              <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30 gap-1">
                <Crown className="size-3" />
                {champion.name}
                {champion.rank ? ` (${champion.rank})` : ""}
              </Badge>
            )}
          </div>
          {!readOnly && onReset && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onReset}
              className="h-8 text-xs text-muted-foreground hover:text-foreground gap-1.5"
            >
              <RotateCcw className="size-3.5" />
              Reset to Top 4
            </Button>
          )}
        </div>
      </CardHeader>

      <CardContent>
        <div
          ref={bracketRef}
          className="relative grid grid-cols-1 lg:grid-cols-11 lg:gap-x-10 items-center"
        >
          <svg
            aria-hidden
            className="pointer-events-none absolute inset-0 hidden size-full lg:block"
          >
            {bracketLines.map((d, i) => (
              <path
                key={i}
                d={d}
                className="fill-none stroke-muted-foreground/50"
                strokeWidth={1.5}
              />
            ))}
          </svg>

          {/* Stretch so SF1/SF2 sit at the row's top/bottom, around the final */}
          <div className="lg:col-span-4 self-stretch flex flex-col justify-between gap-5">
            <Match
              title="Semifinal 1 (#1 vs #4)"
              winner={state.sf1Winner}
              slots={{ top: seedSlot(0), bottom: seedSlot(3) }}
              readOnly={readOnly}
              anchor="sf1"
              onToggle={(side) =>
                onChange?.(setSemifinalWinner(state, "sf1", side))
              }
            />
            <Match
              title="Semifinal 2 (#2 vs #3)"
              winner={state.sf2Winner}
              slots={{ top: seedSlot(1), bottom: seedSlot(2) }}
              readOnly={readOnly}
              anchor="sf2"
              onToggle={(side) =>
                onChange?.(setSemifinalWinner(state, "sf2", side))
              }
            />
          </div>

          {/* Equal 1fr rows around the final keep it level with the semifinals */}
          <div className="lg:col-span-4 grid gap-4 lg:grid-rows-[1fr_auto_1fr]">
            <Match
              className="lg:row-start-2"
              title="Championship Final"
              winner={state.finalWinner}
              slots={{
                top: {
                  player: finalists.top,
                  placeholder: "Winner of Semifinal 1",
                },
                bottom: {
                  player: finalists.bottom,
                  placeholder: "Winner of Semifinal 2",
                },
              }}
              readOnly={readOnly}
              anchor="final"
              onToggle={(side) => onChange?.(setFinalWinner(state, side))}
            />
            <Match
              className="lg:row-start-3"
              title="3rd Place Match"
              winner={state.thirdPlaceWinner}
              slots={{
                top: {
                  player: semifinalLosers.top,
                  placeholder: "Loser of Semifinal 1",
                },
                bottom: {
                  player: semifinalLosers.bottom,
                  placeholder: "Loser of Semifinal 2",
                },
              }}
              readOnly={readOnly}
              compact
              onToggle={(side) => onChange?.(setThirdPlaceWinner(state, side))}
            />
          </div>

          <div
            className={cn(
              "lg:col-span-3 rounded-xl border p-4 space-y-2.5 transition-colors",
              champion
                ? "border-amber-500/50 bg-amber-500/10"
                : "border-dashed bg-muted/20"
            )}
          >
            <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              <Trophy
                className={cn(
                  "size-4",
                  champion ? "text-amber-500" : "text-muted-foreground/40"
                )}
              />
              Final Standings
            </div>
            <ol className="space-y-1.5">
              {placements.map((player, i) => (
                <li
                  key={PLACES[i].label}
                  className="flex items-center gap-2 text-sm"
                >
                  <span
                    className={cn(
                      "w-7 shrink-0 text-xs font-bold",
                      PLACES[i].className
                    )}
                  >
                    {PLACES[i].label}
                  </span>
                  {player ? (
                    <>
                      <span className="font-medium truncate">
                        {player.name}
                      </span>
                      {player.rank && (
                        <Badge
                          variant="outline"
                          className="px-1.5 py-0 text-[length:inherit]"
                        >
                          {player.rank}
                        </Badge>
                      )}
                    </>
                  ) : (
                    <span className="text-xs text-muted-foreground italic">
                      TBD
                    </span>
                  )}
                </li>
              ))}
            </ol>
          </div>
        </div>
      </CardContent>

      {!readOnly && (
        <Dialog
          open={editingSeed !== null}
          onOpenChange={(open) => !open && setEditingSeed(null)}
        >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              Change Seed #{editingSeed !== null ? editingSeed + 1 : ""} —{" "}
              {pool.division}
            </DialogTitle>
            <DialogDescription>
              Select a player from the division standings or enter a custom player.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <Input
              placeholder="Search division players..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />

            <div className="max-h-56 overflow-y-auto rounded-md border divide-y">
              {filteredPlayers.length === 0 ? (
                <div className="p-4 text-center text-xs text-muted-foreground">
                  No matching players in this division.
                </div>
              ) : (
                filteredPlayers.map((player, idx) => {
                  const seedPos = state.seeds.findIndex(
                    (s) => s?.id === player.id
                  );
                  return (
                    <button
                      key={player.id}
                      type="button"
                      onClick={() => handleSelectPlayer(player)}
                      className="w-full flex items-center justify-between px-3 py-2 text-left text-sm hover:bg-muted/50 transition-colors"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-xs text-muted-foreground font-mono w-6 shrink-0">
                          #{idx + 1}
                        </span>
                        <span className="font-medium truncate">
                          {player.name}
                        </span>
                        <Badge variant="outline" className="h-4 text-[10px]">
                          {player.rank}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {seedPos !== -1 && (
                          <Badge variant="secondary" className="h-4 text-[10px]">
                            Seed #{seedPos + 1}
                          </Badge>
                        )}
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {player.points} pts
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            <form onSubmit={handleCustomSubmit} className="space-y-2 pt-2 border-t">
              <div className="text-xs font-medium text-muted-foreground">
                Or enter custom player
              </div>
              <div className="flex gap-2">
                <Input
                  placeholder="Player name"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  className="flex-1"
                />
                <Input
                  placeholder="Rank (e.g. 2d)"
                  value={customRank}
                  onChange={(e) => setCustomRank(e.target.value)}
                  className="w-28"
                />
                <Button type="submit" size="sm" disabled={!customName.trim()}>
                  Set
                </Button>
              </div>
            </form>

            <div className="flex justify-end">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleSelectPlayer(null)}
              >
                Clear Slot
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
      )}
    </Card>
  );
}
