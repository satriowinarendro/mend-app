/* global __dirname */
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const http = require("node:http");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const esbuild = require("esbuild");
const { chromium } = require("playwright");
const { checkJournal } = require("./journal-checks.cjs");
const { checkCapacity } = require("./capacity-checks.cjs");
const { checkBrowse } = require("./browse-checks.cjs");
const { checkReminders } = require("./reminder-checks.cjs");
const { checkReview } = require("./review-checks.cjs");
const { checkSettings } = require("./settings-checks.cjs");
const { checkPrivacy } = require("./privacy-checks.cjs");
const { checkOnboarding } = require("./onboarding-checks.cjs");
const { checkDailyUse } = require("./daily-use-checks.cjs");
const { checkLock } = require("./lock-checks.cjs");
const { checkSheetGutters } = require("./sheet-gutters-checks.cjs");
const { checkTodayPolish } = require("./today-polish-checks.cjs");
const {
  checkReminderDestinations,
} = require("./reminder-destination-checks.cjs");
const { choosePlanTime, checkPlanPickers } = require("./picker-checks.cjs");
const { checkPracticeFirst } = require("./practice-checks.cjs");

const root = path.resolve(__dirname, "../..");
const output = process.env.MEND_UI_OUTPUT_DIR
  ? path.resolve(process.env.MEND_UI_OUTPUT_DIR)
  : path.join(root, "test-output/ui");

function sourceProvenance() {
  const commit = process.env.MEND_UI_SOURCE_COMMIT;
  if (commit !== undefined) {
    if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(commit)) {
      throw new Error("MEND_UI_SOURCE_COMMIT must be a full Git commit hash.");
    }
    // The build wrapper supplies a clean, committed Git archive.
    return { revision: commit, workingTreeChanged: false };
  }
  return {
    revision: execFileSync("git", ["rev-parse", "HEAD"], {
      cwd: root,
      encoding: "utf8",
    }).trim(),
    workingTreeChanged: Boolean(
      execFileSync("git", ["status", "--porcelain"], {
        cwd: root,
        encoding: "utf8",
      }).trim(),
    ),
  };
}
const adapters = {
  "react-native": "react-native.js",
  "expo-image": "image.jsx",
  "expo-router": "router.js",
  "react-native-safe-area-context": "safe-area.js",
};
const fonts = {
  "DMSans_400Regular.ttf": "dm-sans/400Regular/DMSans_400Regular.ttf",
  "DMSans_600SemiBold.ttf": "dm-sans/600SemiBold/DMSans_600SemiBold.ttf",
  "Lora_500Medium.ttf": "lora/500Medium/Lora_500Medium.ttf",
};

const html = `<!doctype html>
<html><head><meta name="viewport" content="width=device-width, initial-scale=1">
<style>
@font-face{font-family:DMSans_400Regular;src:url('/fonts/DMSans_400Regular.ttf')}
@font-face{font-family:DMSans_600SemiBold;src:url('/fonts/DMSans_600SemiBold.ttf')}
@font-face{font-family:Lora_500Medium;src:url('/fonts/Lora_500Medium.ttf')}
html,body,#root{margin:0;width:100%;height:100%;overflow:hidden;background:#FCFBF7}
</style></head><body><div id="root"></div><script src="/bundle.js"></script></body></html>`;

