export type StoreSlot = "legacy" | "a" | "b";
export interface StoreRef {
  slot: StoreSlot;
  id: string;
}
export type LifecyclePhase =
  | "active"
  | "preparing"
  | "preview"
  | "committing"
  | "verifying"
  | "cleanup"
  | "deleting";
export interface LifecycleMarker {
  phase: LifecyclePhase;
  active: StoreRef | null;
  candidate: StoreRef | null;
}
const phases: LifecyclePhase[] = [
  "active",
  "preparing",
  "preview",
  "committing",
  "verifying",
  "cleanup",
  "deleting",
];
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function ref(value: unknown): value is StoreRef {
  if (!value || typeof value !== "object") return false;
  const r = value as Record<string, unknown>;
  return (
    Object.keys(r).length === 2 &&
    (r.slot === "legacy" || r.slot === "a" || r.slot === "b") &&
    typeof r.id === "string" &&
    uuid.test(r.id)
  );
}
export function parseLifecycleMarker(text: string): LifecycleMarker {
  const fail = (): never => {
    throw new Error("Storage recovery required");
  };
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return fail();
  }
  if (!value || typeof value !== "object") return fail();
  const m = value as Record<string, unknown>;
  if (
    Object.keys(m).length !== 3 ||
    !phases.includes(m.phase as LifecyclePhase) ||
    !(m.active === null || ref(m.active)) ||
    !(m.candidate === null || ref(m.candidate))
  )
    return fail();
  const marker = m as unknown as LifecycleMarker;
  const { active, candidate, phase } = marker;
  if (
    active &&
    candidate &&
    (active.slot === candidate.slot || active.id === candidate.id)
  )
    return fail();
  if (
    (phase === "active" && (!active || candidate)) ||
    (phase === "preparing" && !candidate) ||
    (["preview", "committing", "verifying", "cleanup"].includes(phase) &&
      (!active || !candidate)) ||
    (phase === "deleting" && (!active || candidate))
  )
    return fail();
  if (["preparing", "preview", "committing", "verifying"].includes(phase)) {
    const expected =
      !active || active.slot === "legacy" || active.slot === "b" ? "a" : "b";
    if (candidate?.slot !== expected) return fail();
  }
  if (phase === "cleanup" && active && candidate) {
    const valid =
      active.slot === "legacy"
        ? candidate.slot === "a"
        : active.slot === "a"
          ? candidate.slot === "legacy" || candidate.slot === "b"
          : candidate.slot === "a";
    if (!valid) return fail();
  }
  return marker;
}
