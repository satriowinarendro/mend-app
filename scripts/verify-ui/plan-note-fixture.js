// The browser's source-plan flow shares the same synthetic notes and plans.
export {
  createPlan,
  readPlanDay,
  readTodayPlans,
  readPlanOccurrence,
  editPlan,
  recordPlanOutcome,
} from "./note-fixture";

export async function canSnoozePlanReminder() {
  return false;
}
export async function snoozePlanReminder() {
  throw new Error("No active reminder");
}
