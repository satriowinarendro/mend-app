const assert = require("node:assert/strict");
const path = require("node:path");

const button = (page, name) => page.getByRole("button", { name, exact: true });
const heading = (page, name) =>
  page.getByRole("heading", { name, exact: true });

async function before(first, second, label) {
  await first.waitFor();
  await second.waitFor();
  const inOrder = await first.evaluate(
    (element, other) =>
      Boolean(
        element.compareDocumentPosition(other) &
        Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    await second.elementHandle(),
  );
  assert.ok(inOrder, label + " follows the approved reading order");
}

async function checkTodayPolish(page, origin, output) {
  for (const [width, height, scale] of [
    [390, 844, 1],
    [320, 640, 1.4],
  ]) {
    await page.setViewportSize({ width, height });
    for (const variant of ["practice", "plan"]) {
      await page.goto(
        `${origin}/?screen=today&evidence=1&todayVariant=${variant}&scale=${scale}`,
      );
      const capacity = heading(page, "My capacity");
      const practice = heading(page, "Check my calendar first");
      const reflect = heading(page, "Reflect");
      await capacity.waitFor();
      await practice.waitFor();
      await button(page, "Set check-in reminder").waitFor();
      await before(capacity, button(page, "Pause reminders"), "Capacity pause");
      await before(
        button(page, "Pause reminders"),
        button(page, "Set a capacity reminder"),
        "Capacity reminder",
      );
      await before(
        button(page, "Set a capacity reminder"),
        practice,
        "Practice",
      );
      if (variant === "plan") {
        const plan = heading(page, "Pick up groceries");
        await before(button(page, "Set a capacity reminder"), plan, "Plan");
        await before(plan, practice, "Compact practice");
        await button(page, "Open plan").waitFor();
        assert.equal(await button(page, "View day · 1 plan ›").count(), 0);
      } else {
        assert.equal(await button(page, "Open plan").count(), 0);
      }
      await before(practice, button(page, "Quick check-in"), "Quick check-in");
      await before(button(page, "My practices"), reflect, "Reflect");
      await before(reflect, button(page, "Today’s journal"), "Journal");
      await before(
        button(page, "Today’s journal"),
        button(page, "Review my week"),
        "Week",
      );
      assert.equal(await heading(page, "Your day").count(), 0);
      assert.equal(await button(page, "Change today’s day").count(), 0);
      const overflow = await page.evaluate(() =>
        [...document.querySelectorAll("*")]
          .filter((element) => {
            const rect = element.getBoundingClientRect();
            return (
              rect.width > 0 && (rect.left < -1 || rect.right > innerWidth + 1)
            );
          })
          .map(
            (element) =>
              element.tagName +
              "." +
              (element.className?.baseVal ?? element.className),
          )
          .slice(0, 10),
      );
      assert.deepEqual(overflow, [], variant + " has no horizontal overflow");
      await page.evaluate(() => document.fonts.ready);
      if (output) {
        await page.screenshot({
          path: path.join(
            output,
            `evidence-today-${variant}-${width}-${scale}.png`,
          ),
        });
        await practice.evaluate((element) =>
          element.scrollIntoView({ block: "start" }),
        );
        await page.screenshot({
          path: path.join(
            output,
            `evidence-today-${variant}-card-${width}-${scale}.png`,
          ),
        });
        await reflect.evaluate((element) =>
          element.scrollIntoView({ block: "start" }),
        );
        await page.screenshot({
          path: path.join(
            output,
            `evidence-today-${variant}-reflect-${width}-${scale}.png`,
          ),
        });
      }
      if (variant === "plan") {
        await button(page, "Open plan").click();
        await heading(page, "Pick up groceries").waitFor();
        await button(page, "Back").click();
      }
      await button(page, "Quick check-in").click();
      await heading(page, "Quick check-in").waitFor();
      await button(page, "Close").click();
      await button(page, "Back").click();
      await button(page, "Pause reminders").click();
      await heading(page, "Pause reminders").waitFor();
      await button(page, "Rest today").click();
      await button(page, "End rest for today").waitFor();
      await button(page, "Done").click();
      await page.getByText(/Suggestions are paused/).waitFor();
      assert.equal(
        await page
          .getByText("New request? Check the calendar first.", { exact: true })
          .count(),
        0,
      );
      if (variant === "plan") await button(page, "Open plan").waitFor();
      await button(page, "Pause reminders").click();
      await button(page, "End rest for today").click();
      await button(page, "Rest today").waitFor();
      await button(page, "Done").click();
      await practice.waitFor();
    }
  }
  console.log(
    "PASS Today practice and plan variants, reflection, rest and responsive layouts",
  );
}

module.exports = { checkTodayPolish };
