import { describe, expect, it } from "vitest";
import type { KeyValueStorage } from "../data/store.ts";
import { emptySession, encodeSession, type StoredSession } from "./accounts.ts";
import { loadSession, sessionSaver, sessionStorageKey } from "./stored-session.ts";

const signedIn: StoredSession = {
  server: { url: "https://tv.example", name: "Home" },
  accounts: [
    {
      userId: "u1",
      username: "kim",
      displayName: "Kim",
      role: "user",
      token: "device-token",
      lastUsedAt: 1,
    },
  ],
  pickerEnabled: true,
};

/** Storage holding `signedIn`, whose first `failures` reads fail like a keystore not ready yet. */
const flakyStorage = (failures: number) => {
  const items = new Map([[sessionStorageKey, encodeSession(signedIn)]]);
  let left = failures;
  const storage: KeyValueStorage = {
    getItemAsync: (key) =>
      left-- > 0 ? Promise.reject(new Error("busy")) : Promise.resolve(items.get(key) ?? null),
    setItemAsync: (key, value) => {
      items.set(key, value);
      return Promise.resolve();
    },
  };
  return { storage, stored: () => items.get(sessionStorageKey) };
};

describe("stored session", () => {
  it("reads again when the storage fails at first, so nobody is signed out by it", async () => {
    expect(await loadSession(flakyStorage(2).storage, 0)).toEqual(signedIn);
  });

  it("starts empty when the storage keeps failing, and leaves the sign-in stored", async () => {
    const { storage, stored } = flakyStorage(1000);
    const loaded = await loadSession(storage, 0);
    expect(loaded).toEqual(emptySession);
    sessionSaver(storage, loaded)(loaded);
    expect(stored()).toBe(encodeSession(signedIn));
  });

  it("stores every change after that, back to what was loaded included", async () => {
    const { storage, stored } = flakyStorage(0);
    const loaded = await loadSession(storage, 0);
    const save = sessionSaver(storage, loaded);
    save(emptySession);
    expect(stored()).toBe(encodeSession(emptySession));
    save(loaded);
    expect(stored()).toBe(encodeSession(signedIn));
  });
});
