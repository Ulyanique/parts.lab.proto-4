import assert from "node:assert/strict";

/** Production Worker process buffers, real GPU patterns/anisotropy, coating attenuation. */
export async function runProcessChecks(browser, baseUrl) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = [], reports = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  await page.addInitScript(() => localStorage.setItem("partgen:prefs:v1", JSON.stringify({ quality: "standard" })));
  const ready = () => page.waitForFunction(() => [...document.querySelectorAll("button")].find((b) => b.textContent === "STL")?.disabled === false);
  try {
    for (const [id, expected] of [["iso4017", [1, 2, 6]], ["iso4032", [1, 2, 7]], ["iso7089", [9, 10]], ["dgbb_inner", [4]], ["dgbb_outer", [4]], ["iso2338", [3, 4]], ["ball", [5]]]) {
      await page.goto(`${baseUrl}/?part=${id}`); await ready();
      const report = await page.evaluate((id) => {
        const s = window.__stage, codes = new Set();
        for (const e of s.entries) for (const mesh of e.meshes) {
          const surface = mesh.geometry.getAttribute("surface");
          if (!surface || surface.count !== mesh.geometry.getAttribute("position").count) throw new Error("missing transferred render surface attribute");
          for (let t = 0; t < surface.count; t += 3) {
            if (surface.getX(t) !== surface.getX(t + 1) || surface.getX(t) !== surface.getX(t + 2)) throw new Error("mixed triangle codes");
            codes.add(surface.getX(t));
          }
        }
        if (id === "iso4017" || id === "iso4032") {
          s.center.set(0, 0, id === "iso4017" ? 3.2 : 4.2); s.radius = 10;
        }
        s.flat = true; s.setView("iso"); s.snapshot();
        return { id, codes: [...codes].sort((a, b) => a - b) };
      }, id);
      assert.deepEqual(report.codes, expected); reports.push(report);
      await page.locator(".viewport").screenshot({ path: `out/browser-process-${id}.png` });
    }
    // Use the same shape/light/camera to prove code 0 is neutral and cover=1 hides processes.
    const coverage = await page.evaluate(() => {
      const s = window.__stage, mesh = s.entries[0].meshes[0], surface = mesh.geometry.getAttribute("surface");
      const original = surface.array.slice(), material = mesh.material;
      const setCode = (code) => { surface.array.fill(code); surface.needsUpdate = true; return s.snapshot(); };
      mesh.material = s.materials.get("steel_plain");
      const neutral = setCode(0), changed = [];
      for (let code = 1; code <= 12; code++) changed.push(setCode(code) !== neutral);
      mesh.material = s.materials.get("bearing_ceramic");
      const hidden = setCode(0) === setCode(3);
      // Legacy definitions also compile with processes. No object micro is required.
      s.materials.setDefinitions({ legacy: { name: "Legacy", color: "#aaaaaa", metalness: 1, roughness: 0.3, density: 7850, micro: "none" } });
      mesh.material = s.materials.get("legacy"); setCode(3);
      surface.array.set(original); surface.needsUpdate = true;
      // This page closes immediately: don't render the disposed pre-redefinition material again.
      return { changed, hidden, hadOriginalMaterial: Boolean(material) };
    });
    assert.ok(coverage.changed.every(Boolean), "all twelve process codes must affect a bare-metal render");
    assert.equal(coverage.hidden, true, "cover=1 removes both process roughness and anisotropy");
    assert.deepEqual(errors, [], "no shader/WebGL errors");
    console.log("Process checks passed:", JSON.stringify({ reports, coverage }));
  } catch (error) {
    await page.screenshot({ path: "out/browser-process-failure.png" }).catch(() => {}); throw error;
  } finally { await page.close(); }
}
