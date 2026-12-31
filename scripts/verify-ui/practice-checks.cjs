const assert = require("node:assert/strict");
const path = require("node:path");
const practices = require("../../docs/content/PRACTICES.json");

const button = (page, name) => page.getByRole("button", { name, exact: true });
const input = (page, name) => page.getByRole("textbox", { name, exact: true });
const heading = (page, name) =>
  page.getByRole("heading", { name, exact: true });

async function scrollPosition(locator) {
  return locator.evaluate((element) => {
    let parent = element.parentElement;
    while (
      parent &&
      !/(auto|scroll)/.test(getComputedStyle(parent).overflowY)
    ) {
      parent = parent.parentElement;
    }
    if (!parent) throw new Error("Practice list scroll container not found");
    return parent.scrollTop;
  });
}

async function screenshot(page, output, name) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve)),
    );
  });
  await page.screenshot({ path: path.join(output, name) });
}

async function checkPracticeFirst(page, origin, output) {
  const sizes = [
    { width: 390, height: 844, scale: 1, suffix: "390-1" },
    { width: 320, height: 640, scale: 1.4, suffix: "320-1.4" },
  ];

  for (const size of sizes) {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.goto(`${origin}/?screen=practices&scale=${size.scale}`);
    await heading(page, "My practices").waitFor();
    await button(page, "Browse all practices").waitFor();
    await screenshot(page, output, `practice-my-${size.suffix}.png`);
    await button(page, "Browse all practices").click();
    await heading(page, "Browse practices").waitFor();
    await button(page, "Back").click();
    await heading(page, "My practices").waitFor();
    if (size.scale === 1.4) {
      const manage = button(page, "Manage Check my calendar first");
      await manage.scrollIntoViewIfNeeded();
      await manage.click();
      await heading(page, "Manage Check my calendar first").waitFor();
      await button(page, "Change practice").waitFor();
      await button(page, "Remove from practicing").waitFor();
      await button(page, "Close").click();
      await page.waitForFunction(
        (label) => document.activeElement?.getAttribute("aria-label") === label,
        "Manage Check my calendar first",
      );
    }

    await page.goto(`${origin}/?screen=discover&scale=${size.scale}`);
    await heading(page, "Find a practice").waitFor();
    await button(page, "Browse all practices").waitFor();
    await screenshot(page, output, `practice-find-${size.suffix}.png`);
    await button(page, "Browse all practices").click();
    await heading(page, "Browse practices").waitFor();
    await button(page, "Back").click();
    await heading(page, "Find a practice").waitFor();

    await page.goto(`${origin}/?screen=catalog&scale=${size.scale}`);
    await heading(page, "Browse practices").waitFor();
    await input(page, "Search practices").waitFor();
    assert.equal(
      await page
        .getByText(`${practices.length} practices`, { exact: true })
        .count(),
      1,
      "The default count includes each eligible practice once",
    );
    const first = button(page, practices[0].label);
    await first.waitFor();
    const box = await first.boundingBox();
    assert.ok(
      box && box.y >= 0 && box.y + box.height <= size.height,
      `First catalog result is visible at ${size.width}×${size.height} and ${size.scale}× text`,
    );
    await screenshot(page, output, `practice-catalog-${size.suffix}.png`);
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${origin}/?screen=catalog`);
  await heading(page, "Browse practices").waitFor();
  const allTopics = button(page, "Choose topic, current: All topics");
  await allTopics.click();
  await heading(page, "Choose a topic").waitFor();
  await button(page, "Close").click();
  await page.waitForFunction(
    (label) => document.activeElement?.getAttribute("aria-label") === label,
    "Choose topic, current: All topics",
  );
  await allTopics.click();
  await button(page, "Communicate better").click();
  await page.waitForFunction(
    (label) => document.activeElement?.getAttribute("aria-label") === label,
    "Choose topic, current: Communicate better",
  );
  const communication = practices.filter((practice) =>
    practice.discoveryGroups.includes("communication"),
  );
  assert.equal(
    await page
      .getByText(`${communication.length} practices`, { exact: true })
      .count(),
    1,
  );
  await input(page, "Search practices").fill("e");
  const matches = communication.filter((practice) =>
    practice.label.toLocaleLowerCase().includes("e"),
  );
  assert.equal(
    await page
      .getByText(`${matches.length} practices`, { exact: true })
      .count(),
    1,
    "Topic and title search counts are combined",
  );
  const target = button(page, matches[8].label);
  await target.scrollIntoViewIfNeeded();
  const before = await scrollPosition(target);
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  });
  await target.click();
  await heading(page, "Practice details").waitFor();
  await button(page, "Back").click();
  await heading(page, "Browse practices").waitFor();
  assert.equal(await input(page, "Search practices").inputValue(), "e");
  await button(page, "Choose topic, current: Communicate better").waitFor();
  const returnedTarget = button(page, matches[8].label);
  await returnedTarget.waitFor();
  const after = await scrollPosition(returnedTarget);
  assert.ok(
    Math.abs(after - before) < 60,
    `Returning from details keeps catalog scroll: ${before} -> ${after}`,
  );

  await input(page, "Search practices").fill("no-title-matches");
  await page.getByText("0 practices", { exact: true }).waitFor();
  await page
    .getByText("No practices match these filters.", { exact: true })
    .waitFor();
  await button(page, "Clear search").waitFor();
  await button(page, "Clear topic").click();
  await button(page, "Choose topic, current: All topics").waitFor();

  const contactPractice = practices.find(
    (practice) => practice.scope === "connection",
  );
  const privatePractice = practices.find(
    (practice) => practice.scope === "private",
  );
  for (const query of ["pause=contact", "pause=full", "rest=1", "stale=1"]) {
    await page.goto(`${origin}/?screen=catalog&${query}`);
    await heading(page, "Browse practices").waitFor();
    assert.equal(await button(page, contactPractice.label).count(), 0);
    await button(page, privatePractice.label).waitFor();
    assert.equal(
      await page
        .getByText(privatePractice.todayReminder, { exact: true })
        .count(),
      0,
      `${query} does not expose a bundled cue`,
    );
  }

  console.log(
    "PASS practice-first My practices, Find a practice, catalog filters, safety, and detail return",
  );
}

module.exports = { checkPracticeFirst };
