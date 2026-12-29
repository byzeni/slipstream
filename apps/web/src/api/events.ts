import type { QueryClient, QueryKey } from "@tanstack/react-query";
import type { RecordingEntry, ServerEvent } from "@slipstream/api";
import type { RecordingId, SourceView } from "@slipstream/domain";
import { type Change, invalidateFor } from "./invalidation.ts";
import { keys } from "./queries.ts";

/**
 * Patches a cached read, and stops a reload of it that is under way: the server may have answered
 * that one before the change, and its late answer would undo the patch. The reload that follows
 * every patch brings the rest. A first load has nothing to undo and goes on.
 */
const patchCached = <A>(client: QueryClient, queryKey: QueryKey, patch: (cached: A) => A): void => {
  if (client.getQueryData<A>(queryKey) === undefined) return;
  void client.cancelQueries({ queryKey, exact: true });
  client.setQueryData<A>(queryKey, (cached) => (cached === undefined ? cached : patch(cached)));
};

/** Drops a recording from the cached list. */
const dropRecording = (client: QueryClient, id: RecordingId): void =>
  patchCached<readonly RecordingEntry[]>(client, keys.recordingList, (list) =>
    list.filter((entry) => entry.id !== id),
  );

/**
 * Applies one live event to the cache. What the event fully describes (a recording's state, a
 * source's health) is patched in place so badges change at once; everything the change reaches
 * is then refetched in the background, from the same table the writes use ({@link invalidateFor}),
 * by `refetch`: `useServerEvents` gathers a burst of events there and refetches once.
 * `Connected` carries no data: `useServerEvents` refetches after a gap when it arrives.
 */
export const applyServerEvent = (
  client: QueryClient,
  event: ServerEvent,
  refetch: (change: Change) => void = (change) => void invalidateFor(client, change),
): void => {
  switch (event._tag) {
    case "Connected":
      return;
    case "RecordingChanged": {
      const { recordingId, state } = event;
      const outdated = (entry: RecordingEntry | undefined) =>
        entry?.id === recordingId && entry.state !== state;
      // Only what shows another state: a new series recording announces dozens of recordings that
      // are not listed yet, and must not stop the reload that brings them.
      if (client.getQueryData<readonly RecordingEntry[]>(keys.recordingList)?.some(outdated)) {
        patchCached<readonly RecordingEntry[]>(client, keys.recordingList, (list) =>
          list.map((entry) => (outdated(entry) ? { ...entry, state } : entry)),
        );
      }
      if (outdated(client.getQueryData<RecordingEntry>(keys.recording(recordingId)))) {
        patchCached<RecordingEntry>(client, keys.recording(recordingId), (entry) => ({
          ...entry,
          state,
        }));
      }
      refetch("recording");
      return;
    }
    case "RecordingReplaced":
      // The damaged original is hidden now: drop it from the list at once.
      dropRecording(client, event.replacedId);
      refetch("recordingReplaced");
      return;
    case "RecordingRemoved":
      // The row is gone: drop it from the list and forget its detail at once, so a co-owner's
      // open library or detail view loses it without waiting for a refetch.
      dropRecording(client, event.recordingId);
      client.removeQueries({ queryKey: keys.recording(event.recordingId), exact: true });
      refetch("recordingRemoved");
      return;
    case "CaptureChanged":
      refetch("captures");
      return;
    case "SourceHealthChanged":
      client.setQueryData<readonly SourceView[]>(keys.sources, (list) =>
        list?.map((source) =>
          source.id === event.sourceId ? { ...source, health: event.health } : source,
        ),
      );
      refetch("sourceHealth");
      return;
    case "GuideRefreshed":
      refetch("guide");
      return;
  }
};
