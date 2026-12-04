import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const fixtures = await Promise.all(["matgen-plastic", "procmat-bubble", "procmat-carpaint"].map(async (name) => JSON.parse(await readFile(`standards/fixtures/material-bridge/${name}.json`, "utf8"))));
const linear = (hex) => hex.slice(1).match(/../g).map((c) => parseInt(c, 16) / 255).map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

/** Реальные source JSON → подтверждённый partial look → renderer и GLB, без подмены массы. */
export async function runMaterialBridgeChecks(browser, baseUrl) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const errors = [], reports = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.addInitScript(() => localStorage.setItem("partgen:prefs:v1", JSON.stringify({ quality: "draft" })));
  const ready = () => page.waitForFunction(() => [...document.querySelectorAll("button")].find((b) => b.textContent === "GLB")?.disabled === false);
  const download = async (label) => {
    const event = page.waitForEvent("download"); await page.getByRole("button", { name: label, exact: true }).click();
    const file = await event; assert.equal(await file.failure(), null); return readFile(await file.path());
  };
  try {
    await page.goto(`${baseUrl}/?part=iso4017`); await ready();
    await page.evaluate(() => {
      const s = window.__stage, mesh = s.entries[0].meshes[0], id = mesh.userData.mat;
      window.__bridgeBefore = { stage: s, geometry: mesh.geometry, density: s.materials.defs[id].density,
        roughness: mesh.material.roughness, color: s.materials.defs[id].color,
        mass: [...document.querySelectorAll(".label")].find((e) => e.textContent === "Масса").nextElementSibling.textContent };
    });
    const panel = page.getByTestId("material-bridge");
    await panel.locator("summary").click();
    for (let i = 0; i < fixtures.length; i++) {
      await page.getByLabel("Пример mat.lab", { exact: true }).selectOption(String(i));
      await page.getByRole("button", { name: "Проверить материал LABS", exact: true }).click();
      const apply = page.getByRole("button", { name: "Применить внешний вид LABS", exact: true });
      assert.equal(await apply.isDisabled(), true);
      await page.getByTestId("bridge-report").getByText(/engineering:|engineering.*Плотность/).waitFor();
      await page.getByLabel("Принимаю потери и частичный вид", { exact: true }).check();
      await apply.click();
      const report = await page.evaluate(() => {
        const s = window.__stage, b = window.__bridgeBefore, mesh = s.entries[0].meshes[0], d = s.materials.defs[mesh.userData.mat];
        s.snapshot();
        return { sameStage: s === b.stage, sameGeometry: mesh.geometry === b.geometry, density: d.density,
          initialDensity: b.density, mass: [...document.querySelectorAll(".label")].find((e) => e.textContent === "Масса").nextElementSibling.textContent,
          initialMass: b.mass, roughness: mesh.material.roughness, initialRoughness: b.roughness, color: d.color,
          metalness: mesh.material.metalness, clearcoat: mesh.material.clearcoat, iridescence: mesh.material.iridescence, micro: d.micro, cover: d.cover };
      });
      assert.equal(report.sameStage, true); assert.equal(report.sameGeometry, true);
      assert.equal(report.density, report.initialDensity); assert.equal(report.mass, report.initialMass);
      assert.equal(report.micro, "none"); assert.equal(report.cover, 1);
      if (i === 0) { assert.equal(report.color, "#d11d2a"); assert.equal(report.clearcoat, 0.6); assert.equal(report.roughness, report.initialRoughness); }
      if (i === 1) { assert.equal(report.iridescence, 1); assert.equal(report.roughness, 0); assert.equal(report.color, "#ffffff"); }
      if (i === 2) { assert.equal(report.color, await page.evaluate(() => window.__bridgeBefore.color)); assert.equal(report.clearcoat, 1); }
      const bytes = await download("GLB");
      const gltf = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString("utf8"));
      const m = gltf.materials[0], pbr = m.pbrMetallicRoughness;
      assert.equal(pbr.roughnessFactor ?? 1, report.roughness);
      assert.equal(pbr.metallicFactor ?? 1, report.metalness);
      (pbr.baseColorFactor ?? [1, 1, 1, 1]).slice(0, 3).forEach((c, j) => assert.ok(Math.abs(c - linear(report.color)[j]) < 1e-6));
      assert.equal(m.extensions?.KHR_materials_clearcoat?.clearcoatFactor ?? 0, report.clearcoat);
      if (i === 1) assert.deepEqual(m.extensions.KHR_materials_iridescence, { iridescenceFactor: 1, iridescenceIor: 1.33, iridescenceThicknessMinimum: 200, iridescenceThicknessMaximum: 800 });
      assert.equal(m.extensions?.KHR_materials_transmission, undefined, "unsupported glass transparency is not fabricated");
      assert.ok(!gltf.textures && !gltf.images, "constant subset is not baked maps");
      const source = JSON.parse((await download("Скачать исходный envelope LABS")).toString("utf8"));
      assert.deepEqual(source, fixtures[i], "source graph survives unchanged");
      await page.locator(".viewport").screenshot({ path: `out/browser-bridge-${i}.png` });
      reports.push({ source: fixtures[i].id, ...report });
      await page.getByRole("button", { name: "Убрать внешний вид LABS", exact: true }).click();
    }
    // Invalid and unacknowledged drafts leave the active look intact.
    await page.getByLabel("Пример mat.lab", { exact: true }).selectOption("0");
    await page.getByRole("button", { name: "Проверить материал LABS", exact: true }).click();
    await page.getByLabel("Принимаю потери и частичный вид", { exact: true }).check();
    await page.getByRole("button", { name: "Применить внешний вид LABS", exact: true }).click();
    await page.getByLabel("JSON материала LABS", { exact: true }).fill('{"schema":"procmat/1"}');
    await page.getByRole("button", { name: "Проверить материал LABS", exact: true }).click();
    await page.getByRole("alert").waitFor();
    assert.equal(await page.evaluate(() => window.__stage.entries[0].meshes[0].material.clearcoat), 0.6);
    assert.equal(await page.getByRole("button", { name: "Применить внешний вид LABS", exact: true }).count(), 0);
    await page.getByRole("button", { name: "Убрать внешний вид LABS", exact: true }).click();
    assert.equal(await page.evaluate(() => window.__stage.materials.defs[window.__stage.entries[0].meshes[0].userData.mat].color), await page.evaluate(() => window.__bridgeBefore.color));
    // A look change alone must cancel an asynchronous GLB download (same engineering result).
    await page.getByLabel("Пример mat.lab", { exact: true }).selectOption("0");
    await page.getByRole("button", { name: "Проверить материал LABS", exact: true }).click();
    await page.getByLabel("Принимаю потери и частичный вид", { exact: true }).check();
    await page.getByRole("button", { name: "Применить внешний вид LABS", exact: true }).click();
    const staleDownloads = await page.evaluate(async () => {
      let count = 0;
      const original = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function () { count++; return original.call(this); };
      try {
        [...document.querySelectorAll("button")].find((b) => b.textContent === "GLB").click();
        [...document.querySelectorAll("button")].find((b) => b.textContent === "Убрать внешний вид LABS").click();
        await new Promise((resolve) => setTimeout(resolve, 120));
        return count;
      } finally { HTMLAnchorElement.prototype.click = original; }
    });
    assert.equal(staleDownloads, 0, "appearance-only change invalidates GLB snapshot");
    // File import follows the same validation boundary, not a separate parser.
    await page.getByLabel("Файл материала LABS", { exact: true }).setInputFiles("standards/fixtures/material-bridge/procmat-bubble.json");
    await page.getByRole("button", { name: "Проверить материал LABS", exact: true }).click();
    assert.equal(await page.getByRole("button", { name: "Применить внешний вид LABS", exact: true }).isDisabled(), true);
    // Native files from each lab work only after explicitly selecting their dialect.
    for (const [source, format] of [[fixtures[0], "matgen/graph"], [fixtures[1], "procmat/graph"]]) {
      await page.getByLabel("Формат материала LABS", { exact: true }).selectOption(format);
      await page.getByLabel("Файл материала LABS", { exact: true }).setInputFiles({ name: "native.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(source.native.document)) });
      await page.getByRole("button", { name: "Проверить материал LABS", exact: true }).click();
      await page.getByTestId("bridge-report").getByText(/external@revision не указан/).waitFor();
      assert.equal(await page.getByRole("button", { name: "Применить внешний вид LABS", exact: true }).isDisabled(), true);
    }
    await page.screenshot({ path: "out/browser-bridge-inspector.png" });
    // The new controls must remain usable inside the existing compact inspector drawer.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "Инспектор", exact: true }).click();
    const mobilePanel = page.getByRole("dialog", { name: "Инспектор", exact: true });
    await mobilePanel.getByTestId("material-bridge").locator("summary").click();
    await mobilePanel.getByLabel("Пример mat.lab", { exact: true }).selectOption("0");
    await mobilePanel.getByRole("button", { name: "Проверить материал LABS", exact: true }).click();
    await mobilePanel.getByLabel("Принимаю потери и частичный вид", { exact: true }).check();
    await mobilePanel.getByRole("button", { name: "Применить внешний вид LABS", exact: true }).click();
    const mobileFit = await page.evaluate(() => {
      const d = document.querySelector('dialog[open]');
      const small = [...d.querySelectorAll('button, select, textarea, summary, label:has(>input[type="checkbox"])')].filter((e) => e.checkVisibility()).filter((e) => e.getBoundingClientRect().height < 44);
      return { overflow: d.scrollWidth > d.clientWidth, small: small.map((e) => e.textContent.slice(0, 70)) };
    });
    assert.equal(mobileFit.overflow, false); assert.deepEqual(mobileFit.small, []);
    await page.screenshot({ path: "out/browser-bridge-mobile.png" });
    await mobilePanel.getByRole("button", { name: "Сброс", exact: true }).click();
    assert.equal(await mobilePanel.getByRole("button", { name: "Убрать внешний вид LABS", exact: true }).count(), 0, "general reset clears the visual override");
    await page.keyboard.press("Escape");
    await page.reload(); await ready();
    assert.equal(await page.locator(".viewport-heading").getByText(/LABS partial/).count(), 0, "session-only look is not restored from storage");
    assert.deepEqual(errors, []);
    console.log("LABS bridge checks passed:", JSON.stringify({ reports, preservation: "mass/density/Stage/geometry; source round-trip; invalid imports atomic" }));
  } catch (e) { await page.screenshot({ path: "out/browser-bridge-failure.png" }).catch(() => {}); throw e; }
  finally { await page.close(); }
}
