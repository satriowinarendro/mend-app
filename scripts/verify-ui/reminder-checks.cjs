const assert = require("node:assert/strict");
const path = require("node:path");
const { choosePlanTime } = require("./picker-checks.cjs");

const button = (page, name) => page.getByRole("button", { name, exact: true });
const radio = (page, name) => page.getByRole("radio", { name, exact: true });
const input = (page, name) => page.getByRole("textbox", { name, exact: true });

async function capture(page, output, heading, filename) {
  await page
    .getByRole("heading", { name: heading, exact: true })
    .scrollIntoViewIfNeeded();
  await page.waitForTimeout(450);
  await page.screenshot({ path: path.join(output, filename) });
}

async function checkReminders(page, origin, output) {
  for (const [width, height, scale] of [
    [390, 844, 1],
    [320, 640, 1.4],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto(`${origin}/?screen=planEditor&scale=${scale}`);
    await button(page, "Reminder").click();
    await radio(page, "At due time").waitFor();
    assert.equal(await radio(page, "At due time").isDisabled(), true);
    await button(page, "Close").click();
    await choosePlanTime(page, "00:15");
    await button(page, "Reminder").click();
    await radio(page, "30 minutes before").waitFor();
    await capture(
      page,
      output,
      "Plan reminder",
      `evidence-reminder-picker-${width}-${scale}.png`,
    );
    await radio(page, "30 minutes before").click();
    await page.getByText(/Reminder: Mon, Dec 21, 2026, 11:45 PM/).waitFor();
    await button(page, "Reminder").click();
    assert.equal(
      await radio(page, "30 minutes before").getAttribute("aria-checked"),
      "true",
    );
    await radio(page, "Custom").click();
    await input(page, "Amount").fill("53");
    await radio(page, "Weeks").click();
    await button(page, "Use custom reminder").click();
    await page.getByText("Enter a whole number within 52 weeks.").waitFor();
    await button(page, "Back to reminders").click();
    await button(page, "Close").click();
    await page.getByText(/Reminder: Mon, Dec 21, 2026, 11:45 PM/).waitFor();
    await button(page, "Reminder").click();
    await radio(page, "Custom").click();
    await input(page, "Amount").fill("2");
    await radio(page, "Days").click();
    await capture(
      page,
      output,
      "Custom reminder",
      `evidence-reminder-custom-${width}-${scale}.png`,
    );
    await button(page, "Use custom reminder").click();
    await page.getByText(/Reminder: Sun, Dec 20, 2026, 12:15 AM/).waitFor();
    await button(page, "Reminder").click();
    await radio(page, "No reminder").click();
    assert.equal(await page.getByText(/^Reminder:/).count(), 0);
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(origin + "/?screen=plans&scale=1");
  await button(page, "Plan something").click();
  await input(page, "Plan title").fill("Reminder route example");
  await choosePlanTime(page, "00:15");
  await button(page, "Reminder").click();
  await radio(page, "15 minutes before").click();
  await button(page, "Save plan").click();
  await page.getByRole("button", { name: /Reminder route example/ }).click();
  await button(page, "Move").click();
  await choosePlanTime(page, "00:20");
  await button(page, "Save move").click();
  await page.getByRole("button", { name: /Reminder route example/ }).click();
  await page
    .getByText(/Reminder preference: Tue, Dec 22, 2026, 12:05 AM/)
    .waitFor();
  await button(page, "Edit").click();
  await button(page, "Reminder").click();
  await radio(page, "No reminder").click();
  await button(page, "Save plan").click();
  await page.getByRole("heading", { name: "Reminder route example" }).waitFor();
  assert.equal(await page.getByText(/^Reminder preference:/).count(), 0);
  await button(page, "Back").click();
  console.log(
    "PASS reminder presets, custom validation, cancel, removal, rollover, move and edit at both text sizes",
  );
}

module.exports = { checkReminders };
