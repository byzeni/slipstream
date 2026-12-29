import type { QueryClient } from "@tanstack/react-query";
import type { RecordingEntry, ServerEvent } from "@slipstream/api";
import type { SourceView } from "@slipstream/domain";
import { type Change, invalidateFor } from "./invalidation.ts";
import { keys } from "./queries.ts";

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
      const patch = (entry: RecordingEntry): RecordingEntry =>
        entry.id === event.recordingId ? { ...entry, state: event.state } : entry;
      client.setQueryData<readonly RecordingEntry[]>(keys.recordingList, (list) =>
        list?.map(patch),
      );
      client.setQueryData<RecordingEntry>(keys.recording(event.recordingId), (entry) =>
        entry ? patch(entry) : entry,
      );
      refetch("recording");
      return;
    }
    case "RecordingReplaced":
      // The damaged original is hidden now: drop it from the list at once.
      client.setQueryData<readonly RecordingEntry[]>(keys.recordingList, (list) =>
        list?.filter((entry) => entry.id !== event.replacedId),
      );
      refetch("recordingReplaced");
      return;
    case "RecordingRemoved":
      // The row is gone: drop it from the list and forget its detail at once, so a co-owner's
      // open library or detail view loses it without waiting for a refetch.
      client.setQueryData<readonly RecordingEntry[]>(keys.recordingList, (list) =>
        list?.filter((entry) => entry.id !== event.recordingId),
      );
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
