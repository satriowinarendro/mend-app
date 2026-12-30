const assert = require("node:assert/strict");
const path = require("node:path");

const button = (page, name) => page.getByRole("button", { name, exact: true });
const heading = (page, name) =>
  page.getByRole("heading", { name, exact: true });

async function startMain(page, origin, scale) {
  await page.goto(`${origin}/?screen=setupFind&scale=${scale}`);
  await button(page, "Continue").click();
  await button(page, "See suggestions").click();
  await button(page, "Browse all practices").click();
  await page
    .getByRole("textbox", { name: "Search practices" })
    .fill("calendar");
  await button(page, "Check my calendar first").click();
  await button(page, "Start this practice").click();
  await heading(page, "Finish setup").waitFor();
  await heading(page, "Check my calendar first").waitFor();
}

async function checkDailyUse(page, origin, output) {
  for (const [width, height, scale] of [
    [390, 844, 1],
    [320, 640, 1.4],
  ]) {
    await page.setViewportSize({ width, height });
    await startMain(page, origin, scale);
    await button(page, "Set check-in reminder").waitFor();
    await button(page, "Set a capacity reminder").waitFor();
    await button(page, "Continue to Today").scrollIntoViewIfNeeded();
    await button(page, "Continue to Today").click();
    await heading(page, "Today").waitFor();
    await button(page, "Set check-in reminder").waitFor();

    await startMain(page, origin, scale);
    if (output)
      await page.screenshot({
        path: path.join(output, `evidence-finish-setup-${width}-${scale}.png`),
      });
    await button(page, "Add another practice").click();
    await page
      .getByRole("textbox", { name: "Search practices" })
      .fill("Ask before giving advice");
    await button(page, "Ask before giving advice").click();
    await button(page, "Start this practice").click();
    await heading(page, "Finish setup").waitFor();
    await heading(page, "Check my calendar first").waitFor();
    await page.getByText("Ask before giving advice", { exact: true }).waitFor();
    await button(page, "Set check-in reminder").click();
    await heading(page, "Check-in reminder").waitFor();
    await button(page, "Choose time").click();
    const time = page.getByRole("textbox", { name: "Choose a due time" });
    await time.fill("09:30");
    await button(page, "Confirm time").click();
    await button(page, "Turn on daily reminder").click();
    await page.getByText("Daily reminder scheduled.").waitFor();
    await button(page, "Close").click();
    await button(page, /^Edit check-in reminder/).waitFor();
    await button(page, "Continue to Today").click();
    await heading(page, "Today").waitFor();
    await button(page, /^Daily reminder · 9:30\s*AM/).waitFor();
    await button(page, "Quick check-in").scrollIntoViewIfNeeded();
    if (output)
      await page.screenshot({
        path: path.join(output, `evidence-today-card-${width}-${scale}.png`),
      });
    await button(page, "Quick check-in").click();
    await heading(page, "Quick check-in").waitFor();
    if (output)
      await page.screenshot({
        path: path.join(output, `evidence-today-quick-${width}-${scale}.png`),
      });
    await button(page, "Close").click();
    await button(page, "Back").click();
    await button(page, "Quick check-in").click();
    await heading(page, "Quick check-in").waitFor();
    await button(page, "Close").click();
    await button(page, "Back").click();
    await button(page, "Set a capacity reminder").click();
    await heading(page, "Capacity reminders").waitFor();

    await page.goto(
      `${origin}/?screen=reminderDestination&group=daily&scale=${scale}`,
    );
    await heading(page, "Quick check-in").waitFor();
    await button(page, "Close").click();
    await page.goto(
      `${origin}/?screen=reminderDestination&group=daily-mixed&scale=${scale}`,
    );
    await button(page, /^Daily check-in, Quick check-in/).click();
    await heading(page, "Quick check-in").waitFor();
    if (output)
      await page.screenshot({
        path: path.join(
          output,
          `evidence-reminder-quick-${width}-${scale}.png`,
        ),
      });
    await button(page, "Close").click();
    await button(page, "Back").click();
    await page.goto(
      `${origin}/?screen=reminderDestination&group=daily-stale&scale=${scale}`,
    );
    await button(page, /^Daily check-in, Quick check-in/).click();
    await heading(page, "Today").waitFor();

    await page.goto(`${origin}/?screen=busy&scale=${scale}`);
    await button(page, "Quick check-in").waitFor();
    await button(page, "Set check-in reminder").waitFor();
    await button(page, "Quick check-in").scrollIntoViewIfNeeded();
    if (output)
      await page.screenshot({
        path: path.join(
          output,
          `evidence-compact-practice-${width}-${scale}.png`,
        ),
      });

    await page.goto(`${origin}/?screen=today&scale=${scale}&denied=1`);
    await button(page, "Set check-in reminder").click();
    await button(page, "Turn on daily reminder").click();
    await page
      .getByText("The reminder is saved. Delivery needs attention.")
      .waitFor();
    assert.equal(await button(page, "Review reminder access").count(), 1);
    await button(page, "Turn off reminder").click();
    await button(page, "Set check-in reminder").waitFor();
  }
  console.log(
    "PASS daily setup, shared reminder, denial, Today cards and repeated check-in at both sizes",
  );
}
module.exports = { checkDailyUse };
