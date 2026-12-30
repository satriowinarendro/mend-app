const assert = require("node:assert/strict");
const path = require("node:path");

async function checkLock(page, origin, output) {
  for (const [width, height, scale] of [
    [390, 844, 1],
    [320, 844, 1.4],
    [320, 640, 1.4],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto(`${origin}/?screen=lock&evidence=1&scale=${scale}`);
    const title = page.getByRole("heading", { name: "Mend is locked" });
    const unlock = page.getByRole("button", {
      name: "Unlock Mend",
      exact: true,
    });
    const privateContent = page.getByText("Synthetic protected content");
    await title.waitFor();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(() => {
      const image = document.querySelector("img");
      return image?.complete && image.naturalWidth > 0;
    });
    const actionBounds = await unlock.boundingBox();
    assert.ok(actionBounds && Math.abs(actionBounds.x - 24) < 1);
    assert.ok(Math.abs(actionBounds.width - (width - 48)) < 1);
    assert.equal(await privateContent.count(), 0);
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
      "Lock screen must not overflow horizontally",
    );
    if (output)
      await page.screenshot({
        path: path.join(
          output,
          `evidence-lock-${width}x${height}-${scale}.png`,
        ),
      });
    await unlock.click();
    await page.getByText("Unlock was cancelled. Try again.").waitFor();
    assert.equal(await privateContent.count(), 0);
    await unlock.click();
    await privateContent.waitFor();
    assert.equal(await title.count(), 0);
  }
  console.log(
    "PASS lock gate, cancellation and unlock at standard and enlarged text sizes",
  );
}

module.exports = { checkLock };
