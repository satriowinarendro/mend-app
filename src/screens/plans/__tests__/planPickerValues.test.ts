import {
  pickerDate,
  pickerDay,
  pickerTime,
  pickerTimeText,
} from "../planPickerValues";
import { localPlanInstant } from "../../../features/plans/rules";

it("F07: picker values round-trip local dates and wall times", () => {
  for (const day of ["1900-01-01", "2026-03-08", "2026-11-01", "9998-12-31"]) {
    expect(pickerDay(pickerDate(day))).toBe(day);
  }
  for (const time of ["00:00", "00:15", "12:00", "23:59"]) {
    expect(pickerTimeText(pickerTime(time))).toBe(time);
  }
  expect(() => pickerTime("24:00")).toThrow();
  expect(() => pickerDate("2026-02-30")).toThrow();
});

it("F07: a time selection does not normalize the plan date's DST gap", () => {
  const time = pickerTimeText(pickerTime("02:30"));
  expect(time).toBe("02:30");
  // Run this suite with TZ=America/New_York to exercise the spring gap.
  if (Intl.DateTimeFormat().resolvedOptions().timeZone === "America/New_York")
    expect(localPlanInstant("2026-03-08", 150)).toBeNull();
});
