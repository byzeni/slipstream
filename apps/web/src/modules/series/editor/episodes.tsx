import { episodeChoices, type RuleId, type SeriesDraft } from "@slipstream/domain";
import { m, seriesEpisodesText } from "@slipstream/i18n";
import { useForgetHistory } from "~/api/mutations.ts";
import { toast } from "~/ui/toast-manager.ts";
import { FormSection } from "~/ui/form-section.tsx";
import { RadioRow, type UpdateDraft } from "./form.tsx";
import { HistoryLine } from "./history.tsx";

/**
 * Section 5, "Episodes": the ones you don't have yet, new airings only, or every airing; and the
 * deleted episodes it keeps out, which can be forgotten. "New airings only" cannot be picked where
 * the guide marks none: it would record nothing.
 */
export function EpisodesSection({
  draft,
  update,
  ruleId,
  history,
  marksNew,
}: {
  draft: SeriesDraft;
  update: UpdateDraft;
  /** The saved series recording; a new one has no history yet. */
  ruleId: RuleId | undefined;
  /** How many deleted episodes it keeps out for the viewer. */
  history: number;
  /** Whether the guide marks new airings here; undefined until the preview knows. */
  marksNew: boolean | undefined;
}) {
  const forget = useForgetHistory();
  return (
    <FormSection title={m.series_section_episodes()}>
      <div role="radiogroup" aria-label={m.series_section_episodes()} className="grid gap-1">
        {episodeChoices.map((episodes) => {
          const { label, help } = seriesEpisodesText(episodes);
          const unmarked = episodes === "new" && marksNew === false;
          return (
            <RadioRow
              key={episodes}
              name="rule-episodes"
              checked={draft.episodes === episodes}
              disabled={unmarked && draft.episodes !== "new"}
              onSelect={() => update({ episodes })}
              label={label}
              help={unmarked ? m.series_episodes_new_unmarked() : help}
            />
          );
        })}
      </div>
      {history > 0 && ruleId !== undefined ? (
        <HistoryLine
          count={history}
          busy={forget.isPending}
          onForget={(onDone) =>
            forget.mutate(ruleId, {
              onSuccess: () => {
                toast({ title: m.series_history_forgotten() });
                onDone();
              },
              onError: () => toast({ title: m.library_action_failed(), type: "error" }),
            })
          }
        />
      ) : null}
    </FormSection>
  );
}
