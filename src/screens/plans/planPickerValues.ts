import { requirePlanDay } from "../../features/plans/rules";
import { inputTime, parseTime } from "./planPresentation";

// Pickers use local calendar fields. UTC conversion would shift dates in some zones.
export function pickerDate(day: string): Date {
  requirePlanDay(day);
  return new Date(
    Number(day.slice(0, 4)),
    Number(day.slice(5, 7)) - 1,
    Number(day.slice(8, 10)),
    12,
  );
}

export function pickerDay(date: Date): string {
  return requirePlanDay(
    [
      String(date.getFullYear()).padStart(4, "0"),
      String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0"),
    ].join("-"),
  );
}

export function pickerTime(time: string): Date {
  const minutes = parseTime(time);
  if (minutes === undefined || minutes === null)
    throw new Error("Invalid picker time");
  // Use a stable day so a DST gap on the selected plan date cannot alter the time.
  return new Date(2000, 0, 15, Math.floor(minutes / 60), minutes % 60);
}

export function pickerTimeText(date: Date): string {
  return inputTime(date.getHours() * 60 + date.getMinutes());
}
