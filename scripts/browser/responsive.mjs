import tokens from "../../standards/ui.tokens.json" with { type: "json" };
import assert from "node:assert/strict";

const ready = (page) => page.waitForFunction(() => [...document.querySelectorAll("button")].find((b) => b.textContent === "STL")?.disabled === false);

async function checkBounds(page, label) {
  const result = await page.evaluate(() => {
    const viewport = document.querySelector(".viewport").getBoundingClientRect();
    const toolbar = document.querySelector('[role="toolbar"]').getBoundingClientRect();
    const dialog = document.querySelector("dialog[open]");
    const overflow = [...document.querySelectorAll("header, dialog[open], dialog[open] aside")]
      .filter((e) => e.checkVisibility()).filter((e) => e.scrollWidth > e.clientWidth + 1)
      .map((e) => ({ element: e.tagName, width: e.clientWidth, scroll: e.scrollWidth }));
    return { width: innerWidth, height: innerHeight, scroll: document.documentElement.scrollWidth,
      viewport: viewport.toJSON(), toolbar: toolbar.toJSON(), overflow,
      dialog: dialog?.getBoundingClientRect().toJSON() };
  });
  assert.ok(result.scroll <= result.width, `${label}: page overflow ${JSON.stringify(result)}`);
  assert.deepEqual(result.overflow, [], `${label}: panel overflow`);
  assert.ok(result.viewport.width >= Math.min(300, result.width), `${label}: usable viewport width`);
  assert.ok(result.toolbar.left >= result.viewport.left && result.toolbar.right <= result.viewport.right + 1, `${label}: toolbar horizontally in viewport`);
  assert.ok(result.toolbar.top >= result.viewport.top && result.toolbar.bottom <= result.height, `${label}: toolbar vertically in viewport`);
  if (result.dialog) {
    assert.ok(result.dialog.left >= 0 && result.dialog.right <= result.width + 1, `${label}: dialog width`);
    assert.ok(result.dialog.top >= 0 && result.dialog.bottom <= result.height + 1, `${label}: dialog height`);
  }
}

async function checkTargets(page, label) {
  const small = await page.evaluate(() => [...document.querySelectorAll("button, select, summary, input:not([type=checkbox]), textarea")]
    .filter((e) => e.checkVisibility())
    .filter((e) => !document.querySelector("dialog[open]") || e.closest("dialog[open]"))
    .map((e) => ({ text: e.getAttribute("aria-label") ?? e.textContent?.trim().slice(0, 40), rect: e.getBoundingClientRect().toJSON() }))
    .filter(({ rect }) => rect.width < 43.9 || rect.height < 43.9));
  assert.deepEqual(small, [], `${label}: touch targets >=44px`);
}

