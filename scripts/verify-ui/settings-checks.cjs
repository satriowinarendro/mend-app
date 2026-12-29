const assert = require("node:assert/strict");
const path = require("node:path");
const button = (page, name) => page.getByRole("button", { name, exact: true });
const row = (page, name) =>
  page.getByRole("button", {
    name: new RegExp("^" + name + ","),
  });

async function checkSettings(page, origin, output) {
  for (const [width, height, scale] of [
    [390, 844, 1],
    [320, 640, 1.4],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto(`${origin}/?screen=plans&evidence=1&scale=${scale}`);
    await button(page, "Help").waitFor();
    await button(page, "Settings").click();
    await page.getByText("Permission needed", { exact: true }).waitFor();
    await row(page, "Transition reminders").click();
    await page.getByText("No reminders set.", { exact: true }).waitFor();
    if (output)
      await page.screenshot({
        path: path.join(
          output,
          `evidence-transitions-empty-${width}-${scale}.png`,
        ),
      });
    await button(page, "Add reminder").click();
    await page.getByRole("heading", { name: "Add reminder" }).waitFor();
    await button(page, "Save reminder").click();
    await page
      .getByText("Enter a label, choose a time and select repeat days.")
      .waitFor();
    await page.getByLabel("Label", { exact: true }).fill("After work");
    await button(page, "Time").click();
    let picker = page.getByRole("dialog", { name: "Choose a due time" });
    await picker.getByLabel("Choose a due time").fill("18:30");
    await picker.getByRole("button", { name: "Confirm time" }).click();
    await page.getByRole("radio", { name: "Weekdays" }).click();
    await page.getByRole("switch", { name: "Enabled" }).click();
    if (output)
      await page.screenshot({
        path: path.join(
          output,
          `evidence-transition-editor-${width}-${scale}.png`,
        ),
      });
    await button(page, "Save reminder").click();
    await row(page, "After work").waitFor();
    await page.getByText(/6:30 PM · Weekdays · Scheduled/).waitFor();
    await row(page, "After work").click();
    await page.getByLabel("Label", { exact: true }).fill("Evening");
    await button(page, "Close").click();
    await button(page, "Keep editing").click();
    await button(page, "Save reminder").click();
    await row(page, "Evening").waitFor();
    await button(page, "Back").click();
    await page
      .getByText("1 enabled · Check capacity", { exact: true })
      .waitFor();
    await page.getByText("Allowed", { exact: true }).waitFor();
    await page.getByText(/Repeating reminders checked through/).waitFor();
    await row(page, "Transition reminders").click();
    await row(page, "Evening").click();
    await button(page, "Remove reminder").click();
    await button(page, "Confirm removal").click();
    await page.getByText("No reminders set.", { exact: true }).waitFor();
    await button(page, "Back").click();
    await page.getByText("Off · No reminders set", { exact: true }).waitFor();
    await button(page, "Back").click();
    await button(page, "Help").waitFor();
    assert.equal(await button(page, "Add").count(), 1);
  }
  console.log(
    "PASS settings, transition creation, validation, editing, discard and removal at both text sizes",
  );
}

module.exports = { checkSettings };
