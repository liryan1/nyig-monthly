"use client";

import { useState } from "react";
import {
  ChampionshipPlayer,
  DivisionBracketState,
  DivisionPool,
  getChampion,
  getFinalists,
  MatchSide,
  setFinalWinner,
  setSemifinalWinner,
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
  canMarkWinner,
  onToggleWinner,
  onEdit,
}: PlayerSlotProps) {
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 transition-colors",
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
            <span className="font-medium text-sm truncate">{player.name}</span>
            {player.rank && (
              <Badge variant="outline" className="h-4 px-1.5 text-[10px] shrink-0">
                {player.rank}
              </Badge>
            )}
            {player.points > 0 && (
              <span className="text-[11px] text-muted-foreground tabular-nums shrink-0 hidden sm:inline">
                ({player.points} pts)
              </span>
            )}
          </div>
        ) : (
          <span className="text-xs text-muted-foreground italic truncate">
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
            <Badge className="h-6 px-2 text-xs gap-1 bg-emerald-600 text-white border-0">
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

  const finalists = getFinalists(state);
  const champion = getChampion(state);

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

  const renderMatchToggle = (
    matchWinner: MatchSide | null,
    side: MatchSide
  ) => ({
    isWinner: matchWinner === side,
    isEliminated: matchWinner !== null && matchWinner !== side,
  });

  return (
    <Card className="overflow-hidden">
      <CardHeader className="pb-4 border-b bg-muted/20">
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

      <CardContent className="pt-6">
        <div className="grid grid-cols-1 lg:grid-cols-11 gap-6 items-center">
          {/* Semifinals */}
          <div className="lg:col-span-5 space-y-5">
            <div className="space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Semifinal 1 (#1 vs #4)
              </div>
              <div className="space-y-1.5">
                <PlayerSlot
                  seedLabel="#1"
                  placeholder="Seed 1 (Empty)"
                  player={state.seeds[0]}
                  {...renderMatchToggle(state.sf1Winner, "top")}
                  readOnly={readOnly}
                  canMarkWinner={Boolean(state.seeds[0])}
                  onToggleWinner={() =>
                    onChange?.(setSemifinalWinner(state, "sf1", "top"))
                  }
                  onEdit={() => openEditDialog(0)}
                />
                <PlayerSlot
                  seedLabel="#4"
                  placeholder="Seed 4 (Empty)"
                  player={state.seeds[3]}
                  {...renderMatchToggle(state.sf1Winner, "bottom")}
                  readOnly={readOnly}
                  canMarkWinner={Boolean(state.seeds[3])}
                  onToggleWinner={() =>
                    onChange?.(setSemifinalWinner(state, "sf1", "bottom"))
                  }
                  onEdit={() => openEditDialog(3)}
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Semifinal 2 (#2 vs #3)
              </div>
              <div className="space-y-1.5">
                <PlayerSlot
                  seedLabel="#2"
                  placeholder="Seed 2 (Empty)"
                  player={state.seeds[1]}
                  {...renderMatchToggle(state.sf2Winner, "top")}
                  readOnly={readOnly}
                  canMarkWinner={Boolean(state.seeds[1])}
                  onToggleWinner={() =>
                    onChange?.(setSemifinalWinner(state, "sf2", "top"))
                  }
                  onEdit={() => openEditDialog(1)}
                />
                <PlayerSlot
                  seedLabel="#3"
                  placeholder="Seed 3 (Empty)"
                  player={state.seeds[2]}
                  {...renderMatchToggle(state.sf2Winner, "bottom")}
                  readOnly={readOnly}
                  canMarkWinner={Boolean(state.seeds[2])}
                  onToggleWinner={() =>
                    onChange?.(setSemifinalWinner(state, "sf2", "bottom"))
                  }
                  onEdit={() => openEditDialog(2)}
                />
              </div>
            </div>
          </div>

          {/* Final */}
          <div className="lg:col-span-4 space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Championship Final
            </div>
            <div className="space-y-1.5">
              <PlayerSlot
                placeholder="Winner of Semifinal 1"
                player={finalists.top}
                {...renderMatchToggle(state.finalWinner, "top")}
                readOnly={readOnly}
                canMarkWinner={Boolean(finalists.top)}
                onToggleWinner={() => onChange?.(setFinalWinner(state, "top"))}
              />
              <PlayerSlot
                placeholder="Winner of Semifinal 2"
                player={finalists.bottom}
                {...renderMatchToggle(state.finalWinner, "bottom")}
                readOnly={readOnly}
                canMarkWinner={Boolean(finalists.bottom)}
                onToggleWinner={() => onChange?.(setFinalWinner(state, "bottom"))}
              />
            </div>
          </div>

          {/* Champion */}
          <div className="lg:col-span-2">
            <div
              className={cn(
                "rounded-xl border p-4 text-center flex flex-col items-center justify-center gap-1.5 min-h-[108px] transition-colors",
                champion
                  ? "border-amber-500/50 bg-amber-500/10"
                  : "border-dashed bg-muted/20"
              )}
            >
              <Trophy
                className={cn(
                  "size-6",
                  champion ? "text-amber-500" : "text-muted-foreground/40"
                )}
              />
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Champion
              </span>
              {champion ? (
                <div className="space-y-0.5">
                  <div className="font-bold text-sm leading-tight">
                    {champion.name}
                  </div>
                  {champion.rank && (
                    <Badge variant="outline" className="h-4 text-[10px]">
                      {champion.rank}
                    </Badge>
                  )}
                </div>
              ) : (
                <span className="text-xs text-muted-foreground italic">TBD</span>
              )}
            </div>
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
