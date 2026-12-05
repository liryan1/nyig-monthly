"use client";

import { MarkdownEditor } from "@/components/MarkdownEditor";
import { MarkdownRenderer } from "@/components/MarkdownRenderer";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useIsMounted } from "@/lib/rtk/hooks";
import { useGenerateStandingsMutation, useGetEventsQuery, useWriteStandingsMutation } from "@/lib/rtk/tdSlice";
import { buildCombinedStandings, convertAgaRankToRankInt, getPlayerKey } from "@/lib/td/getStandings";
import { Circuit, CombinedStandingsContext } from "@/lib/td/models";
import { StandingsForm, standingsFormSchema } from "@/lib/td/schema";
import { getRankDisplay } from "@/lib/utils";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertTriangle,
  ArrowLeftRight,
  Calculator,
  Check,
  ChevronDown,
  ChevronUp,
  Info,
  LoaderCircle,
  Pen,
  Rocket,
  Save,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

const currentYear = new Date().getFullYear();
const iStandingsForm: StandingsForm = {
  eventId: "",
  combined: true,
  tournamentUrl: "",
  youthUrl: "",
  adultUrl: "",
};

export function TdForm() {
  const router = useRouter();
  const [standingsMd, setStandingsMd] = useState({ youth: "", adult: "" });
  const [isEditing, setIsEditing] = useState({ youth: false, adult: false });
  const [hasManualEdits, setHasManualEdits] = useState(false);
  const [combinedCtx, setCombinedCtx] = useState<CombinedStandingsContext | null>(null);
  const [circuits, setCircuits] = useState<Record<string, Circuit>>({});
  const [showCircuitEditor, setShowCircuitEditor] = useState(false);
  const [playerFilter, setPlayerFilter] = useState("");
  const [isConfirmingPublish, setIsConfirmingPublish] = useState(false);
  const { data: events, isLoading: eventsLoading } = useGetEventsQuery();
  const [generateStandings, { data: standingsData, isLoading: isGenerating, error: generateError }] =
    useGenerateStandingsMutation();
  const [writeStandings, { isLoading: isPublishing, isSuccess: isPublishSuccess, error: publishError }] =
    useWriteStandingsMutation();

  const {
    register,
    handleSubmit,
    getValues,
    trigger,
    control,
    formState: { errors, isValid },
  } = useForm<StandingsForm>({
    resolver: zodResolver(standingsFormSchema),
    defaultValues: iStandingsForm,
    mode: "onChange",
  });

  const isCombined = useWatch({ control, name: "combined" });
  const isMounted = useIsMounted();

  const unmatchedSet = useMemo(
    () => new Set(combinedCtx?.unmatchedIds ?? []),
    [combinedCtx]
  );

  const unmatchedPlayers = useMemo(
    () => combinedCtx?.players.filter((p) => unmatchedSet.has(getPlayerKey(p))) ?? [],
    [combinedCtx, unmatchedSet]
  );

  const filteredPlayers = useMemo(() => {
    if (!combinedCtx) return [];
    const query = playerFilter.trim().toLowerCase();
    return combinedCtx.players
      .filter((p) => {
        if (!query) return true;
        const name = `${p.givenName} ${p.familyName}`.toLowerCase();
        return name.includes(query) || p.memberId.toLowerCase().includes(query);
      })
      .sort((a, b) => {
        const aUnmatched = unmatchedSet.has(getPlayerKey(a)) ? 0 : 1;
        const bUnmatched = unmatchedSet.has(getPlayerKey(b)) ? 0 : 1;
        if (aUnmatched !== bUnmatched) return aUnmatched - bUnmatched;
        return `${a.givenName} ${a.familyName}`.localeCompare(`${b.givenName} ${b.familyName}`);
      });
  }, [combinedCtx, playerFilter, unmatchedSet]);

  if (!isMounted) {
    return;
  }

  const onStandingsChange = (t: "youth" | "adult") => (content: string) => {
    if (standingsMd[t] === content) return;
    setStandingsMd((prev) => ({ ...prev, [t]: content }));
    setHasManualEdits(true);
  };
  const toggleEdit = (t: "youth" | "adult") => () =>
    setIsEditing((prev) => ({ ...prev, [t]: !prev[t] }));

  const togglePlayerCircuit = (key: string) => {
    if (!combinedCtx) return;
    if (
      hasManualEdits &&
      !window.confirm(
        "Switching a player's circuit will recalculate both standings and overwrite manual markdown edits. Continue?"
      )
    ) {
      return;
    }

    const nextCircuits: Record<string, Circuit> = {
      ...circuits,
      [key]: circuits[key] === "youth" ? "adult" : "youth",
    };
    setCircuits(nextCircuits);
    setStandingsMd(buildCombinedStandings(combinedCtx.rules, combinedCtx.players, nextCircuits));
    setIsEditing({ youth: false, adult: false });
    setHasManualEdits(false);
  };

  const handleGenerate = async (data: StandingsForm) => {
    const standings = await generateStandings(data).unwrap();
    setStandingsMd({ youth: standings.youth, adult: standings.adult });
    setCombinedCtx(standings.combined ?? null);
    setCircuits(standings.combined?.circuits ?? {});
    setIsEditing({ youth: false, adult: false });
    setHasManualEdits(false);
    setShowCircuitEditor(false);
    setPlayerFilter("");
    toast.success("Successfully generated standings");
  };

  const handlePublish = async () => {
    if (standingsData) {
      await writeStandings({
        eventId: getValues("eventId"),
        ...standingsMd,
      }).unwrap();
      toast.success("Successfully published standings and scores");
      setIsConfirmingPublish(false);
      router.push("/");
    } else {
      toast.info("No standings data to publish");
    }
  };

  return (
    <div className="max-w-7xl mx-auto py-6 space-y-6">
      <form onSubmit={handleSubmit(handleGenerate)} className="space-y-6">
        <div className="flex flex-wrap items-start gap-4">
          <div>
            <Label htmlFor="year" className="mb-1.5">Year</Label>
            <Select disabled value={currentYear.toString()}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem key={currentYear} value={currentYear.toString()}>
                  {currentYear}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="event" className="mb-1.5">Event</Label>
            <Controller
              control={control}
              name="eventId"
              render={({ field }) => (
                <Select onValueChange={field.onChange} value={field.value}>
                  <SelectTrigger className="min-w-24">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {events?.map((event) => (
                      <SelectItem key={event.id} value={event.id}>
                        {event.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </div>

          <div className="flex flex-col">
            <Label htmlFor="combined" className="mb-1.5">Combined</Label>
            <div className="flex items-center h-9">
              <Controller
                control={control}
                name="combined"
                render={({ field }) => (
                  <Switch
                    id="combined"
                    checked={field.value}
                    onCheckedChange={(checked) => {
                      field.onChange(checked);
                      trigger();
                    }}
                  />
                )}
              />
            </div>
          </div>

          {isCombined ? (
            <div className="w-72">
              <Label htmlFor="tournament-url" className="mb-1.5">Tournament ID or URL</Label>
              <Input
                id="tournament-url"
                {...register("tournamentUrl")}
                placeholder="fvrxvdrdrv"
              />
              {errors.tournamentUrl && (
                <p className="text-destructive text-sm mt-1">{errors.tournamentUrl.message}</p>
              )}
            </div>
          ) : (
            <>
              <div className="w-72">
                <Label htmlFor="youth-url" className="mb-1.5">Youth Tournament ID or URL</Label>
                <Input id="youth-url" {...register("youthUrl")} placeholder="fvrxvdrdrv" />
                {errors.youthUrl && (
                  <p className="text-destructive text-sm mt-1">{errors.youthUrl.message}</p>
                )}
              </div>
              <div className="w-72">
                <Label htmlFor="adult-url" className="mb-1.5">Adult Tournament ID or URL</Label>
                <Input id="adult-url" {...register("adultUrl")} placeholder="jpkusnrdoa" />
                {errors.adultUrl && (
                  <p className="text-destructive text-sm mt-1">{errors.adultUrl.message}</p>
                )}
              </div>
            </>
          )}
        </div>
        <div className="flex justify-between">
          <Button type="submit" disabled={isGenerating || !isValid || eventsLoading}>
            {isGenerating ? "Calculating..." : standingsData ? "Re-calculate standings" : "Calculate standings"}
            {isGenerating ? <LoaderCircle className="animate-spin" /> : <Calculator />}
          </Button>
          <Dialog open={isConfirmingPublish} onOpenChange={setIsConfirmingPublish}>
            <DialogTrigger asChild>
              <Button type="button" disabled={!standingsData || isPublishing || isPublishSuccess || eventsLoading}>
                {isPublishing ? "Publishing..." : "Publish results"}
                {isPublishing ? <LoaderCircle className="animate-spin" /> : <Rocket />}
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader className="space-y-2">
                <DialogTitle>Confirm Publish</DialogTitle>
                <DialogDescription className="text-sm">
                  Clicking submit will update the live standings and scores for the selected event. Verify each standings group have the correct placements and scores.
                </DialogDescription>
                <DialogDescription className="flex items-center gap-1 text-sm text-destructive">
                  <Info className="size-4" />
                  This action cannot be undone.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button variant="outline" onClick={() => setIsConfirmingPublish(false)}>
                  Cancel
                  <X />
                </Button>
                <Button onClick={handlePublish} disabled={isPublishing}>
                  {isPublishing ? "Publishing..." : "Publish"}
                  {isPublishing ? <LoaderCircle className="animate-spin" /> : <Check />}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </form>
      {generateError && (
        <div className="text-destructive">Error generating standings: {JSON.stringify(generateError)}</div>
      )}
      {publishError && (
        <div className="text-destructive">Error publishing standings: {JSON.stringify(publishError)}</div>
      )}

      {standingsData && combinedCtx && (
        <div className="space-y-3">
          {unmatchedPlayers.length > 0 && (
            <Alert>
              <AlertTriangle />
              <AlertTitle>
                {unmatchedPlayers.length} new {unmatchedPlayers.length === 1 ? "player" : "players"} not found in DB (defaulted to Adult)
              </AlertTitle>
              <AlertDescription className="w-full pt-1">
                <p>Click a player to switch between Adult and Youth and recalculate standings:</p>
                <div className="flex flex-wrap gap-2 mt-2">
                  {unmatchedPlayers.map((p) => {
                    const key = getPlayerKey(p);
                    const circuit = circuits[key] ?? "adult";
                    return (
                      <Button
                        key={key}
                        type="button"
                        variant={circuit === "youth" ? "default" : "outline"}
                        size="sm"
                        onClick={() => togglePlayerCircuit(key)}
                        className="h-7 text-xs"
                      >
                        {p.givenName} {p.familyName} {getRankDisplay(convertAgaRankToRankInt(p.rankId))}
                        <Badge variant="secondary" className="ml-1 capitalize">
                          {circuit}
                        </Badge>
                      </Button>
                    );
                  })}
                </div>
              </AlertDescription>
            </Alert>
          )}

          <div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowCircuitEditor((prev) => !prev)}
            >
              <ArrowLeftRight className="h-4 w-4" />
              Adjust player circuits ({combinedCtx.players.length})
              {showCircuitEditor ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </Button>

            {showCircuitEditor && (
              <div className="mt-2 p-3 border rounded-md space-y-3">
                <Input
                  value={playerFilter}
                  onChange={(e) => setPlayerFilter(e.target.value)}
                  placeholder="Filter by name or AGA ID..."
                  className="max-w-xs h-8 text-sm"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-60 overflow-y-auto">
                  {filteredPlayers.map((p) => {
                    const key = getPlayerKey(p);
                    const circuit = circuits[key] ?? "adult";
                    const isNew = unmatchedSet.has(key);
                    return (
                      <div
                        key={key}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 border rounded text-sm"
                      >
                        <div className="truncate">
                          <span className="font-medium">
                            {p.givenName} {p.familyName}
                          </span>{" "}
                          <span className="text-muted-foreground text-xs">
                            {getRankDisplay(convertAgaRankToRankInt(p.rankId))} · {p.memberId}
                          </span>
                          {isNew && (
                            <Badge variant="outline" className="ml-1.5 text-[10px]">
                              New
                            </Badge>
                          )}
                        </div>
                        <Button
                          type="button"
                          variant={circuit === "youth" ? "default" : "secondary"}
                          size="sm"
                          onClick={() => togglePlayerCircuit(key)}
                          className="h-6 px-2 text-xs capitalize shrink-0"
                        >
                          {circuit}
                        </Button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {standingsData && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-6">
          <div>
            <div className="flex justify-between items-center pb-2">
              <h2 className="text-2xl font-semibold">Youth Standings</h2>
              <Button variant="outline" size="sm" onClick={toggleEdit("youth")}>
                {isEditing.youth ? "Save" : "Edit"}
                {isEditing.youth ? <Save className="ml-2 h-4 w-4" /> : <Pen className="ml-2 h-4 w-4" />}
              </Button>
            </div>
            <div className="h-[50vh] overflow-y-auto">
              {isEditing.youth ? (
                <MarkdownEditor value={standingsMd.youth} onChange={onStandingsChange("youth")} />
              ) : (
                <div className="p-4 border rounded-md prose dark:prose-invert max-w-none">
                  <MarkdownRenderer contents={standingsMd.youth} />
                </div>
              )}
            </div>
          </div>
          <div>
            <div className="flex justify-between items-center pb-2">
              <h2 className="text-2xl font-semibold">Adult Standings</h2>
              <Button variant="outline" size="sm" onClick={toggleEdit("adult")}>
                {isEditing.adult ? "Save" : "Edit"}
                {isEditing.adult ? <Save className="ml-2 h-4 w-4" /> : <Pen className="ml-2 h-4 w-4" />}
              </Button>
            </div>
            <div className="h-[50vh] overflow-y-auto">
              {isEditing.adult ? (
                <MarkdownEditor value={standingsMd.adult} onChange={onStandingsChange("adult")} />
              ) : (
                <div className="p-4 border rounded-md prose dark:prose-invert max-w-none">
                  <MarkdownRenderer contents={standingsMd.adult} />
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
