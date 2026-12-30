import React, {
  createContext,
  type ReactNode,
  useContext,
  useMemo,
} from "react";

export interface SetupHandoff {
  arm: (main: string) => void;
  cancel: () => void;
  enterFromToday: (main: string | undefined) => boolean;
  isActive: (main: string | undefined) => boolean;
  finish: () => void;
}

// This handoff lives inside the protected session and is never backed up.
// Locking or relaunching discards it along with the setup UI.
const Context = createContext<SetupHandoff | null>(null);

export function SetupHandoffProvider({ children }: { children: ReactNode }) {
  const handoff = useMemo(() => createSetupHandoff(), []);
  return <Context.Provider value={handoff}>{children}</Context.Provider>;
}

export function createSetupHandoff(): SetupHandoff {
  let pending: string | null = null;
  let active: string | null = null;
  return {
    arm(main) {
      pending = main;
      active = null;
    },
    cancel() {
      pending = null;
      active = null;
    },
    enterFromToday(main) {
      const expected = pending;
      if (!expected) return false;
      pending = null;
      active = expected && main === expected ? expected : null;
      return active !== null;
    },
    isActive(main) {
      return !!main && active === main;
    },
    finish() {
      pending = null;
      active = null;
    },
  };
}

export function useSetupHandoff(): SetupHandoff {
  const handoff = useContext(Context);
  if (!handoff) throw new Error("SetupHandoffProvider is required");
  return handoff;
}
