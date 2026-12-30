const assert = require("node:assert/strict");
const path = require("node:path");

const button = (page, name) => page.getByRole("button", { name, exact: true });
const heading = (page, name) =>
  page.getByRole("heading", { name, exact: true });
const appearance = (control) =>
  control.evaluate((element) => {
    const card = getComputedStyle(element);
    const label = getComputedStyle(element.firstElementChild || element);
    return {
      background: card.backgroundColor,
      border: card.borderTopColor,
      borderWidth: card.borderTopWidth,
      font: label.fontFamily,
    };
  });

async function checkChoiceBounds(page, labels) {
  for (const label of labels) {
    const bounds = await button(page, label).evaluate((element) => {
      const card = element.getBoundingClientRect();
      const text = element.firstElementChild.getBoundingClientRect();
      return {
        top: text.top - card.top,
        bottom: card.bottom - text.bottom,
        left: text.left - card.left,
        right: card.right - text.right,
      };
    });
    assert.ok(
      Object.values(bounds).every((inset) => inset >= 0),
      `${label} text extends beyond its card: ${JSON.stringify(bounds)}`,
    );
  }
}

async function checkOnboarding(page, origin, output) {
  for (const [width, height, scale] of [
    [390, 844, 1],
    [320, 640, 1.4],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto(`${origin}/?screen=setupFind&scale=${scale}`);
    await heading(page, "Find a practice").waitFor();
    await checkChoiceBounds(page, [
      "Rebuild trust",
      "Feel more connected",
      "Communicate better",
      "Become more consistent",
      "Be a better teammate",
      "Strengthen our relationship",
    ]);
    const trust = button(page, "Rebuild trust");
    const unselected = await appearance(trust);
    await trust.click();
    await button(page, "Feel more connected").click();
    const selected = await appearance(trust);
    assert.notEqual(selected.background, unselected.background);
    assert.notEqual(selected.border, unselected.border);
    assert.notEqual(selected.borderWidth, unselected.borderWidth);
    assert.notEqual(selected.font, unselected.font);
    if (output) {
      await heading(page, "Find a practice").scrollIntoViewIfNeeded();
      await page.screenshot({
        path: path.join(output, `evidence-setup-find-${width}-${scale}.png`),
      });
    }
    await button(page, "Continue").click();
    await heading(page, "A situation to consider").waitFor();
    await checkChoiceBounds(page, [
      "I say yes before checking how a plan affects us.",
      "I go quiet when work gets tiring.",
      "I start solving things before I listen.",
      "I forget things I promised to do.",
      "One of us carries most of the planning.",
    ]);
    const invitation = button(
      page,
      "I say yes before checking how a plan affects us.",
    );
    const unselectedSituation = await appearance(invitation);
    await invitation.click();
    await checkChoiceBounds(page, [
      "I say yes before checking how a plan affects us.",
    ]);
    const selectedSituation = await appearance(invitation);
    assert.notEqual(
      selectedSituation.background,
      unselectedSituation.background,
    );
    assert.notEqual(selectedSituation.border, unselectedSituation.border);
    if (output) {
      await heading(page, "A situation to consider").scrollIntoViewIfNeeded();
      await page.screenshot({
        path: path.join(
          output,
          `evidence-setup-situation-${width}-${scale}.png`,
        ),
      });
    }
    await button(page, "Back").click();
    assert.deepEqual(await appearance(trust), selected);
    await button(page, "Continue").click();
    assert.deepEqual(await appearance(invitation), selectedSituation);
    await button(page, "See suggestions").click();
    await heading(page, "Practices to try").waitFor();
    await heading(page, "Check in before I say yes").waitFor();
    if (output) {
      await heading(page, "Practices to try").scrollIntoViewIfNeeded();
      await page.screenshot({
        path: path.join(
          output,
          `evidence-setup-suggestions-${width}-${scale}.png`,
        ),
      });
    }
    await button(page, "View practice").click();
    await heading(page, "Practice details").waitFor();
    await button(page, "Back").click();
    await heading(page, "Practices to try").waitFor();
    await button(page, "Browse all practices").click();
    await heading(page, "Browse practices").waitFor();
    // Browser navigation retains the previous setup screens just as the native stack does.
    await page
      .getByRole("textbox", { name: "Search practices" })
      .fill("calendar");
    await button(page, "Check my calendar first").click();
    await heading(page, "Practice details").waitFor();
    await button(page, "Back").click();
    assert.equal(
      await page
        .getByRole("textbox", { name: "Search practices" })
        .inputValue(),
      "calendar",
    );

    await page.goto(`${origin}/?screen=setupFind&scale=${scale}`);
    await button(page, "Continue").click();
    await button(page, "See suggestions").click();
    await heading(page, "Practices to try").waitFor();
    await button(page, "Browse all practices").click();
    await heading(page, "Browse practices").waitFor();

    await page.goto(`${origin}/?screen=setupFind&scale=${scale}`);
    await button(page, "Rebuild trust").click();
    await button(page, "Continue").click();
    await button(page, "Skip to Today").click();
    await heading(page, "Today").waitFor();
  }
  console.log(
    "PASS optional setup, selection, Back, preview, browse, empty results and skip at both sizes",
  );
}

module.exports = { checkOnboarding };
