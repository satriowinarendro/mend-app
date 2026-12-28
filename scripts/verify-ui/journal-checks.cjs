const assert = require("node:assert/strict");
const path = require("node:path");

const button = (page, name) => page.getByRole("button", { name, exact: true });
const input = (page, name) => page.getByRole("textbox", { name, exact: true });

async function screenshot(page, output, name) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve)),
    );
  });
  await page.screenshot({ path: path.join(output, name) });
}

async function assertViewportFits(page) {
  const result = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const overflow = [...document.querySelectorAll("*")].filter((element) => {
      const rect = element.getBoundingClientRect();
      return rect.width > 0 && (rect.left < -1 || rect.right > width + 1);
    });
    return {
      document: document.documentElement.scrollWidth > width,
      elements: overflow.slice(0, 4).map((element) => element.tagName),
    };
  });
  assert.equal(
    result.document,
    false,
    "Journal document must fit the viewport",
  );
  assert.deepEqual(
    result.elements,
    [],
    "Journal controls must fit the viewport",
  );
}

// Screens use real source components and an isolated, in-memory journal store.
async function checkJournal(page, origin, output) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(origin + "/?screen=today&evidence=1&journal=1");
  await button(page, "Today’s journal").click();
  await button(page, "Quick check-in").waitFor();
  await screenshot(page, output, "evidence-journal-blank.png");
  await button(page, "Done").click();
  await button(page, "Today’s journal").click();
  await page.getByText("Nothing saved yet", { exact: true }).waitFor();
  assert.equal(await input(page, "Journal writing").inputValue(), "");
  await input(page, "Journal writing").fill("I checked the time.");
  await button(page, "Done").click();
  await button(page, "Notes").click();
  await button(page, "Journal").click();
  await button(page, "Today’s journal").click();
  await button(page, "Quick check-in").waitFor();
  assert.equal(
    await input(page, "Journal writing").first().inputValue(),
    "I checked the time.",
  );
  await input(page, "Journal writing").fill(
    "I checked the time before replying.",
  );
  await page.getByText("Saved", { exact: true }).waitFor();
  if (await button(page, "Dismiss suggestion").isVisible()) {
    await button(page, "Dismiss suggestion").click();
  }
  await button(page, "Help me write").click();
  await screenshot(page, output, "evidence-journal-write-preview.png");
  await button(page, "Another").click();
  await button(page, "Browse questions").click();
  const writingSearch = input(page, "Search writing questions");
  await writingSearch.fill("no matching question in this fixture");
  await page.getByText("No matching questions.").waitFor();
  await button(page, "Clear search").click();
  await button(page, "Decisions & teamwork").click();
  const prompt =
    "If I asked for my partner’s view, what was I still willing to change?";
  await button(page, prompt).click();
  await page.getByText("Preview question", { exact: true }).waitFor();
  await button(page, "Back").click();
  await button(page, prompt).click();
  await button(page, "Add to journal").click();
  await input(page, "Edit writing question").waitFor();
  await button(page, "Remove question").click();
  await button(page, "Confirm removal").click();
  assert.equal(
    await input(page, "Journal writing").first().inputValue(),
    "I checked the time before replying.",
  );

  await button(page, "Quick check-in").click();
  await button(
    page,
    /Main practice.*Check in before I say yes.*Check in/,
  ).click();
  await page.getByRole("radio", { name: "It varied today" }).click();
  await button(page, "Save answer").click();
  await button(page, "Edit answer").waitFor();
  await button(page, "Edit answer").click();
  await page.getByRole("radio", { name: "Before I agreed" }).click();
  await button(page, "Save updated answer").click();
  await page.getByText("Before I agreed", { exact: true }).waitFor();
  await page
    .getByRole("heading", { name: "Today’s journal" })
    .evaluate((element) => element.scrollIntoView({ block: "start" }));
  assert.equal(
    await input(page, "Journal writing").first().inputValue(),
    "I checked the time before replying.",
  );
  await screenshot(page, output, "evidence-journal-populated.png");
  await button(page, "Edit answer").click();
  await button(page, "Remove answer").click();
  await button(page, "Cancel removal").click();
  await button(page, "Remove answer").click();
  await button(page, "Confirm removal").click();
  assert.equal(
    await input(page, "Journal writing").first().inputValue(),
    "I checked the time before replying.",
  );
  await button(page, "Help me write").click();
  await button(page, "Guided writing").click();
  for (const name of [
    "A good moment",
    "A difficult moment",
    "A mistake I made",
    "Something I appreciate",
    "Something I want to change",
  ]) {
    await button(page, name).click();
    await page.getByRole("checkbox").first().waitFor();
    await button(page, "Back").click();
  }
  await button(page, "A good moment").click();
  await page.getByRole("checkbox", { name: "What made it feel good?" }).click();
  await button(page, "Add selected questions").click();
  await input(page, "Edit writing question").first().waitFor();
  await button(page, "Help me write").click();
  await button(page, "Close").click();

  await button(page, "Done").click();
  await button(page, "Today’s journal").waitFor();
  await button(page, "Today").click();
  await button(page, "Today’s journal").click();
  assert.equal(
    await input(page, "Journal writing").first().inputValue(),
    "I checked the time before replying.",
  );
  await button(page, "Done").click();

  await page.goto(origin + "/?screen=today&evidence=1&journal=1&seeded=1");
  await button(page, "Today’s journal").click();
  await button(page, "Previous day").click();
  await page
    .getByText("An earlier synthetic entry.", { exact: true })
    .waitFor();
  await screenshot(page, output, "evidence-journal-earlier.png");
  await button(page, "Edit").click();
  await input(page, "Journal writing")
    .first()
    .fill("An earlier synthetic entry, revised.");
  await button(page, "Done").click();
  await page
    .getByText("An earlier synthetic entry, revised.", { exact: true })
    .waitFor();
  await button(page, "Next day").click();
  await input(page, "Journal writing").last().fill("Later synthetic writing.");
  await input(page, "Edit time marker").waitFor();
  await input(page, "Edit time marker").fill("2:30 PM");
  await button(page, "Remove time marker").click();
  await button(page, "Confirm removal").click();
  assert.equal(
    await input(page, "Journal writing").last().inputValue(),
    "Later synthetic writing.",
  );
  await button(page, "Done").click();

  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(origin + "/?screen=today&evidence=1&journal=1&scale=1.4");
  await button(page, "Today’s journal").click();
  await button(page, "Help me write").click();
  await button(page, "Guided writing").click();
  await button(page, "A good moment").click();
  await page.getByRole("checkbox").first().waitFor();
  await assertViewportFits(page);
  await screenshot(page, output, "evidence-journal-narrow.png");
  const add = button(page, "Add selected questions");
  await add.scrollIntoViewIfNeeded();
  const box = await add.boundingBox();
  assert.ok(
    box && box.width >= 48 && box.height >= 48 && box.y + box.height <= 641,
    "Template action is reachable at enlarged text",
  );
  await button(page, "Back").click();
  await button(page, "Back").click();
  await button(page, "Close").click();
  await button(page, "Done").click();

  await page.goto(
    origin + "/?screen=today&evidence=1&journal=1&scale=1.4&fail=1",
  );
  await button(page, "Today’s journal").click();
  await input(page, "Journal writing").fill("Keep this draft after failure.");
  await button(page, "Review save").click();
  await page.getByText("Could not save", { exact: true }).waitFor();
  await button(page, "Retry").click();
  await input(page, "Journal writing").waitFor();
  assert.equal(
    await input(page, "Journal writing").inputValue(),
    "Keep this draft after failure.",
  );
  await button(page, "Done").click();
  await button(page, "Today’s journal").waitFor();

  await page.goto(
    origin + "/?screen=today&evidence=1&journal=1&scale=1.4&pause=contact",
  );
  await button(page, "Today’s journal").click();
  await button(page, "Help me write").click();
  await page.getByText("What’s on my mind?", { exact: true }).waitFor();
  await button(page, "Close").click();
  await button(page, "Quick check-in").click();
  await input(page, "Search practice labels and questions").waitFor();
  await input(page, "Search practice labels and questions").fill(
    "Check in before I say yes",
  );
  await page.getByText("No matching practices.").waitFor();
  await button(page, "Close").click();
  await button(page, "Done").click();
}

module.exports = { checkJournal, screenshot, button, input };
