/** The recordings list through the real HTTP server: what one damaged one may do to it. */
import { Effect } from "effect";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { channels, recordingOwners, recordings, users } from "../src/db/schema.ts";
import { Browser, startTestServer, type TestServer } from "./harness.ts";

const HOUR = 3_600_000;
const start = Date.now() - 24 * HOUR;
let server: TestServer;
let admin: Browser;

beforeAll(async () => {
  server = await startTestServer();
  admin = new Browser(server.url);
  await admin.request("POST", "/api/auth/setup", {
    username: "admin",
    displayName: "Admin",
    password: "correct horse battery staple",
  });
  await server.run(
    server.db.write
      .insert(channels)
      .values({ id: "one", name: "One", favourite: false, hidden: false })
      .pipe(Effect.orDie),
  );
});

afterAll(async () => {
  await server?.close();
});

/** Stores an hour's finished recording. */
const add = (id: string, values: Partial<typeof recordings.$inferInsert>) =>
  server.run(
    Effect.gen(function* () {
      const [owner] = yield* server.db.read.select({ id: users.id }).from(users);
      yield* server.db.write.insert(recordings).values({
        id,
        channelId: "one",
        start,
        end: start + HOUR,
        title: id,
        categories: [],
        repeat: false,
        live: false,
        paddingBeforeMinutes: 0,
        paddingAfterMinutes: 0,
        state: "completed",
        problems: [],
        protected: false,
        createdAt: start,
        ...values,
      });
      yield* server.db.write
        .insert(recordingOwners)
        .values({ recordingId: id, userId: owner!.id, addedAt: start });
    }).pipe(Effect.orDie),
  );

const list = async () => {
  const answer = await admin.request("GET", "/api/recordings");
  expect(answer.status).toBe(200);
  return answer.json as Array<{ id: string }>;
};

describe("the recordings list", () => {
  it("leaves out a recording it can't send, and has the rest", async () => {
    await add("good", {});
    await add("bad picture", { imageUrl: "pictures/one.jpg" });
    expect((await list()).map((entry) => entry.id)).toEqual(["good"]);
  });
});
