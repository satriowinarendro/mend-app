const assert = require("node:assert/strict");
const path = require("node:path");

const button = (page, name) => page.getByRole("button", { name, exact: true });
const input = (page, name) => page.getByRole("textbox", { name, exact: true });

async function singleWriter(page) {
  const writer = input(page, "Journal writing");
  await writer.waitFor();
  assert.equal(await writer.count(), 1, "Only one journal textbox is mounted");
  const paper = page.getByTestId("journal-writing-surface");
  assert.equal(await paper.count(), 1, "One continuous writing surface");
  assert.equal(
    await paper.getByRole("textbox", { name: "Journal writing" }).count(),
    1,
    "The active textbox belongs to the writing surface",
  );
  return writer;
}

async function findPassage(page, text) {
  const writer = await singleWriter(page);
  if ((await writer.inputValue()) === text) return writer;
  const passages = page.getByRole("button", {
    name: /^Edit journal passage \d+$/,
  });
  const labels = await passages.evaluateAll((elements) =>
    elements.map((element) => element.getAttribute("aria-label")),
  );
  for (const label of labels) {
    await button(page, label).click();
    const active = await singleWriter(page);
    if ((await active.inputValue()) === text) return active;
  }
  assert.fail("Could not find journal passage: " + text);
}

async function assertOrder(locators) {
  for (let index = 1; index < locators.length; index++) {
    const previous = await locators[index - 1].elementHandle();
    assert.ok(
      await locators[index].evaluate(
        (current, earlier) =>
          Boolean(
            earlier.compareDocumentPosition(current) &
            Node.DOCUMENT_POSITION_FOLLOWING,
          ),
        previous,
      ),
      "Journal passages and answers remain in order",
    );
    await previous.dispose();
  }
}

async function checkMenuCursor(page, opener = "Help me write") {
  const writer = await singleWriter(page);
  await writer.evaluate((element) => {
    element.focus();
    element.setSelectionRange(2, 9);
    element.dispatchEvent(new Event("select", { bubbles: true }));
  });
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
  const value = await writer.inputValue();
  await button(page, opener).click();
  await button(page, "Close").click();
  await page.waitForFunction(
    () => {
      const active = document.activeElement;
      return (
        active?.getAttribute("aria-label") === "Journal writing" &&
        active.selectionStart === 2 &&
        active.selectionEnd === 9
      );
    },
    undefined,
    { timeout: 5000 },
  );
  assert.equal(
    await writer.inputValue(),
    value,
    "Menu dismissal preserves text and selection",
  );
}

