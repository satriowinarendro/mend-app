import { useCallback, useRef } from "react";
import * as Crypto from "expo-crypto";

// Retain an intent ID across failed attempts so a retry cannot duplicate a write.
export function useNoteCommand() {
  const pending = useRef(new Map<string, string>());
  return useCallback(
    async <T>(payload: unknown, run: (id: string) => Promise<T>) => {
      const key = JSON.stringify(payload);
      let id = pending.current.get(key);
      if (!id) {
        id = Crypto.randomUUID();
        pending.current.set(key, id);
      }
      const result = await run(id);
      pending.current.delete(key);
      return result;
    },
    [],
  );
}
