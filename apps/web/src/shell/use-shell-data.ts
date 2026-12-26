import { useQuery } from "@tanstack/react-query";
import type { RecordingEntry } from "@slipstream/api";
import { useQueries } from "~/api/hooks.ts";
import { useViewer } from "~/api/viewer.ts";
import { useIssues } from "~/modules/home/use-issues.ts";
import { useRememberedCount } from "~/ui/skeleton-state.ts";

/**
 * The shell's own reads: the problem count on the Recordings tab, from the one issue list the
 * Problems tab and Needs attention use (SPEC §7.9), and the running recordings for the pill.
 * While the list loads the count is the one this browser saw last, so the tab keeps its width.
 */
export function useShellData(): {
  readonly problems: number;
  readonly lineupProblems: number;
  readonly running: readonly RecordingEntry[];
} {
  const queries = useQueries();
  const { data } = useQuery(queries.recordings());
  const list = data ?? [];
  const issues = useIssues();
  const problems = useRememberedCount("nav.problems", issues.loading ? undefined : issues.count, 0);
  return {
    problems,
    lineupProblems: useLineupProblems(),
    running: list.filter((entry) => entry.state === "recording"),
  };
}

/**
 * The lineup's problems, on Settings and its Sources & channels: channels left without a stream
 * (admins only; everything else Needs review lists waits quietly). Remembered like the
 * recordings' count, so the badge keeps its place while the review loads.
 */
export function useLineupProblems(): number {
  const queries = useQueries();
  const { isAdmin } = useViewer();
  const review = useQuery({ ...queries.lineupReview(), enabled: isAdmin });
  return useRememberedCount(
    "nav.lineup-problems",
    !isAdmin ? 0 : review.data?.withoutStreams.length,
    0,
  );
}
