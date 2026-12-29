import React, {
  createContext,
  type ReactNode,
  useContext,
  useState,
} from "react";
import type { DiscoveryKey } from "../features/practices/types";
import type { SituationKey } from "../features/practices/catalog";

type SetupDraft = {
  setupDiscovery: DiscoveryKey[];
  setSetupDiscovery: (keys: DiscoveryKey[]) => void;
  setupSituations: SituationKey[];
  setSetupSituations: (keys: SituationKey[]) => void;
};

const SetupDraftContext = createContext<SetupDraft | null>(null);

export function SetupDraftProvider({ children }: { children: ReactNode }) {
  const [setupDiscovery, setSetupDiscovery] = useState<DiscoveryKey[]>([]);
  const [setupSituations, setSetupSituations] = useState<SituationKey[]>([]);
  return (
    <SetupDraftContext.Provider
      value={{
        setupDiscovery,
        setSetupDiscovery,
        setupSituations,
        setSetupSituations,
      }}
    >
      {children}
    </SetupDraftContext.Provider>
  );
}

export function useSetupDraft() {
  return useContext(SetupDraftContext);
}
