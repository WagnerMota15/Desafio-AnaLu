"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { CLINIC_OPERATORS, type Operator } from "@/contracts/inbox";

const OPERATOR_STORAGE_KEY = "analu:operator-id";
const OPERATOR_CHANGE_EVENT = "analu:operator-change";
const DEFAULT_OPERATOR: Operator = CLINIC_OPERATORS[0] ?? {
  id: "op-carla",
  name: "Carla",
  role: "Recepção",
  displayName: "Carla — Recepção",
};

interface InboxSessionContextValue {
  operator: Operator;
  setOperatorById: (operatorId: string) => void;
  operators: readonly Operator[];
  isOnline: boolean;
  isTransportOnline: boolean;
  sseConnected: boolean;
  setSseConnected: (connected: boolean) => void;
  browserOnline: boolean;
  manualOffline: boolean;
  toggleSimulatedOffline: () => void;
  setManualOffline: (offline: boolean) => void;
}

const InboxSessionContext = createContext<InboxSessionContextValue | null>(
  null,
);

function subscribeOperator(onStoreChange: () => void): () => void {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener(OPERATOR_CHANGE_EVENT, onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener(OPERATOR_CHANGE_EVENT, onStoreChange);
  };
}

function getOperatorSnapshot(): string {
  try {
    const saved = window.sessionStorage.getItem(OPERATOR_STORAGE_KEY);
    if (saved && CLINIC_OPERATORS.some((op) => op.id === saved)) {
      return saved;
    }
    window.sessionStorage.setItem(OPERATOR_STORAGE_KEY, DEFAULT_OPERATOR.id);
  } catch {
    // Ignora restrições de sessionStorage
  }
  return DEFAULT_OPERATOR.id;
}

function getOperatorServerSnapshot(): string {
  return DEFAULT_OPERATOR.id;
}

function subscribeOnline(onStoreChange: () => void): () => void {
  window.addEventListener("online", onStoreChange);
  window.addEventListener("offline", onStoreChange);
  return () => {
    window.removeEventListener("online", onStoreChange);
    window.removeEventListener("offline", onStoreChange);
  };
}

function getOnlineSnapshot(): boolean {
  return window.navigator.onLine;
}

function getOnlineServerSnapshot(): boolean {
  return true;
}

export function InboxSessionProvider({ children }: { children: ReactNode }) {
  const operatorId = useSyncExternalStore(
    subscribeOperator,
    getOperatorSnapshot,
    getOperatorServerSnapshot,
  );
  const browserOnline = useSyncExternalStore(
    subscribeOnline,
    getOnlineSnapshot,
    getOnlineServerSnapshot,
  );
  const [manualOffline, setManualOffline] = useState<boolean>(false);
  const [sseConnected, setSseConnected] = useState<boolean>(true);

  const operator = useMemo(
    () =>
      CLINIC_OPERATORS.find((op) => op.id === operatorId) ?? DEFAULT_OPERATOR,
    [operatorId],
  );

  const setOperatorById = useCallback((nextOperatorId: string) => {
    if (!CLINIC_OPERATORS.some((op) => op.id === nextOperatorId)) {
      return;
    }
    try {
      window.sessionStorage.setItem(OPERATOR_STORAGE_KEY, nextOperatorId);
      window.dispatchEvent(new Event(OPERATOR_CHANGE_EVENT));
    } catch {
      // Ignora restrições de sessionStorage
    }
  }, []);

  const toggleSimulatedOffline = useCallback(() => {
    setManualOffline((prev) => !prev);
  }, []);

  const isTransportOnline = browserOnline && !manualOffline;

  const value = useMemo<InboxSessionContextValue>(
    () => ({
      operator,
      setOperatorById,
      operators: CLINIC_OPERATORS,
      isOnline: isTransportOnline && sseConnected,
      isTransportOnline,
      sseConnected,
      setSseConnected,
      browserOnline,
      manualOffline,
      toggleSimulatedOffline,
      setManualOffline,
    }),
    [
      operator,
      setOperatorById,
      isTransportOnline,
      sseConnected,
      browserOnline,
      manualOffline,
      toggleSimulatedOffline,
    ],
  );

  return (
    <InboxSessionContext.Provider value={value}>
      {children}
    </InboxSessionContext.Provider>
  );
}

function useInboxSession(): InboxSessionContextValue {
  const ctx = useContext(InboxSessionContext);
  if (!ctx) {
    throw new Error(
      "useInboxSession deve ser usado dentro de InboxSessionProvider.",
    );
  }
  return ctx;
}

export function useOperator() {
  const { operator, setOperatorById, operators } = useInboxSession();
  return { operator, setOperatorById, operators };
}

export function useConnectionStatus() {
  const {
    isOnline,
    isTransportOnline,
    sseConnected,
    setSseConnected,
    browserOnline,
    manualOffline,
    toggleSimulatedOffline,
    setManualOffline,
  } = useInboxSession();
  return {
    isOnline,
    isTransportOnline,
    sseConnected,
    setSseConnected,
    browserOnline,
    manualOffline,
    toggleSimulatedOffline,
    setManualOffline,
  };
}
