import assert from "node:assert/strict";

/** Real production buffers + reflective materials, not a flat-shaded screenshot workaround. */
export async function runShadingChecks(browser, baseUrl) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = [], reports = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  await page.addInitScript(() => localStorage.setItem("partgen:prefs:v1", JSON.stringify({ quality: "draft" })));
  const ready = () => page.waitForFunction(() => [...document.querySelectorAll("button")].find((b) => b.textContent === "STL")?.disabled === false);
  try {
    for (const id of ["iso4017", "iso4032"]) {
      await page.goto(`${baseUrl}/?part=${id}`);
      await ready();
      for (const [quality, label] of [["draft", "Черновик"], ["standard", "Стандарт"], ["fine", "Высокое"]]) {
        if (quality !== "draft") { await page.getByRole("button", { name: label, exact: true }).click(); await ready(); }
        const report = await page.evaluate((id) => {
          const stage = window.__stage;
          const mesh = stage.entries[0].meshes[0];
          const p = mesh.geometry.getAttribute("position"), n = mesh.geometry.getAttribute("normal");
          let top = -Infinity;
          for (let i = 0; i < p.count; i++) top = Math.max(top, p.getZ(i));
          let corners = 0, maxTiltDeg = 0;
          for (let i = 0; i < p.count; i += 3) {
            if (![i, i + 1, i + 2].every((index) => Math.abs(p.getZ(index) - top) < 1e-5)) continue;
            for (let k = 0; k < 3; k++) {
              maxTiltDeg = Math.max(maxTiltDeg, Math.acos(Math.max(-1, Math.min(1, n.getZ(i + k)))) * 180 / Math.PI);
              corners++;
            }
          }
          stage.center.set(0, 0, id === "iso4017" ? 3.2 : 4.2);
          stage.radius = 10;
          stage.flat = true;
          stage.setView("iso");
          stage.snapshot();
          return { corners, maxTiltDeg, flatShading: mesh.material.flatShading, wireframe: mesh.material.wireframe };
        }, id);
        assert.ok(report.corners > 0, `${id} ${quality}: planar top cap is present`);
        assert.ok(report.maxTiltDeg < 0.1, `${id} ${quality}: cap normals must not lean into 30-degree chamfer: ${JSON.stringify(report)}`);
        assert.equal(report.flatShading, false, "curved surfaces still use smooth shading");
        assert.equal(report.wireframe, false);
        reports.push({ id, quality, ...report });
        if (quality === "standard") await page.locator(".viewport").screenshot({ path: `out/browser-shading-${id}.png` });
      }
    }
    assert.deepEqual(errors, []);
    console.log("Shading checks passed:", JSON.stringify(reports));
  } catch (error) {
    await page.screenshot({ path: "out/browser-shading-failure.png" }).catch(() => {});
    throw error;
  } finally {
    await page.close();
  }
}
