import type { RecordingEntry } from "@slipstream/api";
import { type Padding, paddingEquals } from "@slipstream/domain";
import { formatters, m, recordingFacts } from "@slipstream/i18n";
import { householdZone } from "../data/zone.ts";
import { useState } from "react";
import { Text, View } from "react-native";
import { problemLine } from "../data/recording-text.ts";
import { ExtraTimeRows } from "../record/ExtraTimeRows.tsx";
import { useTheme } from "../theme/theme.ts";
import { OptionRow } from "../ui/OptionRow.tsx";
import { Chip } from "../ui/Chip.tsx";
import { Icon } from "../ui/Icon.tsx";
import { Sheet } from "../ui/Sheet.tsx";
import { useNow } from "../ui/use-now.ts";
import { useMarkWatched } from "./use-mark-watched.ts";
import { playRows, useRecordingActions } from "./use-recording-actions.ts";

/**
 * What a scheduled recording can still be: not recorded, or recorded with other extra time (kept
 * until Save sends it), as in the record sheet. It reads the recording alone, so one by time, or
 * of a programme the guide has since dropped, has the same rows.
 */
const ScheduledRows = ({
  padding,
  onSkip,
  onSave,
}: {
  readonly padding: Padding;
  readonly onSkip: () => void;
  readonly onSave: (padding: Padding) => void;
}) => {
  // Undefined until the person changes it: then the recording's own value stays in charge.
  const [chosen, setChosen] = useState<Padding | undefined>(undefined);
  return (
    <>
      <OptionRow icon="rec" title={m.guide_skip_this()} preferredFocus onPress={onSkip} />
      <ExtraTimeRows padding={chosen ?? padding} onChange={setChosen} />
      {chosen === undefined || paddingEquals(chosen, padding) ? null : (
        <OptionRow
          icon="clock"
          title={m.action_save()}
          hint={m.padding_value(chosen)}
          onPress={() => onSave(chosen)}
        />
      )}
    </>
  );
};

/**
 * A recording's own sheet (the web's recording page, TV side sheet or phone bottom sheet): the
 * title, one quiet meta line (channel · when · length · size), the problem in one line when it
 * has one, then the ways to watch, Protect, Mark as watched or unwatched, and Delete with a confirm
 * step. While it is scheduled there is nothing to watch, keep or delete yet: "Don't record" and the
 * extra time instead.
 */
export const RecordingSheet = ({
  entry,
  entries,
  channelName,
  onClose,
  onSkipped = onClose,
}: {
  readonly entry: RecordingEntry;
  /** The library, for the repeat that replaces a damaged recording. */
  readonly entries: readonly RecordingEntry[];
  readonly channelName: string;
  readonly onClose: () => void;
  /** After "Don't record", in place of `onClose`: the recording's own page goes back. */
  readonly onSkipped?: () => void;
}) => {
  const { colors, em, fonts } = useTheme();
  const now = useNow(30_000);
  const [confirming, setConfirming] = useState(false);
  const problem = problemLine(entry, entries, now);
  const rows = playRows(entry, now);
  // Nothing was captured: there is nothing to keep (one protected before can still be let go).
  const protectable = entry.protected || problem?.failed !== true;
  const { play, protect, remove, skip, saveExtraTime } = useRecordingActions(entry, onClose);
  const marks = useMarkWatched([entry], false);

  const running = entry.state === "recording";
  const size = formatters().size(entry.sizeBytes);

  return (
    <Sheet label={entry.title} onClose={onClose}>
      <View style={{ gap: 0.45 * em }}>
        {running ? (
          <View style={{ flexDirection: "row" }}>
            <Chip label={m.status_recording()} tone="rec" size={0.85} />
          </View>
        ) : null}
        <Text
          numberOfLines={3}
          style={{ fontFamily: fonts.fUiSemiBold, fontSize: 1.6 * em, color: colors.fg }}
        >
          {entry.title}
        </Text>
        <Text style={{ fontFamily: fonts.fUi, fontSize: 0.95 * em, color: colors.fg2 }}>
          {recordingFacts(entry, now, householdZone(), channelName)}
        </Text>
        {problem === undefined ? null : (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 0.5 * em }}>
            <Icon
              name="warn"
              size={1.1 * em}
              color={problem.failed ? colors.liveText : colors.warnText}
            />
            <Text
              style={{
                flex: 1,
                fontFamily: fonts.fUi,
                fontSize: 0.95 * em,
                color: problem.failed ? colors.liveText : colors.warnText,
              }}
            >
              {problem.text}
            </Text>
          </View>
        )}
      </View>
      {entry.state === "scheduled" ? (
        <View style={{ gap: 0.3 * em, marginTop: 0.6 * em }}>
          <ScheduledRows
            padding={entry.padding}
            onSkip={() => skip(onSkipped)}
            onSave={saveExtraTime}
          />
        </View>
      ) : confirming ? (
        <View style={{ gap: 0.3 * em, marginTop: 0.6 * em }}>
          <Text style={{ fontFamily: fonts.fUi, fontSize: em, color: colors.fg2 }}>
            {m.library_delete_question({ size })}
          </Text>
          <OptionRow icon="delete" title={m.action_delete()} preferredFocus onPress={remove} />
          <OptionRow title={m.action_cancel()} onPress={() => setConfirming(false)} />
        </View>
      ) : (
        <View style={{ gap: 0.3 * em, marginTop: 0.6 * em }}>
          {rows.map((row, index) => (
            <OptionRow
              key={row.key}
              icon={row.icon}
              title={row.title}
              preferredFocus={index === 0}
              onPress={() => play(row.target)}
            />
          ))}
          {protectable ? (
            <OptionRow
              icon={entry.protected ? "check" : "lock"}
              title={entry.protected ? m.library_unprotect() : m.library_protect()}
              preferredFocus={rows.length === 0}
              onPress={protect}
            />
          ) : null}
          {marks.rows.map((row) => (
            <OptionRow
              key={row.mark}
              icon={row.icon}
              title={row.title}
              onPress={() => marks.mark(row)}
            />
          ))}
          <OptionRow
            icon="delete"
            title={m.library_delete_ask()}
            preferredFocus={rows.length === 0 && !protectable}
            onPress={() => setConfirming(true)}
          />
        </View>
      )}
    </Sheet>
  );
};
