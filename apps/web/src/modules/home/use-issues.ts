import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { useQueries } from "~/api/hooks.ts";
import { shapes, useKept } from "~/api/shape-cache.ts";
import { useViewer } from "~/api/viewer.ts";
import { upcomingWindow } from "~/modules/library/conflicts.ts";
import { useNow } from "~/ui/use-now.ts";
import { attentionIssues, type Issue } from "./attention.ts";

const nothingDismissed: ReadonlySet<string> = new Set();

/**
 * The one issue list behind the Recordings badge, the Problems tab and its page (SPEC §7.9):
 * everything Needs attention can show this profile, also what this device dismissed on Home
 * (dismissing fixes nothing). While it loads it is drawn from the answers this browser kept;
 * `known` says whether there were any.
 */
export function useIssues(): {
  readonly issues: readonly Issue[];
  /** How many of them are something to fix: good news doesn't count. */
  readonly count: number;
  readonly loading: boolean;
  readonly known: boolean;
} {
  const queries = useQueries();
  const viewer = useViewer();
  const now = useNow(60_000);
  const { from, to } = upcomingWindow(now);
  const keptRecordings = useKept(shapes.recordings);
  const keptConflicts = useKept(shapes.conflicts);
  const keptSources = useKept(shapes.sources);
  const recordings = useQuery({
    ...queries.recordings(),
    placeholderData: (previous) => previous ?? keptRecordings,
  });
  // Conflicts and sources are the admin's to fix; nobody else's list has them.
  const conflicts = useQuery({
    ...queries.conflicts(from, to),
    enabled: viewer.isAdmin,
    placeholderData: (previous) => previous ?? keptConflicts,
  });
  const sources = useQuery({
    ...queries.sources(),
    enabled: viewer.isAdmin,
    placeholderData: (previous) => previous ?? keptSources,
  });
  const issues = useMemo(
    () =>
      viewer.id === undefined
        ? []
        : attentionIssues({
            me: viewer.id,
            admin: viewer.isAdmin,
            now,
            recordings: recordings.data ?? [],
            conflicts: conflicts.data ?? [],
            sources: sources.data ?? [],
            dismissed: nothingDismissed,
          }),
    [viewer.id, viewer.isAdmin, now, recordings.data, conflicts.data, sources.data],
  );
  const reads = viewer.isAdmin ? [recordings, conflicts, sources] : [recordings];
  return {
    issues,
    count: issues.filter((issue) => issue.tone !== "ok").length,
    loading: !viewer.settled || reads.some((read) => read.isPending || read.isPlaceholderData),
    known: viewer.id !== undefined && reads.every((read) => read.data !== undefined),
  };
}
