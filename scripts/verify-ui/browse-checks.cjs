const assert = require("node:assert/strict");
const path = require("node:path");
const { choosePlanDate, choosePlanTime } = require("./picker-checks.cjs");

const button = (page, name) => page.getByRole("button", { name, exact: true });
const input = (page, name) => page.getByRole("textbox", { name, exact: true });
const toggle = (page, name) => page.getByRole("switch", { name, exact: true });
const heading = (page, name) =>
  page.getByRole("heading", { name, exact: true });

async function screenshot(page, output, name) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve)),
    );
  });
  await page.screenshot({ path: path.join(output, name) });
}

async function scrollPosition(locator) {
  return locator.evaluate((element) => {
    let parent = element.parentElement;
    while (
      parent &&
      !/(auto|scroll)/.test(getComputedStyle(parent).overflowY)
    ) {
      parent = parent.parentElement;
    }
    if (!parent) throw new Error("Notes scroll container not found");
    return parent.scrollTop;
  });
}

async function checkBrowse(page, origin, output) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(origin + "/?screen=notes&evidence=1&seeded=1");
  await heading(page, "Notes").waitFor();
  await heading(page, "Pinned").waitFor();
  await input(page, "Search notes").waitFor();
  await button(page, "Journal").waitFor();
  await page.getByText("December 2026", { exact: true }).waitFor();
  assert.equal(await page.getByText("26 notes", { exact: true }).count(), 1);
  assert.equal(await page.getByPlaceholder("Search 500 notes").count(), 1);
  await screenshot(page, output, "evidence-notes-browse.png");

  await page.getByRole("button", { name: /View all 8/ }).click();
  await button(page, "Pinned").waitFor();
  await button(page, "All").click();

  await input(page, "Search notes").fill("dinner");
  await heading(page, "18 matches").waitFor();
  await button(page, "Show 15 more matches").waitFor();
  // Blur the input for the reference capture. The populated field stays active.
  await heading(page, "18 matches").click();
  await screenshot(page, output, "evidence-notes-search.png");

  await button(page, "Pinned").click();
  await heading(page, "0 matches").waitFor();
  await button(page, "Pinned").click();
  await heading(page, "18 matches").waitFor();
  await button(page, "Has a plan").click();
  await heading(page, "0 matches").waitFor();
  await button(page, "Has a plan").click();
  await heading(page, "18 matches").waitFor();

  await button(page, "Filter").click();
  await input(page, "From date").fill("2026-10-01");
  await input(page, "Through date").fill("2026-10-31");
  await input(page, "Filter by tag").fill("Preference");
  await button(page, "Apply filters").click();
  await heading(page, "2 matches").waitFor();
  assert.equal(await input(page, "Search notes").inputValue(), "dinner");
  await page.getByRole("button", { name: /After a long workday/ }).click();
  await heading(page, "After a long workday").waitFor();
  await button(page, "2 matches").waitFor();
  await toggle(page, "Pin this note").waitFor();
  await page
    .getByText("Pin first, then choose “Show on Today”.", { exact: true })
    .waitFor();
  await screenshot(page, output, "evidence-note-detail.png");
  await button(page, "2 matches").click();
  await heading(page, "2 matches").waitFor();
  assert.equal(await input(page, "Search notes").inputValue(), "dinner");
  await heading(page, "2 matches").click();
  await screenshot(page, output, "evidence-notes-filtered.png");

  // Pinning is opt-in, and the Today setting remains separate.
  await page.getByRole("button", { name: /After a long workday/ }).click();
  await toggle(page, "Pin this note").click();
  await toggle(page, "Show on Today").waitFor();
  await toggle(page, "Show on Today").click();
  await toggle(page, "Pin this note").click();
  await toggle(page, "Show on Today").waitFor({ state: "hidden" });
  await page
    .getByText("Pin first, then choose “Show on Today”.", { exact: true })
    .waitFor();

  await button(page, "Link to a plan").click();
  await button(page, "Cancel").click();
  await button(page, "Link to a plan").click();
  await button(page, "Ask about the appointment").click();
  await heading(page, "Linked plans").waitFor();
  await button(page, "Unlink").click();
  await heading(page, "Linked plans").waitFor({ state: "hidden" });

  await button(page, "Plan from this note").click();
  await input(page, "Plan title").waitFor();
  await page
    .getByText("Linked to a note · The original text stays private.", {
      exact: true,
    })
    .waitFor();
  assert.equal(await input(page, "Plan title").inputValue(), "");
  await input(page, "Plan title").fill("Check the dinner plan");
  await button(page, "Cancel").click();
  await button(page, "Discard changes").click();
  await button(page, "Plan from this note").click();
  await input(page, "Plan title").fill("Check the dinner plan");
  await choosePlanDate(page, "2026-12-24");
  await choosePlanTime(page, "18:45");
  await button(page, "Save plan").click();
  await heading(page, "Linked plans").waitFor();
  await button(page, "Check the dinner plan").waitFor();
  await button(page, "Unlink").click();
  await heading(page, "Linked plans").waitFor({ state: "hidden" });
  await button(page, "2 matches").click();
  await heading(page, "2 matches").waitFor();
  await button(page, "Search archived notes").click();
  assert.equal(
    await input(page, "Search archived notes").inputValue(),
    "dinner",
  );
  await page.getByRole("button", { name: /An archived detail/ }).click();
  await button(page, "Restore note").click();
  await heading(page, "An archived detail").waitFor();
  await button(page, "1 match").click();
  await button(page, "‹ All notes").click();
  assert.equal(await input(page, "Search notes").inputValue(), "dinner");
  await button(page, "Clear").click();

  await input(page, "Search notes").fill("detail");
  await button(page, "Show 30 more matches").waitFor();
  await button(page, "Show 30 more matches").click();
  const target = page
    .getByRole("button", { name: /A detail to remember/ })
    .nth(7);
  await target.scrollIntoViewIfNeeded();
  const before = await scrollPosition(target);
  await target.click();
  await page.getByRole("button", { name: /^\d+ matches?$/ }).waitFor();
  await page.getByRole("button", { name: /^\d+ matches?$/ }).click();
  await target.waitFor();
  const after = await scrollPosition(target);
  assert.ok(
    Math.abs(after - before) < 60,
    `Return should preserve scroll: ${before} -> ${after}`,
  );
  assert.equal(await input(page, "Search notes").inputValue(), "detail");
  await button(page, "Clear search").click();
  await button(page, "Journal").click();
  await button(page, "Today’s journal").click();
  await button(page, "Quick check-in").waitFor();
  await button(page, "Back").click();
  await button(page, "All").click();

  // Capture requires the explicit Add action from the shared tab bar.
  await button(page, "Add").click();
  await button(page, "Save a note").click();
  await input(page, "Note").fill("Synthetic capture for browse verification");
  await button(page, "Save note").click();
  await input(page, "Search notes").fill(
    "Synthetic capture for browse verification",
  );
  await heading(page, "1 match").waitFor();
  await page
    .getByRole("button", { name: /Synthetic capture for browse verification/ })
    .click();
  await button(page, "Archive note").click();
  await page
    .getByRole("alertdialog", { name: "Archive note?" })
    .getByRole("button", { name: "Archive" })
    .click();
  await button(page, "Restore note").waitFor();

  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(origin + "/?screen=notes&evidence=1&seeded=1&scale=1.4");
  await heading(page, "Notes").waitFor();
  await button(page, "Journal").waitFor();
  await screenshot(page, output, "evidence-notes-large-text.png");
  await button(page, "Journal").scrollIntoViewIfNeeded();
  const box = await button(page, "Journal").boundingBox();
  assert.ok(
    box &&
      box.width >= 48 &&
      box.height >= 48 &&
      box.x >= 0 &&
      box.x + box.width <= 321,
    "Journal remains reachable with enlarged text",
  );
  await button(page, "Journal").click();
  await button(page, "Today’s journal").waitFor();
  console.log(
    "PASS Notes browse, search, filters, archive, journal, capture, pin, plan links and return scroll",
  );
}

module.exports = { checkBrowse };
