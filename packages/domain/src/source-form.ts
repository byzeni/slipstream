import { Schema, Struct } from "effect";
import {
  type RedactedUrl,
  SecretHeadersPatch,
  SourceConfigPatch,
  type SourceView,
} from "./secrets.ts";
import { GuideFile, HttpUrl, Source } from "./source.ts";

/*
 * The source form every client shows (web and phone): what it holds as typed, how it checks
 * it, and what it sends. Words for its problems are in @slipstream/i18n (`sourceProblemTexts`).
 */

/** The kinds of source the form offers. */
export type SourceFormType = "M3u" | "HdHomeRun";

/** Where an HDHomeRun's guide comes from: the device's own, an XMLTV address, or a file. */
export type GuideFrom = "device" | "url" | "file";

/** What the source form holds, as typed. */
export interface SourceDraft {
  /** Absent where the form offers no choice: then a bare device address is an HDHomeRun. */
  readonly type?: SourceFormType;
  readonly name: string;
  /** The playlist's address, or the HDHomeRun's. */
  readonly playlist: string;
  readonly guide: string;
  /** For an HDHomeRun; absent means the device's own. */
  readonly guideFrom?: GuideFrom;
  /** A file's name in the server's guides folder. */
  readonly guideFile?: string;
  readonly limit: string;
  readonly kept: string;
  /** Add new streams of groups already added on refresh. Absent means off. */
  readonly autoAddNew?: boolean;
  /** Absent while nobody chose: on for an HDHomeRun, whose numbers are the broadcasters' own. */
  readonly useSourceNumbers?: boolean;
}

/**
 * What an admin sends to create a source, secrets included (the Xtream password, credentials in
 * URLs, `secretHeaders`). Secrets are write-only: responses carry a `SourceView` instead.
 */
export const SourceInput = Source.mapFields(
  Struct.omit(["id", "health", "lastRefreshAt", "reviewedAt"]),
).annotate({ identifier: "SourceInput" });
export type SourceInput = typeof SourceInput.Type;

/**
 * A partial update; absent fields stay as they are. `config` may leave out the password and
 * URLs to keep the stored ones; `secretHeaders` sets (value) or removes (`null`) single headers.
 */
export const SourceUpdate = SourceInput.mapFields(Struct.map(Schema.optionalKey))
  .mapFields(
    Struct.assign({
      config: Schema.optionalKey(SourceConfigPatch),
      secretHeaders: Schema.optionalKey(SecretHeadersPatch),
    }),
  )
  .annotate({ identifier: "SourceUpdate" });
export type SourceUpdate = typeof SourceUpdate.Type;

/** What is wrong with one field of the form. */
export type SourceProblem = "nameMissing" | "urlInvalid" | "fileInvalid";

/** The form's problems, per field. */
export interface SourceProblems {
  readonly name?: SourceProblem;
  readonly playlist?: SourceProblem;
  readonly guide?: SourceProblem;
  readonly guideFile?: SourceProblem;
}

const httpUrl = Schema.is(HttpUrl);
const guideFileName = Schema.is(GuideFile);

/** True for an absolute http(s) address once trimmed: what the contract's `HttpUrl` accepts. */
export const isHttpUrl = (value: string): boolean => httpUrl(value.trim());

/** A whole number from a form field, at least `min`, or nothing when the field is empty. */
export const draftCount = (value: string, min: number): number | undefined => {
  if (value.trim() === "") return undefined;
  const parsed = Math.round(Number(value));
  return Number.isFinite(parsed) ? Math.max(min, parsed) : undefined;
};

/**
 * How an address field starts: an address without credentials is shown as it is and can be
 * edited in place; one with credentials is write-only, so the field starts empty, says the
 * address is stored (masked), and keeps it unless something new is typed.
 */
export const addressField = (
  stored: RedactedUrl | undefined,
): { readonly initial: string; readonly writeOnly: boolean } =>
  stored === undefined || !stored.hasCredentials
    ? { initial: stored?.url ?? "", writeOnly: false }
    : { initial: "", writeOnly: true };