export async function runResponsiveChecks(browser, baseUrl) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => localStorage.setItem("partgen:prefs:v1", JSON.stringify({ quality: "draft" })));
  try {
    await page.goto(`${baseUrl}/?part=iso7089`);
    await ready(page);
    const shared = await page.evaluate(() => {
      const root = getComputedStyle(document.documentElement);
      return { touch: root.getPropertyValue("--lab-touch-min").trim(), text: root.getPropertyValue("--lab-color-text").trim(), ink: root.getPropertyValue("--ink").trim() };
    });
    assert.equal(shared.touch, `${tokens.layout.touchMinPx}px`);
    assert.equal(shared.text, tokens.themes.light.text);
    assert.equal(shared.ink, shared.text, "legacy aliases consume shared semantic tokens");
    await page.emulateMedia({ reducedMotion: "reduce" });
    assert.equal(await page.locator(".btn").first().evaluate((button) => getComputedStyle(button).transitionDuration), "0s");
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.evaluate(() => { window.__initialStage = window.__stage; });
    for (const [width, height] of [[320, 568], [390, 844], [768, 1024], [1024, 768], [1440, 1000], [2560, 1080]]) {
      await page.setViewportSize({ width, height });
      await page.waitForFunction((width) => Math.abs(document.querySelector(".viewport canvas").clientWidth - document.querySelector(".viewport").clientWidth) < 2 && window.innerWidth === width, width);
      await checkBounds(page, `${width}x${height}`);
      await checkTargets(page, `${width}x${height}`);
      assert.equal(await page.locator("dialog[open]").count(), 0);
      assert.equal(await page.evaluate(() => window.__initialStage === window.__stage), true, "resize must not recreate renderer");
    }
    await page.setViewportSize({ width: 320, height: 568 });
    const catalogButton = page.getByRole("button", { name: "Каталог", exact: true });
    const inspectorButton = page.getByRole("button", { name: "Инспектор", exact: true });
    await catalogButton.tap();
    const catalog = page.getByRole("dialog", { name: "Каталог", exact: true });
    await catalog.waitFor();
    await checkBounds(page, "catalog 320");
    await checkTargets(page, "catalog 320");
    assert.equal(await catalogButton.getAttribute("aria-expanded"), "true");
    const search = catalog.getByRole("textbox");
    await search.fill("7089");
    // Favorites do not depend on hover on touchscreen.
    assert.equal(await catalog.getByRole("button", { name: "В избранное", exact: true }).first().evaluate((e) => getComputedStyle(e).opacity), "1");
    await page.keyboard.press("Tab");
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press("Tab");
      assert.equal(await page.evaluate(() => Boolean(document.activeElement?.closest("dialog[open]"))), true, "focus stays in modal");
    }
    await page.keyboard.press("Escape");
    await catalog.waitFor({ state: "hidden" });
    assert.equal(await catalogButton.evaluate((e) => document.activeElement === e), true, "focus returns to opener");
    await page.keyboard.press("/");
    await catalog.waitFor();
    assert.equal(await search.evaluate((e) => document.activeElement === e), true, "search shortcut opens/focuses catalog");
    await search.fill("7089");
    await search.press("Enter");
    await catalog.waitFor({ state: "hidden" });
    await inspectorButton.tap();
    const inspector = page.getByRole("dialog", { name: "Инспектор", exact: true });
    await inspector.waitFor();
    await inspector.getByText("Не сверено с изданием стандарта", { exact: true }).waitFor();
    await inspector.getByText("≈ DIN 125 A", { exact: true }).waitFor();
    await inspector.getByText("Источники и ограничения", { exact: true }).tap();
    await checkBounds(page, "expanded passport 320");
    await inspector.getByText("Источники и ограничения", { exact: true }).tap();
    await checkBounds(page, "inspector 320");
    await checkTargets(page, "inspector 320");
    const size = inspector.getByRole("combobox", { name: "Под винт", exact: true });
    await size.selectOption("M12");
    await ready(page);
    assert.equal(await size.inputValue(), "M12");
    // Native dialog must isolate viewport keyboard shortcuts.
    await inspector.getByRole("button", { name: "Закрыть инспектор", exact: true }).focus();
    await page.keyboard.press("w");
    assert.equal(await page.evaluate(() => window.__stage.opts.wire), false);
    const downloadEvent = page.waitForEvent("download");
    await inspector.getByRole("button", { name: "STL", exact: true }).tap();
    assert.equal(await (await downloadEvent).failure(), null, "mobile STL download");
    await inspector.getByRole("button", { name: "JSON", exact: true }).first().tap();
    await inspector.getByRole("button", { name: "Редактировать", exact: true }).tap();
    await checkBounds(page, "JSON editor 320");
    await checkTargets(page, "JSON editor 320");
    await inspector.getByRole("button", { name: "Отмена", exact: true }).tap();
    await inspector.getByRole("button", { name: "Параметры", exact: true }).tap();
    // Short landscape: export remains reachable through vertical scrolling.
    await page.setViewportSize({ width: 844, height: 390 });
    await checkBounds(page, "landscape inspector");
    await checkTargets(page, "landscape inspector");
    await inspector.getByRole("button", { name: "STL", exact: true }).scrollIntoViewIfNeeded();
    await inspector.getByRole("button", { name: "Закрыть инспектор", exact: true }).tap();
    // Backdrop dismissal, without changing desktop visibility preferences.
    await catalogButton.tap();
    await page.touchscreen.tap(830, 200);
    await catalog.waitFor({ state: "hidden" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "РАЗРЕЗ", exact: true }).tap();
    await checkBounds(page, "section toolbar");
    await checkTargets(page, "section toolbar");
    await page.getByRole("button", { name: "РАЗРЕЗ", exact: true }).tap();
    // Actual OrbitControls touch rotation and pinch zoom on the WebGL canvas.
    const session = await page.context().newCDPSession(page);
    const camera = () => page.evaluate(() => ({ position: window.__stage.camera.position.toArray(), distance: window.__stage.camera.position.distanceTo(window.__stage.controls.target) }));
    const before = await camera();
    const touch = async (type, points) => session.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
    await touch("touchStart", [[140, 340]]);
    await touch("touchMove", [[210, 380]]);
    await touch("touchEnd", []);
    const rotated = await camera();
    assert.notDeepEqual(rotated.position, before.position, "one-finger rotation");
    await touch("touchStart", [[130, 340], [230, 340]]);
    await touch("touchMove", [[90, 340], [270, 340]]);
    await touch("touchEnd", []);
    const zoomed = await camera();
    assert.ok(zoomed.distance < rotated.distance * 0.9, "two-finger pinch zoom");
    await session.detach();
    await page.getByRole("button", { name: "ISO", exact: true }).tap();
    const framing = await page.evaluate(() => {
      const stage = window.__stage;
      const Matrix = stage.camera.projectionMatrix.constructor;
      stage.camera.updateMatrixWorld();
      const projection = new Matrix().multiplyMatrices(stage.camera.projectionMatrix, stage.camera.matrixWorldInverse);
      const box = stage.bboxWire;
      const center = box.position, size = box.scale;
      const ndc = [];
      for (const x of [-0.5, 0.5]) for (const y of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) {
        ndc.push(center.clone().add(center.clone().set(x * size.x, y * size.y, z * size.z)).applyMatrix4(projection).toArray());
      }
      return ndc;
    });
    assert.ok(framing.every(([x, y]) => Math.abs(x) < 1 && Math.abs(y) < 1), "portrait ISO fits full model");
    await page.screenshot({ path: "out/browser-mobile.png" });
    await inspectorButton.tap();
    await page.screenshot({ path: "out/browser-mobile-inspector.png" });
    // Breakpoint transition closes top-layer panel and restores desktop columns.
    await page.setViewportSize({ width: 1440, height: 1000 });
    await inspector.waitFor({ state: "hidden" });
    await page.getByRole("complementary", { name: "Каталог деталей" }).waitFor();
    await page.getByRole("complementary", { name: "Параметры и экспорт" }).waitFor();
    assert.equal(await page.evaluate(() => window.__initialStage === window.__stage), true);
    // Compact open/close must not overwrite persisted desktop column preferences.
    await page.getByRole("button", { name: "Каталог", exact: true }).tap();
    await page.getByRole("complementary", { name: "Каталог деталей" }).waitFor({ state: "hidden" });
    await page.setViewportSize({ width: 390, height: 844 });
    await catalogButton.tap();
    await catalog.waitFor();
    await catalog.getByRole("button", { name: "Закрыть каталог", exact: true }).tap();
    await page.setViewportSize({ width: 1440, height: 1000 });
    await catalog.waitFor({ state: "hidden" });
    assert.equal(await page.getByRole("complementary", { name: "Каталог деталей" }).count(), 0, "desktop hidden preference survives mobile drawer");
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("partgen:prefs:v1")).showLeft), false);
    await page.getByRole("button", { name: "Каталог", exact: true }).tap();
    await page.getByRole("button", { name: "?", exact: true }).click();
    const help = page.getByRole("dialog", { name: "Горячие клавиши", exact: true });
    await help.waitFor();
    await page.keyboard.press("Escape");
    await help.waitFor({ state: "hidden" });
    assert.deepEqual(errors, [], "responsive UI has no uncaught errors");
    console.log("Responsive checks passed: 320/390/768/1024/1440/2560px, modal focus/Escape/backdrop, keyboard search, 44px targets, JSON, mobile STL, landscape, rotation/pinch, resize without renderer recreation.");
  } catch (error) {
    await page.screenshot({ path: "out/browser-responsive-failure.png" }).catch(() => {});
    throw error;
  } finally {
    await page.close();
  }
}
