const assert = require("node:assert/strict");
const path = require("node:path");
const button = (page, name) =>
  page.getByRole("button", { name, exact: typeof name === "string" });
async function shot(page, output, name) {
  if (output) await page.screenshot({ path: path.join(output, name + ".png") });
}
async function checkPlanLinks(page, origin) {
  await page.goto(origin + "/?screen=plans&evidence=1&scale=1");
  await button(page, "Add").click();
  await button(page, "Plan something").click();
  await page
    .getByRole("textbox", { name: "Plan title" })
    .fill("Review my calendar");
  await button(page, "Link to a practice").click();
  await page.getByRole("radio", { name: "None", checked: true }).waitFor();
  await page.getByRole("radio", { name: "Check my calendar first" }).click();
  await button(page, "Save plan").click();
  await button(page, /Review my calendar/).click();
  await page
    .getByText("Linked practice: Check my calendar first", { exact: true })
    .waitFor();
  await button(page, "Edit").click();
  await button(page, "Link to a practice").click();
  await page
    .getByRole("radio", { name: "Check my calendar first", checked: true })
    .waitFor();
  await page.getByRole("radio", { name: "None" }).click();
  await button(page, "Save plan").click();
  await page.getByText("Linked practice: None", { exact: true }).waitFor();

  await page.goto(origin + "/?screen=planEditor&pause=contact&scale=1");
  await button(page, "Link to a practice").click();
  await page.getByRole("radio", { name: "Check my calendar first" }).waitFor();
  assert.equal(
    await page
      .getByRole("radio", { name: "Check in before I say yes" })
      .count(),
    0,
  );
}
async function checkReview(page, origin, output) {
  for (const [width, height, scale] of [
    [390, 844, 1],
    [320, 640, 1.4],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto(
      origin + "/?screen=today&evidence=1&review=1&scale=" + scale,
    );
    await button(page, "Review my week").click();
    await page.getByRole("heading", { name: "My week", exact: true }).waitFor();
    await page.getByText("3 days with answers", { exact: true }).waitFor();
    await page.getByRole("heading", { name: "What next?" }).waitFor();
    await page
      .getByText("Before I agreed", { exact: true })
      .locator("..")
      .getByText("1 day", { exact: true })
      .waitFor();
    await shot(page, output, "evidence-review-" + width + "-" + scale);
    const earlier = await button(page, "Earlier week").boundingBox();
    const later = await button(page, "Later week").boundingBox();
    assert.ok(
      earlier && later && Math.abs(earlier.y - later.y) < 2,
      "Week arrows must share a row",
    );
    await button(page, "Earlier week").click();
    await page.getByText("1 day with an answer", { exact: true }).waitFor();
    await button(page, "Later week").click();
    await page.getByText("3 days with answers", { exact: true }).waitFor();
    await button(page, "See all 7 days").click();
    await page.getByRole("heading", { name: "Journal days" }).waitFor();
    await shot(page, output, "evidence-review-days-" + width + "-" + scale);
    await button(page, /Before I agreed/)
      .first()
      .click();
    await button(page, "Edit answer for Check in before I say yes").click();
    await page.getByRole("radio", { name: "After I agreed" }).click();
    await button(page, "Save updated answer").click();
    await page
      .getByText("After I agreed", { exact: true })
      .filter({ visible: true })
      .first()
      .waitFor();
    await button(page, "Back").click();
    await page.getByRole("heading", { name: "Journal days" }).waitFor();
    await button(page, /After I agreed/)
      .first()
      .waitFor();
    await button(page, "Back").click();
    await page.getByText("3 days with answers", { exact: true }).waitFor();
    await page
      .getByText("After I agreed", { exact: true })
      .locator("..")
      .getByText("2 days", { exact: true })
      .waitFor();
    assert.equal(
      await page
        .getByText("Before I agreed", { exact: true })
        .filter({ visible: true })
        .count(),
      0,
    );
    await button(page, /Ask about the appointment/).click();
    await page
      .getByRole("heading", { name: "Ask about the appointment" })
      .waitFor();
    await button(page, "Back").click();
    await page
      .getByText("After I agreed", { exact: true })
      .filter({ visible: true })
      .first()
      .waitFor();
    await button(page, /Add my impression/).click();
    await page
      .getByRole("heading", { name: /Compared with last week/ })
      .waitFor();
    await button(page, /About the same/).click();
    await button(page, /About the same/).waitFor();
    await button(page, /About the same/).click();
    await button(page, "Clear impression").click();
    await button(page, "Confirm removal").click();
    await button(page, /Add my impression/).waitFor();
    await button(page, /Practice, Check in before I say yes/).click();
    await button(page, "Ask before giving advice").click();
    await page.getByText("1 day with an answer", { exact: true }).waitFor();
    await button(page, "History").click();
    await page
      .getByRole("textbox", { name: "Search practice history" })
      .fill("Check in");
    await button(page, /Check in before I say yes/).click();
    await button(page, /Dec/).first().click();
    await page
      .getByRole("heading", { name: "My week", exact: true })
      .last()
      .waitFor();
    await button(page, "Back").click();
    await button(page, "Back").click();
    await page
      .getByRole("textbox", { name: "Search practice history" })
      .waitFor();
    assert.equal(
      await page
        .getByRole("textbox", { name: "Search practice history" })
        .inputValue(),
      "Check in",
    );
    await button(page, "Back").click();
    await button(page, "Back").click();
  }
  await page.goto(origin + "/?screen=today&evidence=1&scale=1");
  await button(page, "Review my week").click();
  await page.getByText("No answers this week", { exact: true }).waitFor();
  await button(page, /Add my impression/).click();
  await page
    .getByRole("heading", { name: "How did this week feel?" })
    .waitFor();
  await button(page, /Manageable/).click();
  await button(page, /Manageable/).waitFor();

  // A contact pause leaves historical facts accessible without suggesting
  // continued contact practice.
  await page.goto(
    origin + "/?screen=today&evidence=1&review=1&pause=contact&scale=1",
  );
  await button(page, "Review my week").click();
  await page.getByText("3 days with answers", { exact: true }).waitFor();
  assert.equal(
    await page.getByRole("heading", { name: "What next?" }).count(),
    0,
  );
  for (const name of [
    "Keep practicing this",
    "View practice",
    "Try something different",
  ]) {
    assert.equal(await button(page, name).count(), 0);
  }

  // Changing the main practice uses the existing confirmation flow. Earlier
  // records remain available from history after the change.
  await page.goto(origin + "/?screen=practices&review=1&scale=1");
  await button(page, "View Ask before giving advice").click();
  await button(page, "Make this the main practice").click();
  await button(page, "Confirm change").click();
  await button(page, "Review my week").click();
  await button(page, /Practice, Ask before giving advice/).waitFor();
  await button(page, "History").click();
  await page
    .getByRole("textbox", { name: "Search practice history" })
    .fill("Check in");
  await button(page, /Check in before I say yes/).click();
  await page
    .getByRole("heading", { name: "Check in before I say yes" })
    .waitFor();
  await button(page, /Dec/).first().waitFor();

  await checkPlanLinks(page, origin);
  console.log(
    "PASS weekly review source correction, linked plan, impressions, history, practice change and empty states at both text sizes",
  );
}
module.exports = { checkReview };
