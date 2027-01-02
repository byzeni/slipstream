import type { KeyValueStorage } from "../data/store.ts";
import { decodeSession, emptySession, encodeSession, type StoredSession } from "./accounts.ts";

/** The storage key (SecureStore allows letters, digits, `.`, `-` and `_`). */
export const sessionStorageKey = "slipstream.session";

/** How often a failing storage is read at start before the app goes on without it. */
const READS = 5;

/**
 * Everything the app remembered. Android's keystore can fail for a moment (right after the
 * device started, say), so a failed read is tried again. If it keeps failing, the app starts
 * empty and {@link sessionSaver} leaves what is stored alone, for the next start to read.
 */
export const loadSession = async (
  storage: KeyValueStorage,
  pauseMillis = 400,
): Promise<StoredSession> => {
  for (let read = 1; read <= READS; read++) {
    try {
      return decodeSession(await storage.getItemAsync(sessionStorageKey));
    } catch {
      if (read < READS) await new Promise((resolve) => setTimeout(resolve, pauseMillis));
    }
  }
  return emptySession;
};

/**
 * Stores every change to the session, but never what was just loaded: writing that back could
 * only replace a sign-in that could not be read. A failed write keeps working from memory.
 */
export const sessionSaver = (storage: KeyValueStorage, loaded: StoredSession) => {
  let last = loaded;
  return (session: StoredSession): void => {
    if (session === last) return;
    last = session;
    storage.setItemAsync(sessionStorageKey, encodeSession(session)).catch(() => undefined);
  };
};
