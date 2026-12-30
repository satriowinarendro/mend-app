const assert = require("node:assert/strict");
const path = require("node:path");

const button = (page, name) => page.getByRole("button", { name, exact: true });
const heading = (page, name) =>
  page.getByRole("heading", { name, exact: true });
const moment = (page, time, level, index, count) =>
  button(page, `${time} · ${level}, entry ${index} of ${count}`);

async function capture(page, output, name, target) {
  if (target) {
    await target.evaluate((element) => {
      for (
        let parent = element.parentElement;
        parent;
        parent = parent.parentElement
      ) {
        parent.scrollTop = 0;
      }
    });
  }
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve)),
    );
  });
  await page.screenshot({ path: path.join(output, name) });
}

async function checkPicker(page, columns = 4) {
  const levels = ["Plenty", "Enough", "Low", "Drained"];
  const tiles = await Promise.all(
    levels.map((level) => button(page, level).elementHandle()),
  );
  await page.waitForFunction(
    ({ tiles, columns }) => {
      if (tiles.some((tile) => !tile)) return false;
      const boxes = tiles.map((tile) => tile.getBoundingClientRect());
      return boxes.every((box, index) => {
        const rowStart = Math.floor(index / columns) * columns;
        return (
          Math.abs(box.top - boxes[rowStart].top) < 1 &&
          (index === rowStart || box.left > boxes[index - 1].left) &&
          (rowStart === 0 || box.top > boxes[0].top)
        );
      });
    },
    { tiles, columns },
  );
  await Promise.all(tiles.map((tile) => tile.dispose()));
  for (const level of levels) {
    const tile = button(page, level);
    await tile.waitFor();
    assert.equal(await tile.getAttribute("aria-pressed"), null);
    assert.equal(await tile.getAttribute("aria-selected"), null);
    const box = await tile.boundingBox();
    assert.ok(box && box.width >= 48 && box.height >= 48, level + " target");
    const bounds = await tile.evaluate((element, text) => {
      const label = [...element.querySelectorAll("*")].find(
        (child) => child.textContent === text,
      );
      if (!label) return null;
      const range = document.createRange();
      range.selectNodeContents(label);
      const tile = element.getBoundingClientRect();
      return [...range.getClientRects()].map((rect) => ({
        left: rect.left - tile.left,
        right: tile.right - rect.right,
        top: rect.top - tile.top,
        bottom: tile.bottom - rect.bottom,
      }));
    }, level);
    assert.ok(
      bounds &&
        bounds.length &&
        bounds.every((rect) =>
          Object.values(rect).every((value) => value >= -1),
        ),
      level + " label must fit inside its tile",
    );
    assert.equal(
      bounds.length,
      1,
      level + " should remain on one line at 140% text",
    );
    assert.equal(
      await tile.locator("img").count(),
      1,
      level + " water artwork",
    );
  }
}

