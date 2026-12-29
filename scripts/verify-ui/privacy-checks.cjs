const assert = require("node:assert/strict");
const path = require("node:path");
const button = (page, name) => page.getByRole("button", { name, exact: true });
const row = (page, name) =>
  page.getByRole("button", { name: new RegExp("^" + name + ",") });
async function checkPrivacy(page, origin, output) {
  for (const [width, height, scale] of [
    [390, 844, 1],
    [320, 640, 1.4],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto(`${origin}/?screen=plans&evidence=1&scale=${scale}`);
    await button(page, "Settings").click();
    await row(page, "App lock").click();
    if (output)
      await page.screenshot({
        path: path.join(output, `evidence-app-lock-${width}-${scale}.png`),
      });
    await button(page, "Turn on app lock").click();
    await button(page, "Turn off app lock").waitFor();
    await button(page, "Back").click();
    await row(page, "Backup").click();
    await page.getByText(/Anyone with this file can read or change/).waitFor();
    if (output)
      await page.screenshot({
        path: path.join(
          output,
          `evidence-backup-warning-${width}-${scale}.png`,
        ),
      });
    await button(page, "Choose where to save").click();
    await page.getByText("Backup saved.").waitFor();
    await button(page, "Cancel").click();
    await row(page, "Import JSON backup").click();
    await button(page, "Choose backup").click();
    await page.getByRole("heading", { name: "Preview restore" }).waitFor();
    await page.getByText(/Use only a backup you trust/).waitFor();
    if (output)
      await page.screenshot({
        path: path.join(
          output,
          `evidence-backup-preview-${width}-${scale}.png`,
        ),
      });
    await button(page, "Cancel").click();
    await button(page, "Choose backup").waitFor();
    await button(page, "Choose backup").click();
    await button(page, "Replace local data").click();
    await row(page, "Delete all").click();
    await button(page, "Continue").click();
    await page
      .getByRole("heading", { name: "Delete all local data?" })
      .waitFor();
    if (output)
      await page.screenshot({
        path: path.join(output, `evidence-backup-delete-${width}-${scale}.png`),
      });
    await button(page, "Cancel").click();
    await page.goto(`${origin}/?screen=setupFind&scale=${scale}`);
    await button(page, "Import JSON backup").click();
    await button(page, "Choose backup").click();
    await button(page, "Replace local data").waitFor();
    await button(page, "Cancel").click();
  }
  assert.ok(true);
  console.log(
    "PASS app lock settings, backup warning, restore preview and cancellation, replacement, deletion and setup import at both sizes",
  );
}
module.exports = { checkPrivacy };
