// The vitest plugin does not see it.effect / it.live as test blocks (chat and siva turn it off).
/* oxlint-disable vitest/no-standalone-expect */
import { createServer, type IncomingMessage } from "node:http";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "@effect/vitest";
import { Effect, Layer } from "effect";
import { FetchHttpClient } from "effect/http";
import { M3uXmltvSource } from "./adapter.ts";

const channel = (id: string, ...names: ReadonlyArray<string>) =>
  `<channel id="${id}">${names.map((name) => `<display-name>${name}</display-name>`).join("")}<icon src="http://logo.test/${id}.png"/></channel>`;
const guide = `<tv>${channel("US1", "KHOU", "111.1 KHOU", "111.1")}${channel("US1", "KHOU", "11.1 KHOU", "11.1")}${channel("US9", "Elsewhere", "99.1")}
<programme channel="US1" start="20261224190000 +0000" stop="20261224200000 +0000"><title>News</title><new/></programme>
<programme channel="US9" start="20261224190000 +0000" stop="20261224200000 +0000"><title>Other</title></programme></tv>`;

const lineup = JSON.stringify([
  { GuideNumber: "11.1", GuideName: "KHOU-HD", URL: "http://box/v11.1", Favorite: 1 },
  { GuideNumber: "27.2", GuideName: "Lease5", URL: "http://box/v27.2" },
  { GuideNumber: "111.1", GuideName: "KHOU", URL: "http://box/v111.1" },
  { GuideNumber: "30.1", GuideName: "Locked", URL: "http://box/v30.1", DRM: 1 },
]);

/** A device and the guide service on one port; the device's key changes with every request. */
const deviceAnswering = (answer: string) =>
  Effect.acquireRelease(
    Effect.callback<{ base: string; requests: Array<IncomingMessage>; close: () => void }>(
      (resume) => {
        const requests: Array<IncomingMessage> = [];
        let key = 0;
        const server = createServer((request, response) => {
          requests.push(request);
          const { pathname, searchParams } = new URL(request.url ?? "/", "http://localhost");
          if (pathname === "/discover.json") {
            key += 1;
            return response.end(JSON.stringify({ DeviceID: "1", DeviceAuth: `key+${key}` }));
          }
          if (pathname === "/lineup.json") {
            return response.end(answer);
          }
          if (pathname === "/guide" && searchParams.get("DeviceAuth") === `key+${key}`) {
            return response.end(guide);
          }
          return response.writeHead(403).end();
        });
        server.listen(0, "127.0.0.1", () => {
          const { port } = server.address() as AddressInfo;
          const close = () => {
            server.closeAllConnections();
            server.close();
          };
          resume(Effect.succeed({ base: `http://127.0.0.1:${port}`, requests, close }));
        });
      },
    ),
    ({ close }) => Effect.sync(close),
  );

const device = deviceAnswering(lineup);

const SourceLive = M3uXmltvSource.layer.pipe(Layer.provide(FetchHttpClient.layer));