async function checkCapacity(page, origin, output) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(origin + "/?screen=busy&evidence=1&capacity=seeded");
  await checkPicker(page);
  await button(page, "Add a thought").waitFor();
  await capture(
    page,
    output,
    "evidence-capacity-today.png",
    heading(page, "Today"),
  );

  await page.goto(origin + "/?screen=busy&evidence=1");
  await checkPicker(page);
  const cue = page.getByText("Ask before making a shared plan.", {
    exact: true,
  });
  await cue.waitFor();
  await page.keyboard.press("Tab");
  await button(page, "Low").focus();
  await page.waitForFunction(() =>
    document.activeElement?.matches(":focus-visible"),
  );
  const low = await button(page, "Low").elementHandle();
  await page.waitForFunction(
    (element) =>
      [...element.querySelectorAll("*")].some(
        (child) => getComputedStyle(child).borderTopWidth === "3px",
      ),
    low,
  );
  await button(page, "Low").click();
  await page.waitForFunction(
    (element) =>
      ![...element.querySelectorAll("*")].some(
        (child) => getComputedStyle(child).borderTopWidth === "3px",
      ),
    low,
  );
  await low.dispose();
  // Capture the pointer flow from a fresh fixture after testing keyboard focus.
  await page.goto(origin + "/?screen=busy&evidence=1");
  await cue.waitFor();
  const plans = page.getByRole("button", {
    name: /^Open plan$|Prep tomorrow/,
  });
  const title = heading(page, "Ask about the appointment");
  await title.waitFor();
  const before = await plans.allTextContents();
  assert.equal(before.length, 2, "Both due plans are present");
  const titleBox = await title.boundingBox();
  const secondBox = await button(page, /Prep tomorrow/).boundingBox();
  assert.ok(
    titleBox && secondBox && titleBox.y < secondBox.y,
    "The featured plan precedes the second plan",
  );
  const tileBefore = await button(page, "Low").boundingBox();
  await button(page, "Low").click();
  await button(page, "Add a thought").waitFor();
  const undo = button(page, "Undo last capacity entry");
  await undo.waitFor();
  const toastBox = await undo.boundingBox();
  const primaryBefore = await button(page, "Open plan").boundingBox();
  assert.ok(
    toastBox && toastBox.y >= 0 && toastBox.y + toastBox.height <= 844,
    "Undo stays on screen",
  );
  assert.deepEqual(
    await button(page, "Low").boundingBox(),
    tileBefore,
    "Toast does not move picker",
  );
  assert.ok(
    primaryBefore &&
      (toastBox.y >= primaryBefore.y + primaryBefore.height ||
        toastBox.y + toastBox.height <= primaryBefore.y),
    "Toast does not cover the primary plan action",
  );
  await capture(page, output, "evidence-capacity-undo.png");
  await undo.waitFor({ state: "hidden", timeout: 7000 });
  assert.deepEqual(
    await button(page, "Open plan").boundingBox(),
    primaryBefore,
    "Toast does not move plan actions",
  );
  await button(page, "Low").click();
  await button(page, "Undo last capacity entry").click();
  await button(page, "Undo last capacity entry").waitFor({ state: "hidden" });
  await cue.waitFor();
  assert.deepEqual(
    await plans.allTextContents(),
    before,
    "Logging preserves plan order",
  );
  await button(page, "Add a thought").click();
  const thought = page.getByRole("textbox", { name: "Write in your journal" });
  await thought.fill("Work is still on my mind.");
  await button(page, "Save to journal").click();
  await thought.waitFor({ state: "hidden" });
  await button(page, "Pause reminders").click();
  await heading(page, "Pause reminders").waitFor();
  await button(page, "Pause contact suggestions").click();
  await button(page, "Pause until I resume").click();
  await button(page, "End contact pause").waitFor();
  await button(page, "Done").click();
  await button(page, "Drained").click();
  await button(page, "Undo last capacity entry").waitFor();
  assert.equal(await cue.count(), 0, "Logging does not end a contact pause");
  await button(page, "Pause reminders").click();
  await button(page, "End contact pause").waitFor();
  await button(page, "Done").click();

  await page.goto(origin + "/?screen=today&evidence=1&capacity=seeded");
  await button(page, "Today’s journal").click();
  await moment(page, "8:20 am", "Enough", 1, 1).waitFor();
  await capture(
    page,
    output,
    "evidence-capacity-single.png",
    heading(page, "Today’s journal"),
  );
  const single = await moment(page, "8:20 am", "Enough", 1, 1).boundingBox();
  const viewport = await page
    .getByTestId("capacity-chart-viewport")
    .boundingBox();
  assert.ok(single && viewport);
  assert.ok(
    Math.abs(single.x + single.width / 2 - viewport.x - viewport.width / 2) < 2,
    "Single dot centered",
  );
  await button(page, "Log now").click();
  await heading(page, "My capacity now").waitFor();
  await checkPicker(page);
  await button(page, "Enough").click();
  await button(page, "Undo last capacity entry").waitFor();
  await button(page, "Undo last capacity entry").click();
  await button(page, "Undo last capacity entry").waitFor({ state: "hidden" });
  await moment(page, "8:20 am", "Enough", 1, 1).waitFor();
  await button(page, "Previous day").click();
  const early = moment(page, "8:20 am", "Enough", 1, 4);
  const late1 = moment(page, "6:05 pm", "Low", 3, 4);
  const late2 = moment(page, "6:06 pm", "Drained", 4, 4);
  await early.waitFor();
  await late2.waitFor();
  const boxes = await Promise.all([
    early.boundingBox(),
    moment(page, "12:30 pm", "Low", 2, 4).boundingBox(),
    late1.boundingBox(),
    late2.boundingBox(),
  ]);
  assert.ok(boxes.every(Boolean));
  const centers = boxes.map((box) => box.x + box.width / 2);
  const gaps = centers.slice(1).map((center, i) => center - centers[i]);
  assert.ok(
    gaps.every((gap) => Math.abs(gap - gaps[0]) < 2),
    "Columns equally spaced",
  );
  assert.equal(
    await button(page, "Log now").count(),
    0,
    "Past days cannot log",
  );
  await capture(
    page,
    output,
    "evidence-capacity-multiple.png",
    heading(page, "Daily journal"),
  );
  await late1.click();
  await heading(page, "6:05 pm · Low").waitFor();
  await button(page, "Edit this moment").click();
  await button(page, "Plenty").click();
  await moment(page, "6:05 pm", "Plenty", 3, 4).waitFor();
  await button(page, "View list").click();
  await heading(page, "My capacity").last().waitFor();
  await button(page, "6:06 pm · Drained").click();
  await button(page, "Edit this moment").click();
  await button(page, "Remove this moment").click();
  await moment(page, "6:05 pm", "Plenty", 3, 3).waitFor();
  await button(page, "Previous day").click();
  await moment(page, "2:20 pm", "Low", 7, 7).waitFor();
  await button(page, "View list").click();
  const listRows = page.getByRole("button", {
    name: /^\d+:\d+ (am|pm) · (Plenty|Enough|Low|Drained)$/,
  });
  assert.equal(await listRows.count(), 7);
  await button(page, "Close").click();
  await button(page, "Previous day").click();
  await page
    .getByText("20 entries · Scroll sideways or view list", { exact: true })
    .waitFor();
  await moment(page, "3:45 pm", "Drained", 20, 20).waitFor();
  const scroll = page.getByTestId("capacity-chart-viewport");
  const scroller = await scroll.evaluateHandle((element) =>
    [...element.querySelectorAll("*")].find(
      (child) =>
        child.scrollWidth > child.clientWidth + 2 &&
        /auto|scroll/.test(getComputedStyle(child).overflowX),
    ),
  );
  const left = await scroller.evaluate((element) => element?.scrollLeft ?? 0);
  assert.ok(left > 0, "Crowded chart opens at newest entries");
  await scroller.evaluate((element) => {
    element.scrollLeft = 0;
  });
  await moment(page, "6:15 am", "Plenty", 1, 20).waitFor();
  await button(page, "View list").click();
  assert.equal(await listRows.count(), 20);
  await listRows.first().scrollIntoViewIfNeeded();
  await listRows.last().scrollIntoViewIfNeeded();
  await button(page, "Close").click();
  await button(page, "Next day").click();
  await button(page, "Next day").click();
  await button(page, "Next day").click();
  await moment(page, "8:20 am", "Enough", 1, 1).waitFor();

  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(origin + "/?screen=today&evidence=1&scale=1.4");
  await checkPicker(page, 2);
  await capture(
    page,
    output,
    "evidence-capacity-today-large-text.png",
    heading(page, "Today"),
  );
  await button(page, "Today’s journal").click();
  await button(page, "Log now").click();
  await heading(page, "My capacity now").waitFor();
  await checkPicker(page, 2);
  await capture(
    page,
    output,
    "evidence-capacity-large-text.png",
    heading(page, "My capacity now"),
  );
  await button(page, "Skip").click();

  await page.goto(
    origin + "/?screen=today&evidence=1&capacity=seeded&scale=1.4",
  );
  await button(page, "Today’s journal").click();
  await moment(page, "8:20 am", "Enough", 1, 1).waitFor();
  await button(page, "Previous day").click();
  await moment(page, "6:06 pm", "Drained", 4, 4).waitFor();
  await button(page, "Previous day").click();
  await moment(page, "2:20 pm", "Low", 7, 7).waitFor();
  await button(page, "Previous day").click();
  await moment(page, "3:45 pm", "Drained", 20, 20).waitFor();
  await button(page, "View list").click();
  assert.equal(
    await listRows.count(),
    20,
    "All entries remain available at large text",
  );
  await listRows.last().scrollIntoViewIfNeeded();
  await button(page, "Close").click();

  await page.goto(origin + "/?screen=today&evidence=1&seeded=1&scale=1.4");
  await button(page, "Today’s journal").click();
  await button(page, "Log now").waitFor();
  assert.equal(
    await button(page, /^.*entry \d+ of \d+$/).count(),
    0,
    "Empty today has no plot",
  );
  await button(page, "Previous day").click();
  assert.equal(
    await heading(page, "My capacity").count(),
    0,
    "Empty past day hides capacity",
  );
  assert.equal(await button(page, "Log now").count(), 0);

  await page.goto(
    origin + "/?screen=today&evidence=1&failCapacityRead=1&failCapacity=1",
  );
  await page
    .getByText("Capacity could not be loaded.", { exact: true })
    .waitFor();
  await button(page, "Retry").click();
  await button(page, "Low").click();
  await page.getByText(/change could not be saved/).waitFor();
  await button(page, "Retry").click();
  await button(page, "Add a thought").waitFor();
  console.log(
    "PASS capacity picker, repeated logs, Undo, thought, pause, charts, history, scrolling and retry",
  );
}

module.exports = { checkCapacity };
