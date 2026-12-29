const assert = require("node:assert/strict");
const path = require("node:path");
const button = (page, name) => page.getByRole("button", { name, exact: true });
const row = (page, name) =>
  page.getByRole("button", {
    name: new RegExp("^" + name + ","),
  });
const heading = (page, name) =>
  page.getByRole("heading", { name, exact: true });

async function checkReminderDestinations(page, origin, output) {
  for (const [width, height, scale] of [
    [390, 844, 1],
    [320, 640, 1.4],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto(
      `${origin}/?screen=reminderDestination&group=mixed&scale=${scale}`,
    );
    await heading(page, "Reminders").waitFor();
    await row(page, "After work").click();
    await heading(page, "My capacity now").last().waitFor();
    if (output)
      await page.screenshot({
        path: path.join(
          output,
          `evidence-reminder-tap-capacity-${width}-${scale}.png`,
        ),
      });
    await button(page, "Skip").click();
    await heading(page, "Reminders").waitFor();
    await row(page, "Fictional reminder plan").click();
    await heading(page, "Fictional reminder plan").waitFor();
    await button(page, "Back").click();
    await heading(page, "Reminders").waitFor();

    await page.goto(
      `${origin}/?screen=reminderDestination&group=transition&scale=${scale}`,
    );
    await button(page, "Low").click();
    await page.getByText("Capacity saved to today’s journal.").waitFor();
    await button(page, "Undo last capacity entry").click();

    await page.goto(
      `${origin}/?screen=reminderDestination&group=stale&scale=${scale}`,
    );
    await row(page, "After work").click();
    await page
      .getByText("This reminder is no longer available.")
      .first()
      .waitFor();
    assert.equal(await row(page, "After work").count(), 0);
    assert.equal(await row(page, "Fictional reminder plan").count(), 0);
  }
  console.log(
    "PASS protected destination groups, revalidation, capacity skip, log and undo at both text sizes",
  );
}
module.exports = { checkReminderDestinations };
