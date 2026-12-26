import type { RecordingEntry, ScheduleConflict } from "@slipstream/api";
import { epochMs, type RepeatAiring, type ResolveOption, resolveOptions } from "@slipstream/domain";
import { m, shortTitle } from "@slipstream/i18n";
import { Icon } from "~/ui/icon.tsx";
import { WarningIcon } from "~/ui/icons.ts";
import { Button } from "~/ui/primitives/button.tsx";

/**
 * The conflict box (SPEC §8.3): when the overlap is, what it overlaps with, and every way out:
 * the ways the Scheduled list offers too (`resolveOptions`: skip one that is still to come, end
 * one early; a running recording is never skipped, that would delete it), record the repeat
 * instead (the later airing the server picked, when it found one), or see everything scheduled.
 */
export function ConflictBox({
  conflict,
  self,
  entries,
  repeat,
  dayAt,
  busy,
  onResolve,
  onRepeat,
  onAll,
}: {
  conflict: ScheduleConflict;
  self: string;
  entries: readonly RecordingEntry[];
  /** The server's "Record the repeat instead" airing (`RecordOptions.repeatAiring`). */
  repeat: RepeatAiring | undefined;
  /** A moment's household day inside a sentence: "today", "Wed 25". */
  dayAt: (at: number) => string;
  /** A way out is on its way to the server: none can be pressed twice. */
  busy: boolean;
  onResolve: (option: ResolveOption<RecordingEntry>) => void;
  onRepeat: (repeat: RepeatAiring) => void;
  onAll: () => void;
}) {
  const involved = conflict.recordingIds.flatMap((id) => {
    const found = entries.find((candidate) => candidate.id === id);
    return found ? [found] : [];
  });
  const others = involved.filter((candidate) => candidate.id !== self);
  const repeatAt = repeat === undefined ? undefined : epochMs(repeat.start);
  return (
    <div className="grid gap-2.5 rounded-lg bg-warn-soft px-4 py-3.5 text-[13.5px] shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--warn)_30%,transparent)]">
      <div className="flex items-center gap-2 font-[650] text-warn-fg">
        <Icon icon={WarningIcon} size={16} />
        {m.guide_conflict_title({
          start: new Date(epochMs(conflict.range.start)),
          end: new Date(epochMs(conflict.range.end)),
        })}
      </div>
      <div>{m.guide_conflict_text({ titles: others.map((candidate) => candidate.title) })}</div>
      <div className="flex flex-wrap gap-2">
        {resolveOptions(conflict, entries).map((option) => (
          <Button
            key={option.entry.id}
            size="sm"
            variant="secondary"
            // A long title wraps in its button: on one line it would widen a phone's sheet.
            className="h-auto min-h-(--ctl-sm) max-w-full text-left whitespace-normal"
            disabled={busy}
            onClick={() => onResolve(option)}
          >
            <span className="py-1.5">
              {option.kind === "skip"
                ? m.library_resolve_skip({ title: shortTitle(option.entry.title) })
                : m.conflict_end_other({
                    title: shortTitle(option.entry.title),
                    at: new Date(option.endAt),
                  })}
            </span>
          </Button>
        ))}
        {repeat === undefined || repeatAt === undefined ? null : (
          <Button size="sm" variant="secondary" busy={busy} onClick={() => onRepeat(repeat)}>
            {m.guide_record_repeat_instead({ day: dayAt(repeatAt), time: new Date(repeatAt) })}
          </Button>
        )}
        <Button size="sm" variant="ghost" onClick={onAll}>
          {m.guide_all_scheduled()}
        </Button>
      </div>
    </div>
  );
}
