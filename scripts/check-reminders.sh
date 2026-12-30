#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
temporary_directory=$(mktemp -d)
trap 'rm -rf "$temporary_directory"' EXIT
javac -d "$temporary_directory" \
  modules/mend-reminders/android/src/main/java/dev/mend/reminders/ReminderGate.java \
  modules/mend-reminders/android/src/main/java/dev/mend/reminders/ReminderSlot.java \
  modules/mend-reminders/android/src/main/java/dev/mend/reminders/ReminderHistory.java \
  modules/mend-reminders/android/src/main/java/dev/mend/reminders/ReminderGroup.java \
  modules/mend-reminders/android/src/main/java/dev/mend/reminders/ReminderRecovery.java \
  modules/mend-reminders/android/src/main/java/dev/mend/reminders/ReminderIndex.java \
  modules/mend-reminders/android/src/main/java/dev/mend/reminders/ReminderCategory.java \
  modules/mend-reminders/android/src/main/java/dev/mend/reminders/ReminderSnapshotFormat.java \
  scripts/tests/ReminderCategoryTest.java \
  scripts/tests/ReminderGateTest.java
java -cp "$temporary_directory" ReminderGateTest
java -cp "$temporary_directory" dev.mend.reminders.ReminderCategoryTest
PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s scripts/tests -p 'test_*.py'
