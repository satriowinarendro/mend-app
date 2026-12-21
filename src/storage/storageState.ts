export type StorageAction = "create" | "open" | "recover";

export function storageAction(
  marker: string | null,
  key: string | null,
  baseExists: boolean,
  sidecarExists: boolean,
): StorageAction {
  if (marker === null && key === null && !baseExists && !sidecarExists)
    return "create";
  if (
    marker === "ready" &&
    key !== null &&
    /^[0-9a-f]{64}$/.test(key) &&
    baseExists
  )
    return "open";
  return "recover";
}
