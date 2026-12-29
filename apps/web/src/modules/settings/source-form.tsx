import {
  type GuideFrom,
  keptAddresses,
  type SourceDraft,
  sourceDraftOf,
  type SourceFormType,
  sourceEdit,
  sourceInput,
  usesSourceNumbers,
  type SourceView,
} from "@slipstream/domain";
import { type RefObject, useState } from "react";
import { useCreateSource, useTestSource, useUpdateSource } from "~/api/mutations.ts";
import { m } from "@slipstream/i18n";
import { Field, Segmented } from "~/ui/controls.tsx";
import { Icon } from "~/ui/icon.tsx";
import { CheckIcon } from "~/ui/icons.ts";
import { Button } from "~/ui/primitives/button.tsx";
import { Input } from "~/ui/primitives/input.tsx";
import { Switch } from "~/ui/primitives/switch.tsx";
import { ResultNote } from "~/ui/result-note.tsx";
import { sourceErrors, sourceFailureText } from "./source-text.ts";

/**
 * Add or edit a source (SPEC §8.7): an M3U playlist with its guide, or an HDHomeRun. "Test source" fetches both before anything is
 * saved, so a typo shows up here and not as a failed recording on Sunday. Addresses with
 * credentials are write-only: editing leaves them as stored unless something new is typed.
 */
export function SourceForm({
  source,
  formId,
  firstField,
  onDone,
}: {
  source: SourceView | undefined;
  formId: string;
  firstField?: RefObject<HTMLInputElement | null>;
  /** After a save; a new source comes with what was created. */
  onDone: (saved: { readonly name: string; readonly created?: SourceView }) => void;
}) {
  const [draft, setDraft] = useState<SourceDraft>(() => sourceDraftOf(source));
  const [touched, setTouched] = useState(false);
  const test = useTestSource();
  const create = useCreateSource();
  const update = useUpdateSource();
  const device = draft.type === "HdHomeRun";
  const kept = keptAddresses(source, draft);
  const errors = sourceErrors(draft, kept);
  const valid = Object.keys(errors).length === 0;
  const shown = (error: string | undefined) => (touched ? error : undefined);
  const set = (patch: Partial<SourceDraft>) => {
    setDraft((before) => ({ ...before, ...patch }));
    test.reset();
  };
  const saveError = create.error ?? update.error;

  return (
    <form
      id={formId}
      noValidate
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        setTouched(true);
        if (!valid) return;
        const name = draft.name.trim();
        if (source === undefined) {
          create.mutate(sourceInput(draft), { onSuccess: (created) => onDone({ name, created }) });
        } else {
          update.mutate(
            { id: source.id, update: sourceEdit(source, draft) },
            { onSuccess: () => onDone({ name }) },
          );
        }
      }}
    >
      <Field
        reserve
        label={m.field_name()}
        htmlFor={`${formId}-name`}
        {...errorProp(shown(errors.name))}
      >
        <Input
          id={`${formId}-name`}
          ref={firstField}
          value={draft.name}
          autoComplete="off"
          aria-invalid={shown(errors.name) === undefined ? undefined : true}
          onChange={(event) => set({ name: event.target.value })}
        />
      </Field>
      <Field label={m.source_type()}>
        <Segmented<SourceFormType>
          label={m.source_type()}
          value={draft.type ?? "M3u"}
          onChange={(type) => set({ type })}
          segments={[
            { value: "M3u", label: m.source_kind_m3u() },
            { value: "HdHomeRun", label: m.source_kind_hdhomerun() },
          ]}
        />
      </Field>
      <Field
        label={device ? m.source_device_url() : m.source_playlist_url()}
        reserve
        htmlFor={`${formId}-playlist`}
        {...hintProp(kept.playlist, device ? m.source_device_hint() : undefined)}
        {...errorProp(shown(errors.playlist))}
      >
        <Input
          id={`${formId}-playlist`}
          type="url"
          inputMode="url"
          autoCapitalize="none"
          spellCheck={false}
          value={draft.playlist}
          placeholder={device ? "" : m.source_playlist_placeholder()}
          aria-invalid={shown(errors.playlist) === undefined ? undefined : true}
          onChange={(event) => set({ playlist: event.target.value })}
        />
      </Field>
      {device ? (
        <Field label={m.source_guide_from()}>
          <Segmented<GuideFrom>
            label={m.source_guide_from()}
            className="max-w-full overflow-x-auto"
            value={draft.guideFrom ?? "device"}
            onChange={(guideFrom) => set({ guideFrom })}
            segments={[
              { value: "device", label: m.source_guide_device() },
              { value: "url", label: m.source_guide_from_url() },
              { value: "file", label: m.source_guide_from_file() },
            ]}
          />
        </Field>
      ) : null}
      {device && draft.guideFrom === "file" ? (
        <Field
          label={m.source_guide_file()}
          reserve
          htmlFor={`${formId}-guide-file`}
          hint={m.source_guide_file_hint()}
          {...errorProp(shown(errors.guideFile))}
        >
          <Input
            id={`${formId}-guide-file`}
            autoCapitalize="none"
            spellCheck={false}
            value={draft.guideFile ?? ""}
            aria-invalid={shown(errors.guideFile) === undefined ? undefined : true}
            onChange={(event) => set({ guideFile: event.target.value })}
          />
        </Field>
      ) : null}
      {device && draft.guideFrom !== "url" ? null : (
        <Field
          label={m.source_guide_url()}
          reserve
          htmlFor={`${formId}-guide`}
          {...hintProp(kept.guide, device ? m.source_guide_fill_hint() : undefined)}
          {...errorProp(shown(errors.guide))}
        >
          <Input
            id={`${formId}-guide`}
            type="url"
            inputMode="url"
            autoCapitalize="none"
            spellCheck={false}
            value={draft.guide}
            placeholder={m.source_guide_placeholder()}
            aria-invalid={shown(errors.guide) === undefined ? undefined : true}
            onChange={(event) => set({ guide: event.target.value })}
          />
        </Field>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <StreamLimitField
          id={`${formId}-limit`}
          value={draft.limit}
          onChange={(limit) => set({ limit })}
        />
        <Field label={m.source_kept()} htmlFor={`${formId}-kept`}>
          <Input
            id={`${formId}-kept`}
            type="number"
            inputMode="numeric"
            min={0}
            value={draft.kept}
            onChange={(event) => set({ kept: event.target.value })}
          />
        </Field>
      </div>
      <SwitchField
        id={`${formId}-own-numbers`}
        title={m.source_own_numbers()}
        hint={m.source_own_numbers_hint()}
        checked={usesSourceNumbers(draft)}
        onChange={(useSourceNumbers) => set({ useSourceNumbers })}
      />
      <SwitchField
        id={`${formId}-auto-add`}
        title={m.source_auto_add()}
        hint={m.source_auto_add_hint()}
        checked={draft.autoAddNew ?? false}
        onChange={(autoAddNew) => set({ autoAddNew })}
      />
      {source === undefined ? (
        <div className="grid gap-3">
          <SourceTestNote test={test} />
          <Button
            size="sm"
            icon={<Icon icon={CheckIcon} size={16} />}
            className="justify-self-start"
            busy={test.isPending}
            onClick={() => {
              setTouched(true);
              if (valid) test.mutate(sourceInput(draft));
            }}
          >
            {m.source_test()}
          </Button>
        </div>
      ) : null}
      {saveError === null ? null : (
        <ResultNote tone="error">{sourceFailureText(saveError)}</ResultNote>
      )}
    </form>
  );
}

