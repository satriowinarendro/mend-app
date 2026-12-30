package dev.mend.reminders;

/** Fixed, non-personal categories. Codes are part of the encrypted snapshot format. */
public enum ReminderCategory {
  GENERIC(0),
  DAILY(1),
  TRANSITION(2),
  PLAN(3);

  final int code;

  ReminderCategory(int code) {
    this.code = code;
  }

  static ReminderCategory fromCode(int code) {
    for (ReminderCategory category : values()) if (category.code == code) return category;
    return GENERIC;
  }

  static ReminderCategory fromKind(String kind) {
    if ("daily".equals(kind)) return DAILY;
    if ("transition".equals(kind)) return TRANSITION;
    if ("plan".equals(kind)) return PLAN;
    return GENERIC;
  }

  /** Only a homogeneous claimed group receives a specific title. */
  static ReminderCategory forClaimed(Iterable<ReminderCategory> categories) {
    ReminderCategory result = null;
    for (ReminderCategory category : categories) {
      ReminderCategory current = category == null ? GENERIC : category;
      if (result == null) result = current;
      else if (result != current) return GENERIC;
    }
    return result == null ? GENERIC : result;
  }
}
