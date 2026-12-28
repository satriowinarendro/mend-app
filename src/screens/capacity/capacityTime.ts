import type { CapacityLevel } from "../../features/journal/types";

export const capacityLevels: readonly CapacityLevel[] = [
  "plenty",
  "enough",
  "low",
  "drained",
];

// The offset recorded at the tap preserves the original local clock time
// when the device later changes time zone.
export function formatCapacityTime(
  recordedAt: number,
  zone?: string,
  offsetMinutes?: number,
): string {
  const options: Intl.DateTimeFormatOptions = {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  };
  try {
    const shifted = offsetMinutes !== undefined;
    return new Intl.DateTimeFormat("en-US", {
      ...options,
      timeZone: shifted ? "UTC" : zone,
    })
      .format(recordedAt + (shifted ? offsetMinutes * 60_000 : 0))
      .replace(
        /\s*(AM|PM)$/i,
        (_, period: string) => " " + period.toLowerCase(),
      );
  } catch {
    return new Date(recordedAt).toLocaleTimeString(undefined, options);
  }
}
