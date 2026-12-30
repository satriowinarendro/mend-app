const assert = require("node:assert/strict");
const path = require("node:path");
const { choosePlanTime } = require("./picker-checks.cjs");

const button = (page, name) => page.getByRole("button", { name, exact: true });
const heading = (page, name) =>
  page.getByRole("heading", { name, exact: true });

async function capture(page, output, name, title) {
  if (!output) return;
  await title.scrollIntoViewIfNeeded();
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      document
        .getAnimations()
        .filter(
          (animation) => animation.effect?.getTiming().iterations !== Infinity,
        )
        .map((animation) => animation.finished.catch(() => {})),
    );
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve)),
    );
  });
  await page.screenshot({ path: path.join(output, name) });
}

// Measure the actual content edge, including padding on either the sheet or
// its scroll content. Browser adapters have zero system insets.
async function checkGutter(anchor, width, expected, label) {
  await anchor.waitFor();
  const edges = await anchor.evaluate((element) => {
    let scroll = element.parentElement;
    while (scroll && !/auto|scroll/.test(getComputedStyle(scroll).overflowY))
      scroll = scroll.parentElement;
    if (!scroll || !scroll.firstElementChild) return null;
    const content = scroll.firstElementChild;
    const rect = content.getBoundingClientRect();
    const style = getComputedStyle(content);
    return {
      left: rect.left + parseFloat(style.paddingLeft || "0"),
      right: innerWidth - rect.right + parseFloat(style.paddingRight || "0"),
    };
  });
  assert.ok(edges, label + " has a scroll viewport");
  assert.ok(
    Math.abs(edges.left - expected) <= 1 &&
      Math.abs(edges.right - expected) <= 1 &&
      width - edges.left - edges.right > 0,
    label + " content gutters: " + JSON.stringify(edges),
  );
}

async function checkSheetGutters(page, origin, output) {
  for (const [width, height, scale] of [
    [390, 844, 1],
    [320, 640, 1.4],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto(`${origin}/?screen=today&evidence=1&scale=${scale}`);
    await button(page, "Set check-in reminder").click();
    await checkGutter(
      heading(page, "Check-in reminder"),
      width,
      24,
      "Daily editor",
    );
    await capture(
      page,
      output,
      `evidence-daily-sheet-${width}-${scale}.png`,
      heading(page, "Check-in reminder"),
    );
    await button(page, "Choose time").click();
    const time = page.getByRole("textbox", { name: "Choose a due time" });
    await time.fill("09:30");
    await button(page, "Confirm time").click();
    await button(page, "Turn on daily reminder").scrollIntoViewIfNeeded();
    await button(page, "Turn on daily reminder").click();
    await page.getByText("Daily reminder scheduled.").waitFor();
    await button(page, "Close").scrollIntoViewIfNeeded();
    await button(page, "Close").click();

    await page.goto(`${origin}/?screen=plans&evidence=1&scale=${scale}`);
    await button(page, "Settings").click();
    await page.getByRole("button", { name: /^Capacity reminders,/ }).click();
    await button(page, "Add reminder").click();
    await checkGutter(
      heading(page, "Add reminder"),
      width,
      24,
      "Transition editor",
    );
    const label = page.getByRole("textbox", { name: "Label", exact: true });
    await label.fill("After work");
    await button(page, "Time").click();
    await page
      .getByRole("textbox", { name: "Choose a due time" })
      .fill("18:30");
    await button(page, "Confirm time").click();
    await page.getByRole("radio", { name: "Weekdays" }).click();
    await capture(
      page,
      output,
      `evidence-transition-gutter-${width}-${scale}.png`,
      heading(page, "Add reminder"),
    );
    await button(page, "Save reminder").scrollIntoViewIfNeeded();
    await button(page, "Save reminder").click();
    await page.getByRole("button", { name: /^After work,/ }).waitFor();
    await button(page, "Add reminder").click();
    await button(page, "Close").scrollIntoViewIfNeeded();
    await button(page, "Close").click();

    await page.goto(
      `${origin}/?screen=today&evidence=1&capacity=seeded&scale=${scale}`,
    );
    await button(page, "Today’s journal").click();
    await button(page, "Log now").click();
    await checkGutter(
      heading(page, "My capacity now"),
      width,
      width <= 359 ? 16 : 24,
      "Capacity sheet",
    );
    await capture(
      page,
      output,
      `evidence-capacity-gutter-${width}-${scale}.png`,
      heading(page, "My capacity now"),
    );
    await button(page, "Close").click();
    await button(page, "View list").click();
    await button(page, "8:20 am · Enough").click();
    await button(page, "Edit this moment").click();
    await button(page, "Add a thought").click();
    await checkGutter(
      heading(page, "Add a thought"),
      width,
      width <= 359 ? 16 : 24,
      "Capacity thought editor",
    );
    await capture(
      page,
      output,
      `evidence-capacity-thought-gutter-${width}-${scale}.png`,
      heading(page, "Add a thought"),
    );
    const thought = page.getByRole("textbox", {
      name: "Write in your journal",
    });
    await thought.fill("A synthetic thought for the scrolling check.");
    assert.equal(
      await thought.evaluate((element) => document.activeElement === element),
      true,
    );
    // Reduce the browser viewport to exercise scrolling with less space.
    // Native keyboard behavior still needs an installed-device check.
    await page.setViewportSize({ width, height: Math.round(height * 0.6) });
    await button(page, "Save to journal").scrollIntoViewIfNeeded();
    await button(page, "Save to journal").click();
    await thought.waitFor({ state: "hidden" });
    await page.setViewportSize({ width, height });
    await button(page, "Log now").click();
    await button(page, "Close").scrollIntoViewIfNeeded();
    await button(page, "Close").click();

    await page.goto(`${origin}/?screen=planEditor&scale=${scale}`);
    await button(page, "Link to a practice").click();
    await checkGutter(
      heading(page, "Link to a practice"),
      width,
      16,
      "Plan practice selector",
    );
    await button(page, "Close").click();
    await choosePlanTime(page, "00:15");
    await button(page, "Reminder").click();
    await checkGutter(
      heading(page, "Plan reminder"),
      width,
      16,
      "Plan reminder",
    );
    await page.getByRole("radio", { name: "Custom" }).click();
    await checkGutter(
      heading(page, "Custom reminder"),
      width,
      16,
      "Custom reminder",
    );
    await page.getByRole("textbox", { name: "Amount" }).fill("2");
    await button(page, "Use custom reminder").scrollIntoViewIfNeeded();
    await button(page, "Use custom reminder").click();

    await page.goto(
      `${origin}/?screen=today&evidence=1&review=1&scale=${scale}`,
    );
    await button(page, "Review my week").click();
    await page
      .getByRole("button", { name: /^Practice, Check in before I say yes/ })
      .click();
    await checkGutter(heading(page, "Practice"), width, 16, "Review selector");
    await button(page, "Close practice list").click();
  }
  console.log("PASS sheet gutters, scrolling, input and actions at both sizes");
}

module.exports = { checkSheetGutters };
