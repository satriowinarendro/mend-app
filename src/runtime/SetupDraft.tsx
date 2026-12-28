import React, {
  createContext,
  type ReactNode,
  useContext,
  useState,
} from "react";
import type { DiscoveryKey } from "../features/practices/types";

type SetupDraft = {
  setupDiscovery: DiscoveryKey[];
  setSetupDiscovery: (keys: DiscoveryKey[]) => void;
};

const SetupDraftContext = createContext<SetupDraft | null>(null);

export function SetupDraftProvider({ children }: { children: ReactNode }) {
  const [setupDiscovery, setSetupDiscovery] = useState<DiscoveryKey[]>([]);
  return (
    <SetupDraftContext.Provider value={{ setupDiscovery, setSetupDiscovery }}>
      {children}
    </SetupDraftContext.Provider>
  );
}

export function useSetupDraft() {
  return useContext(SetupDraftContext);
}