async function buildHarness() {
  const result = await esbuild.build({
    entryPoints: [path.join(__dirname, "harness.jsx")],
    bundle: true,
    write: false,
    platform: "browser",
    loader: { ".svg": "dataurl", ".png": "dataurl" },
    define: { "process.env.NODE_ENV": '"development"', __DEV__: "true" },
    plugins: [
      {
        name: "browser-only-adapters",
        setup(build) {
          build.onResolve({ filter: /^expo-local-authentication$/ }, (args) =>
            args.importer.endsWith("AppLock.tsx")
              ? { path: path.join(__dirname, "lock-auth.js") }
              : undefined,
          );
          build.onResolve(
            { filter: /\.\.\/storage\/(backupFile|database)$/ },
            (args) =>
              args.importer.endsWith("AppLock.tsx")
                ? { path: path.join(__dirname, "lock-storage.js") }
                : undefined,
          );
          build.onResolve(
            { filter: /\/runtime\/reminders\/dailyCheckIn$/ },
            () => ({
              path: path.join(__dirname, "daily-check-in-fixture.js"),
            }),
          );
          build.onResolve(
            { filter: /\/storage\/transitionReminderRepository$/ },
            (args) =>
              args.importer.endsWith("DailyCheckInControls.tsx")
                ? { path: path.join(__dirname, "daily-check-in-fixture.js") }
                : undefined,
          );
          build.onResolve({ filter: /\/runtime\/backupWorkflow$/ }, () => ({
            path: path.join(__dirname, "privacy-workflow.js"),
          }));
          build.onResolve({ filter: /\/runtime\/AppLock$/ }, () => ({
            path: path.join(__dirname, "privacy-lock.js"),
          }));
          build.onResolve({ filter: /\/storage\/database$/ }, (args) =>
            args.importer.endsWith("PrivacyScreens.tsx")
              ? { path: path.join(__dirname, "privacy-storage.js") }
              : undefined,
          );
          build.onResolve({ filter: /\/PlanPickerDialog$/ }, () => ({
            path: path.join(root, "src/screens/plans/PlanPickerDialog.web.tsx"),
          }));
          build.onResolve({ filter: /\/storage\/noteRepository$/ }, () => ({
            path: path.join(__dirname, "note-fixture.js"),
          }));
          build.onResolve({ filter: /\/storage\/planRepository$/ }, () => ({
            path: path.join(__dirname, "plan-note-fixture.js"),
          }));
          build.onResolve({ filter: /\/runtime\/M1Provider$/ }, () => ({
            path: path.join(__dirname, "m1-fixture.js"),
          }));
          build.onResolve(
            { filter: /\/runtime\/reminders\/reminderUi$/ },
            () => ({
              path: path.join(__dirname, "reminder-ui.js"),
            }),
          );
          build.onResolve({ filter: /^expo-symbols$/ }, () => ({
            path: path.join(__dirname, "symbols.jsx"),
          }));
          build.onResolve({ filter: /^expo-crypto$/ }, () => ({
            path: path.join(__dirname, "crypto.js"),
          }));
          build.onResolve(
            {
              filter:
                /^(react-native|expo-image|expo-router|react-native-safe-area-context)$/,
            },
            (args) => ({ path: path.join(__dirname, adapters[args.path]) }),
          );
        },
      },
    ],
  });
  return result.outputFiles[0].contents;
}

