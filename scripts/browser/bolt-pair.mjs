import assert from "node:assert/strict";
import { checkBoltEvidence } from "./bolt-evidence.mjs";
import { readFile } from "node:fs/promises";

const profile = JSON.parse(await readFile("standards/conformance/bolt-pair-v1/profile.json", "utf8"));
const peerHash = `#${profile.partId}?${new URLSearchParams(Object.entries(profile.peer.params).map(([k, v]) => [k, String(v)]))}`;

/** Local production UI for the explicitly mapped pair; this is not a peer browser run. */
export async function runBoltPairChecks(browser, baseUrl) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.addInitScript(() => {
    localStorage.setItem("partgen:prefs:v1", JSON.stringify({ quality: "draft" }));
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async text => { window.__boltCopied = text; } } });
  });
  const ready = async () => {
    try {
      // Full regression holds another live renderer; allow cold WASM builds the same budget as peer replay.
      await page.waitForFunction(() => [...document.querySelectorAll("button")].find(b => b.textContent === "STL")?.disabled === false, null, { timeout: 60000 });
    } catch (error) {
      console.error("Bolt UI readiness failure", { url: page.url(), errors, text: (await page.locator("body").innerText()).slice(-2500) });
      await page.screenshot({ path: "out/browser-bolt-readiness-failure.png" });
      throw error;
    }
  };
  try {
    await page.goto(`${baseUrl}/?part=iso4017&p.size=M12&p.l=60&m.main=black_oxide`); await ready();
    const panel = page.getByTestId("bolt-pair");
    await panel.locator("summary").first().click();
    const apply = panel.getByRole("button", { name: "Применить конфигурацию болта LABS", exact: true });
    assert.equal(await apply.isDisabled(), true);
    assert.equal(await panel.getByRole("button", { name: "Копировать hash для proto-3", exact: true }).count(), 0, "no false export of unsupported current state");
    await page.evaluate(() => { window.__boltStage = window.__stage; });
    await checkBoltEvidence(panel);
    assert.equal(await page.getByRole("combobox", { name: "Резьба", exact: true }).inputValue(), "M12", "historical evidence is not current state");
    await panel.getByTestId("bolt-pair-evidence").screenshot({ path: "out/browser-bolt-evidence.png" });
    await panel.getByTestId("bolt-pair-evidence").locator("summary").click();
    await panel.getByRole("button", { name: "Подставить проверенный пример proto-3", exact: true }).click();
    await panel.getByRole("button", { name: "Проверить ссылку болта", exact: true }).click();
    await panel.getByTestId("bolt-pair-report").waitFor();
    assert.equal(await page.getByRole("combobox", { name: "Резьба", exact: true }).inputValue(), "M12", "inspection must not mutate part");
    assert.equal(await apply.isDisabled(), true, "explicit confirmation required");
    await panel.getByLabel("Принимаю замену параметров и материала болта", { exact: true }).check();
    await apply.click();
    await page.waitForFunction(() => document.querySelector('select[aria-label="Резьба"]')?.value === "M10"); await ready();
    assert.equal(await page.getByRole("combobox", { name: "Длина l", exact: true }).inputValue(), "40");
    assert.equal(await page.getByRole("combobox", { name: "Материал / покрытие", exact: true }).inputValue(), "zinc_clear");
    assert.ok(await page.evaluate(() => window.__stage === window.__boltStage), "keep Stage while rebuilding local geometry");
    const geometryAndDensity = await page.evaluate(() => {
      const stage = window.__stage, mesh = stage.entries[0].meshes[0];
      return { density: stage.materials.defs[mesh.userData.mat].density, geometries: stage.renderer.info.memory.geometries };
    });
    assert.equal(geometryAndDensity.density, 7850);
    assert.ok(geometryAndDensity.geometries > 0);
    await panel.getByRole("button", { name: "Копировать hash для proto-3", exact: true }).click();
    assert.equal(await page.evaluate(() => window.__boltCopied), peerHash);
    assert.equal(await panel.getByLabel("Hash болта для proto-3", { exact: true }).inputValue(), peerHash);
    // Text edits invalidate previous verification/consent; unsupported grade is never applied.
    await panel.getByLabel("Ссылка болта proto-3", { exact: true }).fill(peerHash.replace("8.8", "10.9"));
    assert.equal(await apply.isDisabled(), true);
    await panel.getByRole("button", { name: "Проверить ссылку болта", exact: true }).click();
    assert.equal(await apply.isDisabled(), true);
    assert.equal(await panel.getByTestId("bolt-pair-report").count(), 0);
    assert.equal(await page.getByRole("combobox", { name: "Резьба", exact: true }).inputValue(), "M10");
    await panel.getByRole("status").filter({ hasText: /grade=8.8/ }).waitFor();
    const input = panel.getByLabel("Ссылка болта proto-3", { exact: true });
    const check = panel.getByRole("button", { name: "Проверить ссылку болта", exact: true });
    const recover = panel.getByRole("button", { name: "Подготовить явный hash (8.8 / zinc)", exact: true });
    assert.equal(await recover.count(), 0, "unsupported grade has no recovery shortcut");
    await input.fill("#iso4017?size=M10&l=40"); await check.click();
    await recover.waitFor();
    await input.fill("#iso4017?size=M10&l=60");
    assert.equal(await recover.count(), 0, "text edits clear the proposal");
    await input.fill("#iso4017?size=M10&l=40"); await check.click();
    await recover.click();
    assert.equal(await input.inputValue(), peerHash);
    assert.equal(await apply.isDisabled(), true);
    assert.equal(await panel.getByTestId("bolt-pair-report").count(), 0, "preparing text is not inspection");
    await check.click();
    assert.equal(await panel.getByRole("checkbox").isChecked(), false, "fresh consent required after recovery");
    assert.equal(await apply.isDisabled(), true);
    await panel.screenshot({ path: "out/browser-bolt-pair.png" });
    await page.reload(); await ready();
    assert.equal(await page.getByRole("combobox", { name: "Резьба", exact: true }).inputValue(), "M10", "accepted preset survives local native URL reload");
    assert.equal(await page.getByRole("combobox", { name: "Материал / покрытие", exact: true }).inputValue(), "zinc_clear");
    // The explanatory snapshot also fits the narrow modal inspector and remains keyboard operable.
    await page.setViewportSize({ width: 320, height: 720 });
    await page.getByRole("button", { name: "Инспектор", exact: true }).click();
    const mobilePanel = page.getByRole("dialog", { name: "Инспектор", exact: true }).getByTestId("bolt-pair");
    await mobilePanel.locator("summary").first().click();
    await checkBoltEvidence(mobilePanel);
    assert.equal(await page.locator("dialog[open]").evaluate(e => e.scrollWidth <= e.clientWidth + 1), true);
    await mobilePanel.getByTestId("bolt-pair-evidence").screenshot({ path: "out/browser-bolt-evidence-mobile.png" });
    assert.deepEqual(errors, []);
    console.log("Bolt pair checks passed: explicit peer sample → inspection without mutation → consent → M10×40/zinc_clear local build/density7850, Stage retained, native peer hash copy, invalid grade atomic refusal, local URL reload.");
  } finally { await page.close(); }
}
