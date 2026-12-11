import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

/** Real GPU compilation of all finishes, UI recoloring, highlights, clipping and portable GLB. */
export async function runMaterialChecks(browser, baseUrl) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const errors = [], reports = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.addInitScript(() => localStorage.setItem("partgen:prefs:v1", JSON.stringify({ quality: "standard" })));
  const ready = () => page.waitForFunction(() => [...document.querySelectorAll("button")].find((b) => b.textContent === "STL")?.disabled === false);
  try {
    for (const id of ["iso4017", "iso4032", "iso7089"]) {
      await page.goto(`${baseUrl}/?part=${id}`);
      await ready();
      const select = page.locator("aside").last().getByRole("combobox", { name: "Материал / покрытие", exact: true });
      for (const material of id === "iso7089" ? ["brass"] : ["zinc_clear", "zinc_yellow", "black_oxide", "stainless_a2"]) {
        const uuid = await page.evaluate(() => window.__stage.entries[0].meshes[0].geometry.uuid);
        await select.selectOption(material);
        await ready();
        const report = await page.evaluate(({ id, material }) => {
          const s = window.__stage, mesh = s.entries[0].meshes[0];
          s.center.set(0, 0, id === "iso4017" ? 3.2 : id === "iso4032" ? 4.2 : 1);
          s.radius = id === "iso7089" ? 15 : 10;
          s.flat = true; // orthographic camera, NOT material.flatShading
          s.setView("iso"); s.snapshot();
          return { id, material, uuid: mesh.geometry.uuid, applied: mesh.material.userData.id, shader: mesh.material.customProgramCacheKey() };
        }, { id, material });
        assert.equal(report.uuid, uuid, "recolor must reuse geometry");
        assert.equal(report.applied, material);
        assert.equal(report.shader, "parts-material-process-v2");
        reports.push(report);
        await page.locator(".viewport").screenshot({ path: `out/browser-material-${id}-${material}.png` });
      }
      if (id === "iso4017") {
        await select.selectOption("zinc_yellow"); await ready();
        const downloadEvent = page.waitForEvent("download");
        await page.getByRole("button", { name: "GLB", exact: true }).click();
        const download = await downloadEvent;
        assert.equal(await download.failure(), null);
        const bytes = await readFile(await download.path());
        assert.equal(bytes.readUInt32LE(0), 0x46546c67);
        const gltf = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString("utf8"));
        const material = gltf.materials[0];
        assert.equal(material.pbrMetallicRoughness.roughnessFactor, 0.27);
        assert.equal(material.extensions.KHR_materials_clearcoat.clearcoatFactor, 0.2);
        assert.deepEqual(material.extensions.KHR_materials_iridescence, {
          iridescenceFactor: 0.5, iridescenceIor: 1.5, iridescenceThicknessMinimum: 300, iridescenceThicknessMaximum: 420,
        });
        assert.ok(!JSON.stringify(gltf).includes("uMicro"), "GLB contains portable PBR, not custom viewport GLSL");
      }
    }
    // All catalog definitions through base/highlight and clipping on the real GPU.
    const coverage = await page.evaluate(() => {
      const s = window.__stage, meshes = s.entries.flatMap((e) => e.meshes);
      const saved = meshes.map((mesh) => mesh.material);
      const ids = Object.keys(s.materials.defs);
      for (const section of [false, true]) {
        s.materials.setOptions(false, section);
        for (const id of ids) for (const highlight of [false, true]) {
          for (const mesh of meshes) mesh.material = highlight ? s.materials.highlight(id) : s.materials.get(id);
          s.snapshot();
        }
      }
      s.materials.setOptions(false, false);
      meshes.forEach((mesh, i) => { mesh.material = saved[i]; });
      s.snapshot();
      return { ids, programs: s.renderer.info.programs.length };
    });
    assert.equal(coverage.ids.length, 21);
    assert.deepEqual(errors, [], "no shader compilation or browser errors");
    console.log("Material checks passed:", JSON.stringify({ reports, coverage, glb: "PBR/clearcoat/iridescence verified" }));
  } catch (error) {
    await page.screenshot({ path: "out/browser-material-failure.png" }).catch(() => {});
    throw error;
  } finally { await page.close(); }
}