async function startServer(bundle) {
  const fontData = new Map(
    await Promise.all(
      Object.entries(fonts).map(async ([name, file]) => [
        "/fonts/" + name,
        await fs.readFile(
          path.join(root, "node_modules/@expo-google-fonts", file),
        ),
      ]),
    ),
  );
  const server = http.createServer((request, response) => {
    const url = new URL(request.url, "http://127.0.0.1");
    if (url.pathname === "/") {
      response
        .writeHead(200, { "Content-Type": "text/html; charset=utf-8" })
        .end(html);
    } else if (url.pathname === "/bundle.js") {
      response
        .writeHead(200, { "Content-Type": "application/javascript" })
        .end(bundle);
    } else if (fontData.has(url.pathname)) {
      response
        .writeHead(200, { "Content-Type": "font/ttf" })
        .end(fontData.get(url.pathname));
    } else if (url.pathname === "/favicon.ico") {
      response.writeHead(204).end();
    } else {
      response.writeHead(404).end();
    }
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  return { server, origin: `http://127.0.0.1:${server.address().port}` };
}

const scenarios = [
  ["setupFind", 390, 844, 1, "Continue"],
  ["setupFind", 320, 640, 1.4, "Continue"],
  ["situations", 390, 844, 1, "See suggestions"],
  ["situations", 320, 640, 1.4, "See suggestions"],
  ["suggestions", 390, 844, 1, "View practice"],
  ["suggestions", 320, 640, 1.4, "View practice"],
  ["today", 390, 844, 1, "My practices"],
  ["today", 320, 640, 1.4, "My practices"],
  ["practices", 390, 844, 1, "Browse all practices"],
  ["practices", 320, 640, 1.4, "Browse all practices"],
  ["paused", 320, 640, 1.4, "Manage my practices"],
  ["catalog", 390, 844, 1, "Search practices"],
  ["catalog", 320, 640, 1.4, "Search practices"],
  ["replace", 390, 844, 1, "Review change"],
  ["replace", 320, 640, 1.4, "Review change"],
  ["discover", 390, 844, 1, "Continue"],
  ["discover", 320, 640, 1.4, "Browse all practices"],
  ["plans", 390, 844, 1, "Routines"],
  ["plans", 320, 640, 1.4, "Routines"],
  ["planEditor", 390, 844, 1, "Save plan"],
  ["planEditor", 320, 640, 1.4, "Save plan"],
  ["busy", 390, 844, 1, "My practices"],
  ["busy", 320, 640, 1.4, "My practices"],
  ["pausedBusy", 320, 640, 1.4, "Manage my practices"],
];

function primaryControl(page, label) {
  return label === "Search practices"
    ? page.getByRole("textbox", { name: label })
    : page.getByRole("button", { name: label, exact: true });
}

async function waitForRender(page, control) {
  await control.waitFor({ state: "visible" });
  await page.evaluate(async () => {
    await Promise.all([
      document.fonts.load("16px DMSans_400Regular"),
      document.fonts.load("16px DMSans_600SemiBold"),
      document.fonts.load("16px Lora_500Medium"),
    ]);
    await document.fonts.ready;
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve)),
    );
  });
}

async function checkLayout(page, name, label) {
  const overflow = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const outside = [...document.querySelectorAll("*")].filter((element) => {
      const rect = element.getBoundingClientRect();
      return rect.width > 0 && (rect.left < -1 || rect.right > width + 1);
    });
    return {
      document: document.documentElement.scrollWidth > width,
      elements: outside.slice(0, 4).map((element) => {
        const rect = element.getBoundingClientRect();
        return {
          tag: element.tagName,
          text: element.textContent?.slice(0, 70),
          left: Math.round(rect.left),
          right: Math.round(rect.right),
        };
      }),
    };
  });
  assert.equal(
    overflow.document,
    false,
    name + ": document overflows horizontally",
  );
  assert.deepEqual(
    overflow.elements,
    [],
    name + ": elements overflow horizontally",
  );
  const control = primaryControl(page, label);
  await control.scrollIntoViewIfNeeded();
  const box = await control.boundingBox();
  assert.ok(
    box && box.y >= -1 && box.y + box.height <= page.viewportSize().height + 1,
    name + ": primary control cannot be reached by scrolling",
  );
  assert.ok(
    box.width >= 48 && box.height >= 48,
    name + ": primary control is smaller than 48 CSS pixels",
  );
}

