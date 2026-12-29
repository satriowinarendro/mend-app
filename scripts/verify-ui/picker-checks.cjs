const assert = require("node:assert/strict");
const path = require("node:path");

async function choose(page, label, mode, value, cancel = false) {
  await page.getByRole("button", { name: label, exact: true }).click();
  const title = mode === "date" ? "Choose a date" : "Choose a due time";
  const dialog = page.getByRole("dialog", { name: title });
  await dialog.waitFor();
  await dialog.getByLabel(title).fill(value);
  await dialog
    .getByRole("button", { name: cancel ? "Cancel" : `Confirm ${mode}` })
    .click();
  await dialog.waitFor({ state: "hidden" });
}
const choosePlanDate = (page, value, cancel = false, label = "Date") =>
  choose(page, label, "date", value, cancel);
const choosePlanTime = (page, value, cancel = false) =>
  choose(page, "Due time (optional)", "time", value, cancel);

async function checkPlanPickers(page, origin, output) {
  for (const [width, height, scale] of [
    [390, 844, 1],
    [320, 640, 1.4],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto(`${origin}/?screen=planEditor&scale=${scale}`);
    await page.getByRole("button", { name: "Date", exact: true }).click();
    if (output)
      await page.screenshot({
        path: path.join(output, `evidence-plan-date-${width}-${scale}.png`),
      });
    await page
      .getByRole("dialog", { name: "Choose a date" })
      .getByRole("button", { name: "Cancel", exact: true })
      .click();
    await choosePlanDate(page, "2027-01-02", true);
    await page
      .getByRole("button", { name: "Due time (optional)", exact: true })
      .click();
    const timeDialog = page.getByRole("dialog", { name: "Choose a due time" });
    await timeDialog.getByLabel("Choose a due time").fill("00:15");
    if (output)
      await page.screenshot({
        path: path.join(output, `evidence-plan-time-${width}-${scale}.png`),
      });
    await timeDialog.getByRole("button", { name: "Cancel" }).click();
    assert.equal(
      await page.getByRole("button", { name: "Set to Anytime" }).count(),
      0,
    );
    await choosePlanDate(page, "2027-01-02");
    await choosePlanTime(page, "00:15");
    await page.getByRole("button", { name: "Reminder", exact: true }).click();
    await page.getByRole("radio", { name: "30 minutes before" }).click();
    await page.getByText(/Reminder: Fri, Jan 1, 2027, 11:45 PM/).waitFor();
    await page.getByRole("button", { name: "Set to Anytime" }).click();
    await page
      .getByText("Removing the date or due time will remove the reminder.")
      .waitFor();
    const dated = page.getByRole("switch", { name: "Set a date" });
    assert.equal(
      await page.getByRole("button", { name: "Date", exact: true }).count(),
      1,
    );
    assert.equal(
      await page
        .getByRole("button", { name: "Due time (optional)", exact: true })
        .count(),
      1,
    );
    await dated.getByText("Set a date", { exact: true }).click();
    await page.getByText("Undated plans appear in Later.").waitFor();
    assert.equal(
      await page.getByRole("button", { name: "Date", exact: true }).count(),
      0,
    );
    assert.equal(
      await page
        .getByRole("button", { name: "Due time (optional)", exact: true })
        .count(),
      0,
    );
  }
  console.log(
    "PASS date and time confirmation, cancellation, midnight preview, Anytime and Later",
  );
}

module.exports = { choosePlanDate, choosePlanTime, checkPlanPickers };
