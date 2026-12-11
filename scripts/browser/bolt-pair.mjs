import assert from "node:assert/strict";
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
  const ready = () => page.waitForFunction(() => [...document.querySelectorAll("button")].find(b => b.textContent === "STL")?.disabled === false);
  try {
    await page.goto(`${baseUrl}/?part=iso4017&p.size=M12&p.l=60&m.main=black_oxide`); await ready();
    const panel = page.getByTestId("bolt-pair");
    await panel.locator("summary").click();
    const apply = panel.getByRole("button", { name: "Применить конфигурацию болта LABS", exact: true });
    assert.equal(await apply.isDisabled(), true);
    assert.equal(await panel.getByRole("button", { name: "Копировать hash для proto-3", exact: true }).count(), 0, "no false export of unsupported current state");
    await page.evaluate(() => { window.__boltStage = window.__stage; });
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
    await panel.screenshot({ path: "out/browser-bolt-pair.png" });
    await page.reload(); await ready();
    assert.equal(await page.getByRole("combobox", { name: "Резьба", exact: true }).inputValue(), "M10", "accepted preset survives local native URL reload");
    assert.equal(await page.getByRole("combobox", { name: "Материал / покрытие", exact: true }).inputValue(), "zinc_clear");
    assert.deepEqual(errors, []);
    console.log("Bolt pair checks passed: explicit peer sample → inspection without mutation → consent → M10×40/zinc_clear local build/density7850, Stage retained, native peer hash copy, invalid grade atomic refusal, local URL reload.");
  } finally { await page.close(); }
}