async function checkInteractions(page, origin) {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(origin + "/?screen=replace&scale=1.4");
  await page.getByRole("button", { name: "Review change" }).click();
  const cancel = page.getByRole("button", { name: "Cancel change" });
  await waitForRender(page, cancel);
  await cancel.scrollIntoViewIfNeeded();
  await page.screenshot({
    path: path.join(output, "replace-confirm-320x640-1.4.png"),
  });
  await cancel.click();
  await page.getByRole("button", { name: "Review change" }).waitFor();

  await page.goto(origin + "/?screen=catalog&scale=1.4");
  await page
    .getByRole("textbox", { name: "Search practices" })
    .fill("calendar");
  await page
    .getByRole("button", { name: "Check my calendar first", exact: true })
    .click();
  await page.getByText("Practice details", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  const search = page.getByRole("textbox", { name: "Search practices" });
  await search.waitFor();
  assert.equal(
    await search.inputValue(),
    "calendar",
    "Back must preserve the search",
  );

  await page.goto(origin + "/?screen=paused&scale=1.4");
  await page.getByText(/Suggestions are paused/).waitFor();
  assert.equal(
    await page.getByText("New request? Check the calendar first.").count(),
    0,
  );

  await page.goto(origin + "/?screen=plans&scale=1.4&evidence=1");
  await page.getByRole("button", { name: "Next day", exact: true }).click();
  await page.getByRole("button", { name: "Previous day", exact: true }).click();
  await page.getByRole("button", { name: "Routines", exact: true }).click();
  await page.getByRole("button", { name: /Review the week/ }).waitFor();
  await page.getByRole("button", { name: "Plans", exact: true }).click();
  await page
    .getByRole("button", { name: /Ask about the appointment/ })
    .waitFor();
  await page
    .getByRole("button", { name: "Plan something", exact: true })
    .scrollIntoViewIfNeeded();
  await page.getByRole("button", { name: /Show Done/ }).click();
  await page.getByRole("button", { name: /Send the draft/ }).waitFor();
  await page.getByRole("button", { name: /Hide Done/ }).click();
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page
    .getByRole("button", { name: "Plan something", exact: true })
    .click();
  await page.getByRole("button", { name: "Save plan", exact: true }).click();
  const titleError = page.getByText("Enter a plan title.", { exact: true });
  await titleError.waitFor();
  const title = page.getByRole("textbox", { name: "Plan title", exact: true });
  await titleError.scrollIntoViewIfNeeded();
  await page.screenshot({
    path: path.join(output, "plan-title-error-320x640-1.4.png"),
  });
  await title.fill("Bring the library book");
  await choosePlanTime(page, "19:00");
  await page.getByRole("button", { name: "Save plan", exact: true }).click();
  await page
    .getByRole("button", { name: "Choose another time", exact: true })
    .click();
  await page.getByRole("button", { name: "Set to Anytime" }).click();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await page
    .getByRole("button", { name: "Discard changes", exact: true })
    .click();
  await page.getByRole("heading", { name: "Plans", exact: true }).waitFor();
  assert.equal(await page.getByText("Bring the library book").count(), 0);

  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page
    .getByRole("button", { name: "Plan something", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "Plan title", exact: true })
    .fill("Bring the library book");
  await page.getByRole("button", { name: "Save plan", exact: true }).click();
  await page.getByRole("heading", { name: "Plans", exact: true }).waitFor();
  await page.getByRole("button", { name: /Bring the library book/ }).waitFor();
  await page.getByRole("button", { name: /Bring the library book/ }).click();
  await page.getByRole("button", { name: "Mark kept", exact: true }).click();
  await page.getByText("Outcome: Kept", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await page.getByRole("heading", { name: "Plans", exact: true }).waitFor();
}

async function checkTodayPlans(page, origin) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(origin + "/?screen=busy&scale=1&evidence=1");
  const hero = page.getByRole("heading", {
    name: "Ask about the appointment",
    exact: true,
  });
  await waitForRender(page, hero);
  const first = page.getByRole("button", { name: "Open plan", exact: true });
  const second = page.getByRole("button", { name: /Prep tomorrow/ });
  await first.waitFor();
  await second.waitFor();
  assert.equal(
    await page.getByRole("button", { name: /Check the library hours/ }).count(),
    0,
  );
  assert.equal(
    await page.getByRole("button", { name: /Water the plants/ }).count(),
    0,
  );
  await page.getByRole("button", { name: /View day.*7 plans/ }).waitFor();
  await page.getByRole("button", { name: /Still open.*1/ }).waitFor();
  await page
    .getByText("Ask before making a shared plan.", { exact: true })
    .waitFor();
  await page.screenshot({ path: path.join(output, "evidence-today.png") });
  await checkArtworkContrast(hero);
  await page
    .getByText("Ask before making a shared plan.", { exact: true })
    .scrollIntoViewIfNeeded();
  await page.screenshot({
    path: path.join(output, "evidence-today-practice.png"),
  });
  await page
    .getByRole("button", { name: /View all 4 plans/ })
    .scrollIntoViewIfNeeded();
  await first.click();
  await page
    .getByRole("heading", { name: "Ask about the appointment", exact: true })
    .waitFor();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await page
    .getByRole("heading", { name: "Ask about the appointment", exact: true })
    .waitFor();
  await page.getByRole("button", { name: /View all 4 plans/ }).click();
  await page.getByRole("heading", { name: "Plans", exact: true }).waitFor();
  await page.getByRole("button", { name: /Water the plants/ }).waitFor();
  await page.screenshot({ path: path.join(output, "evidence-plans.png") });

  const names = [
    "Ask about the appointment",
    "Prep tomorrow",
    "Check the library hours",
    "Water the plants",
  ];
  const positions = await Promise.all(
    names.map((name) =>
      page
        .getByRole("button", { name: new RegExp(name) })
        .evaluate((element) => element.getBoundingClientRect().top),
    ),
  );
  assert.deepEqual(
    positions,
    [...positions].sort((a, b) => a - b),
    "Promise and creation order",
  );
  await page.getByRole("button", { name: /Choose a weekend walk/ }).waitFor();
  await page.getByRole("button", { name: /Write a thank-you note/ }).waitFor();
  await page.getByRole("button", { name: /Pick a book/ }).waitFor();
  await page.getByRole("button", { name: /Finish the outline/ }).waitFor();
  await page.getByRole("button", { name: /Show Done/ }).click();
  await page.getByRole("button", { name: /Send the draft/ }).waitFor();
  await page.getByRole("button", { name: "Next day", exact: true }).click();
  await page.getByRole("tab", { name: "Today", exact: true }).click();
  await page.getByRole("button", { name: /View all 4 plans/ }).click();
  await page
    .getByRole("button", { name: /Ask about the appointment/ })
    .waitFor();
  assert.match(
    await page.getByRole("button", { name: "Go to today" }).innerText(),
    /Today/,
  );
  await page.getByRole("tab", { name: "Today", exact: true }).click();
  await page.getByRole("button", { name: /Still open.*1/ }).click();
  await page.getByRole("button", { name: /Finish the outline/ }).waitFor();
  await page.getByRole("button", { name: /Finish the outline/ }).click();
  await page
    .getByRole("heading", { name: "Finish the outline", exact: true })
    .waitFor();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await page.getByRole("heading", { name: "Plans", exact: true }).waitFor();

  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(origin + "/?screen=busy&scale=1.4&evidence=1");
  await waitForRender(
    page,
    page.getByRole("heading", {
      name: "Ask about the appointment",
      exact: true,
    }),
  );
  await page.screenshot({
    path: path.join(output, "evidence-today-large-text.png"),
  });
  await page
    .getByRole("button", { name: /View all 4 plans/ })
    .scrollIntoViewIfNeeded();
  await page.getByRole("button", { name: /View all 4 plans/ }).click();
  await page
    .getByRole("button", { name: /Water the plants/ })
    .scrollIntoViewIfNeeded();
  await page.getByRole("button", { name: /Water the plants/ }).click();
  await page
    .getByRole("heading", { name: "Water the plants", exact: true })
    .waitFor();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await page.getByRole("heading", { name: "Plans", exact: true }).waitFor();

  await page.getByRole("tab", { name: "Today", exact: true }).click();
  for (const name of [/View day.*7 plans/, /Still open.*1/]) {
    const link = page.getByRole("button", { name });
    await link.scrollIntoViewIfNeeded();
    const box = await link.boundingBox();
    assert.ok(
      box && box.y >= 0 && box.y + box.height <= 641,
      "Enlarged text link is reachable",
    );
  }

  await page.goto(origin + "/?screen=pausedBusy&scale=1.4&evidence=1");
  await page.getByRole("button", { name: /View all 4 plans/ }).waitFor();
  await page.getByText(/Suggestions are paused/).waitFor();
  assert.equal(
    await page
      .getByText("Ask before making a shared plan.", { exact: true })
      .count(),
    0,
  );
  await page.getByRole("button", { name: /View all 4 plans/ }).click();
  await page
    .getByRole("button", { name: /Ask about the appointment/ })
    .waitFor();
}

// Check the solid surface contrast and separation from the decorative art.
async function checkArtworkContrast(heading) {
  const result = await heading.evaluate((element) => {
    let hero = element.parentElement;
    while (
      hero &&
      (!hero.querySelector("img") ||
        getComputedStyle(hero).backgroundColor === "rgba(0, 0, 0, 0)")
    )
      hero = hero.parentElement;
    const image = hero?.querySelector("img");
    if (!hero || !image || !image.complete)
      throw Error("Hero artwork not loaded");
    const rgb = (value) => value.match(/[\d.]+/g).map(Number);
    const luminance = (channels) => {
      const [r, g, b] = channels.slice(0, 3).map((v) => {
        const n = v / 255;
        return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const foreground = luminance(rgb(getComputedStyle(element).color));
    const background = luminance(rgb(getComputedStyle(hero).backgroundColor));
    return {
      contrast:
        (Math.max(foreground, background) + 0.05) /
        (Math.min(foreground, background) + 0.05),
      separated:
        element.getBoundingClientRect().bottom <=
          image.getBoundingClientRect().top ||
        element.getBoundingClientRect().right <=
          image.getBoundingClientRect().left ||
        image.getBoundingClientRect().right <=
          element.getBoundingClientRect().left,
    };
  });
  assert.ok(
    result.contrast >= 4.5,
    "Hero heading contrast: " + result.contrast.toFixed(2),
  );
  assert.ok(result.separated, "Hero artwork overlaps the heading");
  console.log(
    "PASS hero solid surface contrast",
    result.contrast.toFixed(2),
    "and artwork separation",
  );
}

async function main() {
  const provenance = sourceProvenance();
  await fs.mkdir(output, { recursive: true });
  const manifest = path.join(output, "run.json");
  await fs.rm(manifest, { force: true });
  const bundle = await buildHarness();
  const { server, origin } = await startServer(bundle);
  let browser;
  try {
    try {
      browser = await chromium.launch({
        executablePath: process.env.MEND_CHROMIUM_EXECUTABLE || undefined,
        headless: true,
      });
    } catch (error) {
      console.error(
        "Install the browser with npx playwright install chromium, or set MEND_CHROMIUM_EXECUTABLE.",
      );
      throw error;
    }
    const context = await browser.newContext({
      locale: "en-US",
      timezoneId: "UTC",
    });
    const errors = [];
    await context.route("**/*", async (route) => {
      if (new URL(route.request().url()).origin === origin)
        await route.continue();
      else {
        errors.push("Unexpected request: " + route.request().url());
        await route.abort();
      }
    });
    const page = await context.newPage();
    await page.clock.setFixedTime(new Date("2026-12-22T18:30:00Z"));
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    if (process.argv.includes("--daily-use")) {
      await checkDailyUse(page, origin, output);
      await checkTodayPolish(page, origin, output);
      await checkTodayPlans(page, origin);
      assert.deepEqual(errors, [], "Browser errors or external requests");
      return;
    }
    if (process.argv.includes("--privacy")) {
      await checkPrivacy(page, origin, output);
      assert.deepEqual(errors, [], "Browser errors or external requests");
      return;
    }
    if (process.argv.includes("--picker")) {
      await checkPlanPickers(page, origin, output);
      assert.deepEqual(errors, [], "Browser errors or external requests");
      return;
    }
    if (process.argv.includes("--review")) {
      await checkReview(page, origin, output);
      assert.deepEqual(errors, [], "Browser errors or external requests");
      return;
    }
    if (process.argv.includes("--reminder")) {
      await checkSheetGutters(page, origin, output);
      await checkPlanPickers(page, origin, output);
      await checkSettings(page, origin, output);
      await checkReminderDestinations(page, origin, output);
      await checkReminders(page, origin, output);
      assert.deepEqual(errors, [], "Browser errors or external requests");
      return;
    }
    if (process.argv.includes("--browse")) {
      await checkBrowse(page, origin, output);
      assert.deepEqual(errors, [], "Browser errors or external requests");
      return;
    }
    if (process.argv.includes("--practice")) {
      await checkPracticeFirst(page, origin, output);
      assert.deepEqual(errors, [], "Browser errors or external requests");
      return;
    }
    if (process.argv.includes("--capacity")) {
      await checkCapacity(page, origin, output);
      assert.deepEqual(errors, [], "Browser errors or external requests");
      return;
    }
    if (process.argv.includes("--journal")) {
      await checkJournal(page, origin, output);
      assert.deepEqual(errors, [], "Browser errors or external requests");
      return;
    }
    await checkOnboarding(page, origin, output);
    await checkDailyUse(page, origin, output);
    await checkTodayPolish(page, origin, output);
    await checkTodayPlans(page, origin);
    await checkPracticeFirst(page, origin, output);
    for (const [screen, width, height, scale, label] of scenarios) {
      const name = `${screen}-${width}x${height}-${scale}`;
      await page.setViewportSize({ width, height });
      await page.goto(`${origin}/?screen=${screen}&scale=${scale}`);
      await waitForRender(page, primaryControl(page, label));
      await page.screenshot({ path: path.join(output, name + ".png") });
      await checkLayout(page, name, label);
      console.log("PASS", name);
    }
    await checkInteractions(page, origin);
    await checkJournal(page, origin, output);
    await checkBrowse(page, origin, output);
    await checkCapacity(page, origin, output);
    await checkPlanPickers(page, origin, output);
    await checkSettings(page, origin, output);
    await checkPrivacy(page, origin, output);
    await checkLock(page, origin, output);
    await checkSheetGutters(page, origin, output);
    await checkReminderDestinations(page, origin, output);
    await checkReminders(page, origin, output);
    await checkReview(page, origin, output);
    assert.deepEqual(errors, [], "Browser errors or external requests");
    await fs.writeFile(
      manifest,
      JSON.stringify(
        {
          date: new Date().toISOString(),
          ...provenance,
          browser: browser.version(),
          scenarios: scenarios.map(
            ([screen, width, height, scale]) =>
              `${screen}-${width}x${height}-${scale}.png`,
          ),
          interactionScreenshot: "replace-confirm-320x640-1.4.png",
          planValidationScreenshot: "plan-title-error-320x640-1.4.png",
          evidenceScreenshots: [
            "evidence-setup-find-390-1.png",
            "evidence-setup-find-320-1.4.png",
            "evidence-setup-situation-390-1.png",
            "evidence-setup-situation-320-1.4.png",
            "evidence-setup-suggestions-390-1.png",
            "evidence-setup-suggestions-320-1.4.png",
            "evidence-today.png",
            "evidence-plans.png",
            "evidence-today-large-text.png",
            "evidence-today-practice.png",
            ...["practice", "plan"].flatMap((variant) =>
              ["390-1", "320-1.4"].flatMap((size) => [
                `evidence-today-${variant}-${size}.png`,
                `evidence-today-${variant}-card-${size}.png`,
                `evidence-today-${variant}-reflect-${size}.png`,
              ]),
            ),
            "evidence-journal-blank.png",
            "evidence-journal-actions.png",
            "evidence-journal-write-preview.png",
            "evidence-journal-populated.png",
            "evidence-journal-earlier.png",
            "evidence-journal-narrow.png",
            "evidence-journal-unified.png",
            "evidence-journal-unified-large-text.png",
            "evidence-notes-browse.png",
            "evidence-notes-search.png",
            "evidence-notes-filtered.png",
            "evidence-note-detail.png",
            "evidence-notes-large-text.png",
            "evidence-capacity-today.png",
            "evidence-capacity-single.png",
            "evidence-capacity-multiple.png",
            "evidence-capacity-large-text.png",
            "evidence-capacity-today-large-text.png",
            "evidence-capacity-undo.png",
            "evidence-reminder-picker-390-1.png",
            "evidence-reminder-picker-320-1.4.png",
            "evidence-reminder-custom-390-1.png",
            "evidence-reminder-custom-320-1.4.png",
            "evidence-review-390-1.png",
            "evidence-review-320-1.4.png",
            "evidence-review-days-390-1.png",
            "evidence-review-days-320-1.4.png",
            "evidence-app-lock-390-1.png",
            "evidence-app-lock-320-1.4.png",
            "evidence-lock-390-1.png",
            "evidence-lock-320-1.4.png",
            "evidence-backup-warning-390-1.png",
            "evidence-backup-warning-320-1.4.png",
            "evidence-backup-preview-390-1.png",
            "evidence-backup-preview-320-1.4.png",
            "evidence-backup-delete-390-1.png",
            "evidence-backup-delete-320-1.4.png",
          ],
          interactions: [
            "Optional setup choices, Back, suggestions, practice preview, catalog, empty results and skip",
            "replacement cancel",
            "search, detail and Back with search preserved",
            "pause visibility",
            "Plans date navigation, routines and completed items",
            "Add, plan title validation, occupied time, discard and return to Plans",
            "Add, save a synthetic plan and return to Plans",
            "Open the saved plan, mark kept and return to Plans",
            "Today grouping, promise order, next slot, Anytime, Later, Done and earlier open",
            "Today to Plans, previously selected date reset and earlier promise detail",
            "Narrow enlarged text scrolling and paused suggestions with plans available",
            "Journal blank open and Today and Notes entry, writing and reopening",
            "Writing preview, search, cancellation, insertion, removal and all template previews",
            "Template subset, check-in save, correction, cancellation and removal",
            "Earlier reading, editing, date navigation and resumed writing",
            "Narrow enlarged text, failed save and Retry, and contact pause",
            "Single journal writing surface, ordered inline answers and passages, cursor restoration and expanding multiline text",
            "Reminder presets, custom units, validation, cancellation, date rollover, move and removal",
            "Capacity picker, repeated logs and Undo, pause, thought, retry, historical correction, removal and chart list and scrolling",
            "500 synthetic notes, search, date and tag filters, paging, scroll return, archive and restore, journal, Add capture, pin opt-in and plan linking and unlinking",
            "My week, seven journal days, corrected answers, linked plans, optional impressions, history, practice confirmation and explicit plan-practice links",
            "App lock settings, backup warning, restore preview and cancellation, replacement, deletion and setup import at both text sizes",
          ],
        },
        null,
        2,
      ) + "\n",
    );
    console.log(
      "PASS replacement cancel, search → detail → back, pause visibility, Plans navigation and editor validation, discard and save",
    );
    console.log("Screenshots:", output);
    console.log(
      "Browser-only validation. Native tabs, safe areas, storage and Android behavior remain unverified.",
    );
  } finally {
    try {
      if (browser) await browser.close();
    } finally {
      await new Promise((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      );
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
