/**
 * What an HDHomeRun tuner says about itself, as a playlist and guide: its channels
 * (`/lineup.json`), its key for the guide service (`/discover.json`), and that guide with each
 * channel under its number on the device.
 */
import { Schema } from "effect";
import type { M3uPlaylist } from "./m3u.ts";
import type { XmltvChannel, XmltvProgramme } from "./xmltv.ts";

/** `/discover.json`, as far as it is read. */
export const DeviceInfo = Schema.Struct({ DeviceAuth: Schema.NonEmptyString });

/** `/lineup.json`: the channels the device found. */
export const Lineup = Schema.Array(
  Schema.Struct({
    GuideNumber: Schema.String,
    GuideName: Schema.String,
    URL: Schema.String,
    /** 1 for copy-protected channels, which only HDHomeRun's own apps can play. */
    DRM: Schema.optionalKey(Schema.Number),
    Favorite: Schema.optionalKey(Schema.Number),
  }),
);
type Lineup = typeof Lineup.Type;

/**
 * A channel's guide id: its number on the device. The guide's own ids are not used, so a channel
 * stays the same one when the guide leaves it out for a day.
 */
const guideId = (number: string): string => `hdhomerun:${number}`;

/** A broadcast number the way the device writes it: other guides say "2-1" for 2.1. */
const deviceNumber = (name: string): string => name.replace(/^(\d+)-(\d+)$/u, "$1.$2");

/**
 * The device's numbers for each guide channel, which the guide lists among the display names. A
 * station sent out twice (2.1 and its ATSC 3.0 twin 102.1) is one guide channel with both.
 */
const numbersByChannel = (
  lineup: Lineup,
  channels: ReadonlyArray<XmltvChannel>,
): Map<string, ReadonlyArray<string>> => {
  const free = new Set(lineup.map((entry) => entry.GuideNumber));
  return new Map(
    channels.map((channel) => [
      channel.id,
      channel.displayNames.map(deviceNumber).filter((number) => free.delete(number)),
    ]),
  );
};

/**
 * The channels Slipstream can play, named like the device's own playlist ("11.1 KHOU-HD"), with
 * the logos of `channels` (as `deviceGuide` gives them).
 */
export const devicePlaylist = (
  lineup: Lineup,
  channels: ReadonlyArray<XmltvChannel>,
): M3uPlaylist => {
  const logos = new Map(channels.map(({ id, icon }) => [id, icon]));
  return {
    guideUrls: [],
    attributes: {},
    issues: [],
    entries: lineup
      .filter((entry) => entry.DRM !== 1)
      .map((entry, index) => ({
        name: `${entry.GuideNumber} ${entry.GuideName}`,
        url: entry.URL,
        duration: -1,
        tvgId: guideId(entry.GuideNumber),
        tvgLogo: logos.get(guideId(entry.GuideNumber)),
        groupTitle: entry.Favorite === 1 ? "Favorites" : undefined,
        channelNumber: entry.GuideNumber,
        attributes: {},
        line: index + 1,
      })),
  };
};

/** A guide's channels and programmes. */
export interface Guide {
  readonly channels: ReadonlyArray<XmltvChannel>;
  readonly programmes: ReadonlyArray<XmltvProgramme>;
}

/** A guide the admin chose, with the device's own for the channels it has no programmes for. */
export const fillGuide = (chosen: Guide, own: Guide): Guide => {
  const covered = new Set(chosen.programmes.map(({ channel }) => channel));
  return {
    channels: [
      ...chosen.channels.filter(({ id }) => covered.has(id)),
      ...own.channels.filter(({ id }) => !covered.has(id)),
    ],
    programmes: [
      ...chosen.programmes,
      ...own.programmes.filter(({ channel }) => !covered.has(channel)),
    ],
  };
};

/** The guide of the device's channels, under the ids `devicePlaylist` gives them. */
export const deviceGuide = (lineup: Lineup, guide: Guide): Guide => {
  const numbers = numbersByChannel(lineup, guide.channels);
  return {
    channels: guide.channels.flatMap((channel) =>
      (numbers.get(channel.id) ?? []).map((number) => ({ ...channel, id: guideId(number) })),
    ),
    programmes: guide.programmes.flatMap((programme) =>
      (numbers.get(programme.channel) ?? []).map((number) => ({
        ...programme,
        channel: guideId(number),
      })),
    ),
  };
};