async function checkWritingLayout(page) {
  await assertOrder([
    page.getByRole("heading", { name: "Today’s journal" }),
    page.getByTestId("journal-writing-tools"),
    page.getByTestId("journal-writing-surface"),
    page.getByRole("heading", { name: "My capacity" }),
  ]);
  assert.equal(
    await button(page, "Done").count(),
    0,
    "Today uses Back to leave",
  );
  assert.equal(await page.getByText("Next steps", { exact: true }).count(), 0);
  const quick = await button(page, "Quick check-in").boundingBox();
  const write = await button(page, "Help me write").boundingBox();
  assert.ok(
    quick && write && quick.height >= 48 && write.height >= 48,
    "Writing tools have 48 dp targets",
  );
  const scale = await page.evaluate(() =>
    Number(new URLSearchParams(location.search).get("scale") || 1),
  );
  assert.ok(
    scale > 1
      ? write.y > quick.y + quick.height - 1
      : Math.abs(write.y - quick.y) < 1,
    "Writing tools reflow with enlarged text",
  );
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
  await checkWritingLayout(page);
  await screenshot(page, output, "evidence-journal-blank.png");
  const blankPaper = page.getByTestId("journal-writing-surface");
  const paperBox = await blankPaper.boundingBox();
  assert.ok(paperBox, "The blank journal paper is visible");
  await page.mouse.click(paperBox.x + 20, paperBox.y + paperBox.height - 20);
  await page.waitForFunction(
    () =>
      document.activeElement?.getAttribute("aria-label") === "Journal writing",
  );
  await button(page, "Back").click();
  await button(page, "Today’s journal").click();
  await page.getByText("Nothing saved yet", { exact: true }).waitFor();
  assert.equal(await (await singleWriter(page)).inputValue(), "");
  await (await singleWriter(page)).fill("I checked the time.");
  await button(page, "Back").click();
  await page.getByRole("tab", { name: "Notes", exact: true }).click();
  await button(page, "Journal").click();
  await button(page, "Today’s journal").click();
  await button(page, "Quick check-in").waitFor();
  assert.equal(
    await (await singleWriter(page)).inputValue(),
    "I checked the time.",
  );
  await (await singleWriter(page)).fill("I checked the time before replying.");
  await page.getByText("Saved", { exact: true }).waitFor();
  if (await button(page, "Dismiss suggestion").isVisible()) {
    await button(page, "Dismiss suggestion").click();
  }
  await checkMenuCursor(page);
  await checkMenuCursor(page, "Journal actions");
  await button(page, "Journal actions").click();
  await button(page, "Create a plan").waitFor();
  await button(page, "Find a practice").waitFor();
  await screenshot(page, output, "evidence-journal-actions.png");
  await button(page, "Close").click();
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
  await button(page, "Edit writing question").click();
  await input(page, "Edit writing question").waitFor();
  await button(page, "Remove question").click();
  await button(page, "Confirm removal").click();
  await findPassage(page, "I checked the time before replying.");

  await button(page, "Quick check-in").click();
  await button(
    page,
    /Check in before I say yes.*Main practice.*Check in/,
  ).click();
  await page.getByRole("radio", { name: "It varied today" }).click();
  await button(page, "Save answer").click();
  const decisionEdit = button(
    page,
    "Edit answer for Check in before I say yes",
  );
  await decisionEdit.waitFor();
  await decisionEdit.click();
  await page.getByRole("radio", { name: "Before I agreed" }).click();
  await button(page, "Save updated answer").click();
  await page.getByText("Before I agreed", { exact: true }).waitFor();
  if (await button(page, "Keep writing").isVisible()) {
    await button(page, "Keep writing").click();
  }
  await (await singleWriter(page)).fill("We decided Thursday works better.");
  await page.getByText("Saved", { exact: true }).waitFor();
  await button(page, "Quick check-in").click();
  await button(
    page,
    /Ask before giving advice.*Also practicing.*Check in/,
  ).click();
  await page.getByRole("radio", { name: "I checked first" }).click();
  await button(page, "Save answer").click();
  await page.getByText("I checked first", { exact: true }).waitFor();
  await page
    .getByRole("heading", { name: "Today’s journal" })
    .evaluate((element) => element.scrollIntoView({ block: "start" }));
  await singleWriter(page);
  const paper = page.getByTestId("journal-writing-surface");
  await paper.getByText("Before I agreed", { exact: true }).waitFor();
  await paper.getByText("I checked first", { exact: true }).waitFor();
  await paper
    .getByText("We decided Thursday works better.", { exact: true })
    .waitFor();
  await assertOrder([
    paper.getByText("I checked the time before replying.", { exact: true }),
    paper.getByText("Before I agreed", { exact: true }),
    paper.getByText("We decided Thursday works better.", { exact: true }),
    paper.getByText("I checked first", { exact: true }),
  ]);
  await screenshot(page, output, "evidence-journal-populated.png");
  await screenshot(page, output, "evidence-journal-unified.png");

  const earlier = await findPassage(
    page,
    "I checked the time before replying.",
  );
  await earlier.fill("I checked the calendar before replying.");
  await page.getByText("Saved", { exact: true }).waitFor();
  await findPassage(page, "We decided Thursday works better.");
  await findPassage(page, "I checked the calendar before replying.");
  await decisionEdit.click();
  await button(page, "Remove answer").click();
  await button(page, "Cancel removal").click();
  await button(page, "Remove answer").click();
  await button(page, "Confirm removal").click();
  await findPassage(page, "We decided Thursday works better.");
  await findPassage(page, "I checked the calendar before replying.");
  await page.getByText("I checked first", { exact: true }).waitFor();

  await button(page, "Help me write").click();
  await button(page, "Add to journal").click();
  await (await singleWriter(page)).fill("A response under the question.");
  await page.getByText("Saved", { exact: true }).waitFor();
  await button(page, "Edit writing question").click();
  await button(page, "Remove question").click();
  await button(page, "Confirm removal").click();
  await findPassage(page, "A response under the question.");
  await findPassage(page, "We decided Thursday works better.");
  await findPassage(page, "I checked the calendar before replying.");
  await page.getByText("I checked first", { exact: true }).waitFor();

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
  await button(page, "Edit writing question").first().waitFor();
  await button(page, "Help me write").click();
  await button(page, "Close").click();
  await button(page, "Back").click();
  await button(page, "Today’s journal").waitFor();
  await page.getByRole("tab", { name: "Today", exact: true }).click();
  await button(page, "Today’s journal").click();
  await findPassage(page, "I checked the calendar before replying.");
  await button(page, "Back").click();

  await page.goto(origin + "/?screen=today&evidence=1&journal=1&seeded=1");
  await button(page, "Today’s journal").click();
  await button(page, "Previous day").click();
  await page
    .getByText("An earlier synthetic entry.", { exact: true })
    .waitFor();
  await screenshot(page, output, "evidence-journal-earlier.png");
  await button(page, "Edit").click();
  await (await singleWriter(page)).fill("An earlier synthetic entry, revised.");
  await button(page, "Done").click();
  await page
    .getByText("An earlier synthetic entry, revised.", { exact: true })
    .waitFor();
  await button(page, "Next day").click();
  if (await button(page, "Keep writing").isVisible()) {
    await button(page, "Keep writing").click();
  }
  await (await singleWriter(page)).fill("Later synthetic writing.");
  await page.getByText("Saved", { exact: true }).waitFor();
  await button(page, "Edit time marker").click();
  await input(page, "Edit time marker").fill("2:30 PM");
  await button(page, "Remove time marker").click();
  await button(page, "Confirm removal").click();
  await findPassage(page, "Later synthetic writing.");
  await button(page, "Back").click();

  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(origin + "/?screen=today&evidence=1&journal=1&scale=1.4");
  await button(page, "Today’s journal").click();
  const narrowWriter = await singleWriter(page);
  await checkWritingLayout(page);
  const before = await narrowWriter.boundingBox();
  await narrowWriter.fill(
    Array(12).fill("I wrote down the time before replying.").join("\n\n"),
  );
  await page.waitForFunction((height) => {
    const writer = document.querySelector('[aria-label="Journal writing"]');
    return writer && writer.getBoundingClientRect().height > height + 35;
  }, before.height);
  const grown = await narrowWriter.boundingBox();
  await narrowWriter.fill(
    "I wrote down the time before replying.\n\nWe can talk about Thursday after the appointment.",
  );
  await page.waitForFunction((height) => {
    const writer = document.querySelector('[aria-label="Journal writing"]');
    return writer && writer.getBoundingClientRect().height < height - 35;
  }, grown.height);
  await page.getByText("Saved", { exact: true }).waitFor();
  await assertViewportFits(page);
  await button(page, "Quick check-in").click();
  await button(
    page,
    /Check in before I say yes.*Main practice.*Check in/,
  ).click();
  await page.getByRole("radio", { name: "Before I agreed" }).click();
  await button(page, "Save answer").click();
  await page.getByText("Before I agreed", { exact: true }).waitFor();
  await page.getByRole("heading", { name: "Today’s journal" }).click();
  await singleWriter(page);
  await assertViewportFits(page);
  await screenshot(page, output, "evidence-journal-unified-large-text.png");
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
  await button(page, "Back").click();

  await page.goto(
    origin + "/?screen=today&evidence=1&journal=1&scale=1.4&fail=1",
  );
  await button(page, "Today’s journal").click();
  await (await singleWriter(page)).fill("Keep this draft after failure.");
  await button(page, "Review save").click();
  await page.getByText("Could not save", { exact: true }).waitFor();
  await button(page, "Retry").click();
  assert.equal(
    await (await singleWriter(page)).inputValue(),
    "Keep this draft after failure.",
  );
  await button(page, "Back").click();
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
  await button(page, "Back").click();
}

module.exports = { checkJournal, screenshot, button, input };