/**
 * True when the playlist field holds an HDHomeRun's address instead: just the device, or its own
 * lineup, and no guide address, since its guide comes with it.
 */
const isDeviceAddress = (form: Pick<SourceDraft, "playlist" | "guide">): boolean =>
  form.guide.trim() === "" &&
  /^https?:\/\/[^/?#\s]+(?:\/(?:lineup\.(?:m3u|json|xml))?)?$/iu.test(form.playlist.trim());

/** The kind of source the form stands for: the one chosen, else read off the address. */
const typeOf = (form: Pick<SourceDraft, "type" | "playlist" | "guide">): SourceFormType =>
  form.type ?? (isDeviceAddress(form) ? "HdHomeRun" : "M3u");

/** Whether the source's own channel numbers are to be used, as the form's switch shows it. */
export const usesSourceNumbers = (
  form: Pick<SourceDraft, "type" | "playlist" | "guide" | "useSourceNumbers">,
): boolean => form.useSourceNumbers ?? typeOf(form) === "HdHomeRun";

/** A device's address without its lineup's path. */
const deviceUrlOf = (address: string): string =>
  address.trim().replace(/\/(?:lineup\.\w+)?$/iu, "");

/** The config the form's addresses stand for. */
const configOf = (form: SourceDraft) => {
  const playlist = form.playlist.trim();
  const guide = form.guide.trim();
  return typeOf(form) === "HdHomeRun"
    ? ({
        _tag: "HdHomeRun",
        deviceUrl: deviceUrlOf(playlist),
        ...(form.guideFrom === "url" ? { guideUrl: guide } : {}),
        ...(form.guideFrom === "file" ? { guideFile: form.guideFile?.trim() ?? "" } : {}),
      } as const)
    : ({
        _tag: "M3u",
        playlistUrl: playlist,
        ...(guide === "" ? {} : { guideUrl: guide }),
      } as const);
};

/** The addresses a source is stored with, as the form shows them. */
const storedAddresses = (
  source: SourceView | undefined,
): { readonly address?: RedactedUrl | undefined; readonly guide?: RedactedUrl | undefined } => {
  const config = source?.config;
  if (config?._tag === "M3u") return { address: config.playlistUrl, guide: config.guideUrl };
  if (config?._tag === "HdHomeRun") return { address: config.deviceUrl, guide: config.guideUrl };
  return {};
};

/** Write-only addresses that stay stored while their field is empty, masked, for its hint. */
export interface KeptAddresses {
  readonly playlist?: string;
  readonly guide?: string;
}

/** What `sourceEdit` leaves to the server: the main address only while the kind stays the same. */
export const keptAddresses = (source: SourceView | undefined, form: SourceDraft): KeptAddresses => {
  const { address, guide } = storedAddresses(source);
  return {
    ...(address?.hasCredentials === true && source?.config._tag === typeOf(form)
      ? { playlist: address.url }
      : {}),
    ...(guide?.hasCredentials === true ? { guide: guide.url } : {}),
  };
};

/** The form as it opens: empty for a new source, else the source as stored. */
export const sourceDraftOf = (source: SourceView | undefined): SourceDraft => {
  const { address, guide } = storedAddresses(source);
  const guideFile = source?.config._tag === "HdHomeRun" ? (source.config.guideFile ?? "") : "";
  const form = { playlist: addressField(address).initial, guide: addressField(guide).initial };
  const device =
    source?.config._tag === "HdHomeRun" || (guide === undefined && isDeviceAddress(form));
  return {
    type: device ? "HdHomeRun" : "M3u",
    name: source?.name ?? "",
    ...form,
    guideFrom: guideFile !== "" ? "file" : guide === undefined ? "device" : "url",
    guideFile,
    limit: source?.maxStreams === undefined ? "" : String(source.maxStreams),
    kept: source?.keptForRecordings === undefined ? "" : String(source.keptForRecordings),
    autoAddNew: source?.autoAddNew ?? false,
    ...(source === undefined ? {} : { useSourceNumbers: source.useSourceNumbers ?? false }),
  };
};

/** A new source from the form: M3U + XMLTV, or an HDHomeRun by its address (refreshing every 6 h, duplicates removed). */
export const sourceInput = (draft: SourceDraft): SourceInput => {
  const maxStreams = draftCount(draft.limit, 1);
  const kept = draftCount(draft.kept, 0);
  return {
    name: draft.name.trim(),
    config: configOf(draft),
    refreshIntervalMinutes: 360,
    ...(maxStreams === undefined ? {} : { maxStreams }),
    ...(kept === undefined || kept === 0 ? {} : { keptForRecordings: kept }),
    headers: {},
    guideCleanup: { removeDuplicates: true, rewrites: [] },
    enabled: true,
    ...(draft.autoAddNew === true ? { autoAddNew: true } : {}),
    ...(usesSourceNumbers(draft) ? { useSourceNumbers: true } : {}),
  };
};

/** Problems with the form, per field; addresses that stay stored need no new value. */
export const sourceDraftProblems = (
  draft: SourceDraft,
  kept: KeptAddresses = {},
): SourceProblems => {
  const device = typeOf(draft) === "HdHomeRun";
  // A playlist may name its guide itself; an HDHomeRun's is only asked for when it was chosen.
  const guideMayBeEmpty = !device || draft.guideFrom !== "url" || kept.guide !== undefined;
  const guideUnused = device && draft.guideFrom !== "url";
  return {
    ...(draft.name.trim() === "" ? { name: "nameMissing" } : {}),
    ...((kept.playlist !== undefined && draft.playlist.trim() === "") || isHttpUrl(draft.playlist)
      ? {}
      : { playlist: "urlInvalid" }),
    ...(guideUnused || (guideMayBeEmpty && draft.guide.trim() === "") || isHttpUrl(draft.guide)
      ? {}
      : { guide: "urlInvalid" }),
    ...(device && draft.guideFrom === "file" && !guideFileName(draft.guideFile?.trim())
      ? { guideFile: "fileInvalid" }
      : {}),
  };
};

/**
 * What an edit sends. Untouched write-only addresses are left out so the server keeps them;
 * an emptied guide address that was not write-only removes the guide. The streams kept for
 * recordings are sent when one is typed.
 */
export const sourceEdit = (source: SourceView, form: SourceDraft): SourceUpdate => {
  const maxStreams = draftCount(form.limit, 1);
  const kept = draftCount(form.kept, 0);
  const base: SourceUpdate = {
    name: form.name.trim(),
    ...(maxStreams === undefined ? {} : { maxStreams }),
    ...(kept === undefined ? {} : { keptForRecordings: kept }),
    ...(form.autoAddNew === undefined || form.autoAddNew === (source.autoAddNew ?? false)
      ? {}
      : { autoAddNew: form.autoAddNew }),
    ...(form.useSourceNumbers === undefined ||
    form.useSourceNumbers === (source.useSourceNumbers ?? false)
      ? {}
      : { useSourceNumbers: form.useSourceNumbers }),
  };
  if (source.config._tag !== "M3u" && source.config._tag !== "HdHomeRun") return base;
  const guideStored = addressField(source.config.guideUrl);
  const playlist = form.playlist.trim();
  const guide = form.guide.trim();
  if (typeOf(form) === "HdHomeRun") {
    const from = form.guideFrom ?? "device";
    return {
      ...base,
      config: {
        _tag: "HdHomeRun",
        ...(playlist === "" ? {} : { deviceUrl: deviceUrlOf(playlist) }),
        // An empty address field means a write-only one that stays as stored.
        ...(from === "url" ? (guide === "" ? {} : { guideUrl: guide }) : { guideUrl: null }),
        guideFile: from === "file" ? (form.guideFile?.trim() ?? "") : null,
      },
    };
  }
  let guideUrl: string | null | undefined;
  if (guide !== "") guideUrl = guide;
  else if (!guideStored.writeOnly && source.config.guideUrl !== undefined) guideUrl = null;
  return {
    ...base,
    config: {
      _tag: "M3u",
      ...(playlist === "" ? {} : { playlistUrl: playlist }),
      ...(guideUrl === undefined ? {} : { guideUrl }),
    },
  };
};