describe("an HDHomeRun", () => {
  it.live("gives its channels and their guide, with a fresh key every time", () =>
    Effect.gen(function* () {
      const { base, requests } = yield* device;
      const source = yield* M3uXmltvSource;
      const refresh = source.refreshHdHomeRun({ playlistUrl: base }, `${base}/guide`);
      yield* refresh;
      const { playlist, guide: own } = yield* refresh;
      expect(playlist.entries).toMatchObject([
        {
          name: "11.1 KHOU-HD",
          url: "http://box/v11.1",
          tvgId: "hdhomerun:11.1",
          tvgLogo: "http://logo.test/US1.png",
          groupTitle: "Favorites",
        },
        // Not in the guide today, and still the same channel; the protected one is left out.
        { name: "27.2 Lease5", tvgId: "hdhomerun:27.2" },
        { name: "111.1 KHOU", tvgLogo: "http://logo.test/US1.png" },
      ]);
      // The guide lists the station once for both of its numbers.
      expect(own.channels.map(({ id }) => id)).toEqual(["hdhomerun:111.1", "hdhomerun:11.1"]);
      expect(own.programmes).toMatchObject([
        { channel: "hdhomerun:111.1", title: "News", isNew: true },
        { channel: "hdhomerun:11.1", title: "News", isNew: true },
      ]);
      expect(own.url).not.toContain("key");
      expect(
        requests.map(({ url }) => url).filter((url) => url?.startsWith("/guide") === true),
      ).toEqual(["/guide?DeviceAuth=key%2B1", "/guide?DeviceAuth=key%2B2"]);
    }).pipe(Effect.scoped, Effect.provide(SourceLive)),
  );

  it.live("takes another guide first and fills it up with the device's own", () =>
    Effect.gen(function* () {
      const { base } = yield* device;
      const dir = yield* Effect.acquireRelease(
        Effect.sync(() => mkdtempSync(join(tmpdir(), "guide-"))),
        (path) => Effect.sync(() => rmSync(path, { recursive: true })),
      );
      // Numbers with a dash, as TV Media writes them, and one listed without any programmes.
      const xml = `<tv>${channel("9.tvmedia", "KHOU-TV", "11-1")}${channel("8.tvmedia", "KHOU", "111-1")}${channel("7.tvmedia", "Lease5", "27-2")}
<programme channel="9.tvmedia" start="20261230190000 +0000" stop="20261230200000 +0000"><title>Later</title></programme>
<programme channel="7.tvmedia" start="20261230190000 +0000" stop="20261230200000 +0000"><title>Movie</title></programme></tv>`;
      const guideFile = join(dir, "local.xml");
      writeFileSync(guideFile, xml);
      const source = yield* M3uXmltvSource;
      const refresh = (config: { guideFile?: string; guideUrl?: string }, api = "guide") =>
        source.refreshHdHomeRun({ playlistUrl: base, retries: 0, ...config }, `${base}/${api}`);

      const { playlist, guide: filled } = yield* refresh({ guideFile });
      expect(playlist.entries).toHaveLength(3);
      expect(filled.url).toBe("local.xml");
      expect(filled.programmes.map(({ channel: id, title }) => [id, title])).toEqual([
        ["hdhomerun:11.1", "Later"],
        ["hdhomerun:27.2", "Movie"],
        ["hdhomerun:111.1", "News"],
      ]);
      // The device's own service being away leaves the chosen guide.
      expect((yield* refresh({ guideFile }, "away")).guide.programmes).toHaveLength(2);

      const missing = yield* Effect.flip(refresh({ guideFile: join(dir, "missing.xml") }));
      expect(missing.reason).toBe("invalid-guide");
      expect(missing.message).toContain("missing.xml");
      const unreachable = yield* Effect.flip(refresh({ guideUrl: `${base}/nothing` }));
      expect(unreachable.reason).toBe("http-status");
    }).pipe(Effect.scoped, Effect.provide(SourceLive)),
  );

  it.live("keeps the source's own headers from the guide service", () =>
    Effect.gen(function* () {
      const box = yield* device;
      const service = yield* device;
      const source = yield* M3uXmltvSource;
      yield* Effect.flip(
        source.refreshHdHomeRun(
          { playlistUrl: box.base, headers: { "x-secret": "abc" }, retries: 0 },
          `${service.base}/guide`,
        ),
      );
      expect(box.requests[0]?.headers["x-secret"]).toBe("abc");
      expect(service.requests).toHaveLength(1);
      expect(service.requests[0]?.headers["x-secret"]).toBeUndefined();
    }).pipe(Effect.scoped, Effect.provide(SourceLive)),
  );

  it.live("says when the address is something else", () =>
    Effect.gen(function* () {
      const { base } = yield* deviceAnswering("<html>A router</html>");
      const source = yield* M3uXmltvSource;
      const error = yield* Effect.flip(
        source.refreshHdHomeRun({ playlistUrl: base }, `${base}/guide`),
      );
      expect(error.reason).toBe("invalid-playlist");
    }).pipe(Effect.scoped, Effect.provide(SourceLive)),
  );
});