/** The hint of an address field: the stored one it keeps when left empty, else `hint`. */
const hintProp = (kept: string | undefined, hint: string | undefined) => {
  const text = kept === undefined ? hint : m.source_url_keep_hint({ url: kept });
  return text === undefined ? {} : { hint: text };
};

const errorProp = (error: string | undefined) => (error === undefined ? {} : { error });

/** How many streams the source allows at once; empty is no limit. */
export function StreamLimitField({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <Field label={m.source_max_streams()} htmlFor={id}>
      <Input
        id={id}
        type="number"
        inputMode="numeric"
        min={1}
        value={value}
        placeholder={m.source_unlimited()}
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  );
}

/** One of a source's switches, with what it does under its name. */
function SwitchField({
  id,
  title,
  hint,
  checked,
  onChange,
}: {
  id: string;
  title: string;
  hint: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center gap-3">
      <div className="min-w-0 flex-1">
        <div className="text-[14.5px] font-semibold" id={`${id}-label`}>
          {title}
        </div>
        <div className="text-meta text-fg-3" id={`${id}-hint`}>
          {hint}
        </div>
      </div>
      <Switch
        checked={checked}
        aria-labelledby={`${id}-label`}
        aria-describedby={`${id}-hint`}
        onCheckedChange={onChange}
      />
    </div>
  );
}

/** What "Test source" found ("212 streams, …"), or why it failed. Nothing before a test. */
export function SourceTestNote({ test }: { test: ReturnType<typeof useTestSource> }) {
  if (test.isSuccess) {
    return (
      <ResultNote tone="ok">
        {m.source_test_result({
          streams: test.data.streams,
          programmes: test.data.programmes,
          unmapped: test.data.unmappedStreams,
        })}
      </ResultNote>
    );
  }
  return test.isError ? (
    <ResultNote tone="error">{sourceFailureText(test.error)}</ResultNote>
  ) : null;
}
