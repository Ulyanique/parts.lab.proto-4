import { runBoltPairChecks } from "./browser/bolt-pair.mjs";
import { runPartLinkChecks } from "./browser/part-links.mjs";
import { runMaterialBridgeChecks } from "./browser/material-bridge.mjs";
import { runProcessChecks } from "./browser/processes.mjs";
import assert from "node:assert/strict";
import { runMaterialChecks } from "./browser/materials.mjs";
import { runShadingChecks } from "./browser/shading.mjs";
import { runResponsiveChecks } from "./browser/responsive.mjs";
import { mkdir, readFile } from "node:fs/promises";
import chromium, { inflate, setupLambdaEnvironment } from "@sparticuz/chromium";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { chromium as playwright } from "playwright-core";
import { preview } from "vite";

// Always test production output, including its actual emitted Worker asset.
const server = await preview({ preview: { host: "0.0.0.0", port: 4174, strictPort: true } });
let browser;
try {
  // Load the packaged shared libraries even outside AWS (minimal Linux sandboxes).
  if (process.platform === "linux") {
    const libs = await inflate(fileURLToPath(new URL("../bin/al2023.tar.br", import.meta.resolve("@sparticuz/chromium"))));
    setupLambdaEnvironment(join(libs, "lib"));
  }
  browser = await playwright.launch({ executablePath: await chromium.executablePath(), args: chromium.args, headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    localStorage.setItem("partgen:prefs:v1", JSON.stringify({ quality: "draft" }));
    window.__workerPaused = false;
    window.__workerDeliveries = [];
    window.__workerMessages = 0;
    const click = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      window.__downloadName = this.download;
      return click.call(this);
    };
    const NativeWorker = window.Worker;
    window.Worker = class {
      constructor(url, options) {
        this.inner = new NativeWorker(url, options);
        this.inner.onmessage = (event) => {
          window.__workerMessages++;
          if (event.data.ok) window.__lastBuild = event.data.result;
          const deliver = () => this.onmessage?.(event);
          if (window.__workerPaused) window.__workerDeliveries.push(deliver);
          else deliver();
        };
        this.inner.onerror = (event) => this.onerror?.(event);
        this.inner.onmessageerror = (event) => this.onmessageerror?.(event);
      }
      postMessage(value) { this.inner.postMessage(value); }
      terminate() { this.inner.terminate(); }
    };
  });
  await page.goto("http://localhost:4174/?part=iso7089");
  const stl = page.getByRole("button", { name: "STL", exact: true });
  await stl.waitFor();
  await page.waitForFunction(() => [...document.querySelectorAll("button")].find((b) => b.textContent === "STL")?.disabled === false);
  assert.ok(await page.evaluate(() => window.__workerMessages > 0), "must use real production worker, not fallback");

  await page.evaluate(() => { window.__workerPaused = true; });
  const size = page.locator("aside").last().getByRole("combobox").nth(1);
  await size.selectOption("M12");
  assert.equal(await stl.isDisabled(), true, "stale export must be disabled immediately");
  await page.getByRole("status").waitFor();
  await page.waitForFunction(() => window.__workerDeliveries.length > 0);
  // A second edit cancels the first worker. Deliver its stale response afterwards.
  await size.selectOption("M16");
  assert.equal(await stl.isDisabled(), true);
  await page.waitForFunction(() => window.__workerDeliveries.length > 1);
  await page.evaluate(() => { window.__workerDeliveries.shift()(); });
  assert.equal(await stl.isDisabled(), true, "obsolete response must not unlock exports");
  await page.evaluate(() => {
    window.__workerPaused = false;
    window.__workerDeliveries.splice(0).forEach((deliver) => deliver());
  });
  await page.waitForFunction(() => [...document.querySelectorAll("button")].find((b) => b.textContent === "STL")?.disabled === false);
  const downloaded = page.waitForEvent("download");
  await stl.click();
  const download = await downloaded;
  assert.equal(await download.failure(), null);
  assert.ok((await page.evaluate(() => window.__downloadName)).includes("16"), `download must reflect latest size: ${await page.evaluate(() => window.__downloadName)}`);

  const bytes = await readFile(await download.path());
  const stlData = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const triangles = stlData.getUint32(80, true);
  assert.equal(bytes.length, 84 + triangles * 50, "valid binary STL layout");
  let minX = Infinity, maxX = -Infinity;
  for (let i = 0; i < triangles; i++) {
    for (let v = 0; v < 3; v++) {
      const x = stlData.getFloat32(84 + i * 50 + 12 + v * 12, true);
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
    }
  }
  assert.ok(Math.abs(maxX - minX - 30) < 0.1, "downloaded M16 washer must have 30 mm outer diameter");

  // Rebuild on one renderer: WeakMap/GC alone must not retain old GPU buffers.
  const memory = [];
  for (const value of ["M10", "M12", "M16", "M10", "M12", "M16", "M10", "M12", "M16"]) {
    await size.selectOption(value);
    await page.waitForFunction(() => [...document.querySelectorAll("button")].find((b) => b.textContent === "STL")?.disabled === false);
    memory.push(await page.evaluate(() => {
      const stage = window.__stage;
      stage.snapshot();
      return { ...stage.renderer.info.memory };
    }));
  }
  assert.ok(memory.every((sample) => sample.geometries === memory[0].geometries), `geometry plateau: ${JSON.stringify(memory)}`);
  assert.ok(memory.every((sample) => sample.textures === memory[0].textures), `texture plateau: ${JSON.stringify(memory)}`);

  // Production Stage teardown/remount, including simultaneous viewers and shared inputs.
  const lifecycle = await page.evaluate(async () => {
    const original = window.__stage;
    const Stage = original.constructor;
    const Matrix = original.entries[0].base.constructor;
    const result = { ...window.__lastBuild, instances: window.__lastBuild.instances.map((ins) => ({ ...ins, matrix: new Matrix().fromArray(ins.matrix) })) };
    const defs = original.materials.defs;
    const opts = { wire: true, section: "y", sectionPos: 0, explode: 0, bbox: true };
    const mount = () => {
      const host = document.createElement("div");
      host.style.cssText = "position:fixed;left:0;top:0;width:320px;height:240px";
      document.body.append(host);
      const stage = new Stage(host);
      stage.setMaterialDefs(defs);
      stage.applyOptions(opts);
      stage.setModel(result, true);
      stage.setHover(result.instances[0].group);
      stage.snapshot();
      return { stage, host };
    };
    const first = mount(), second = mount();
    const geo = first.stage.entries[0].meshes[0].geometry;
    const otherGeo = second.stage.entries[0].meshes[0].geometry;
    let geoDisposals = 0, otherDisposals = 0, envDisposals = 0, textureDisposals = 0, shadowDisposals = 0;
    geo.addEventListener("dispose", () => geoDisposals++);
    otherGeo.addEventListener("dispose", () => otherDisposals++);
    first.stage.environment.addEventListener("dispose", () => envDisposals++);
    first.stage.light.shadow.map.addEventListener("dispose", () => shadowDisposals++);
    const texture = first.stage.entries[0].meshes[0].material.roughnessMap;
    texture?.addEventListener("dispose", () => textureDisposals++);
    const sharedWithinStage = first.stage.entries[0].caps[0].geometry === geo;
    first.stage.setModel(result, false); // recolor/identity reuse must not release live buffers
    const beforeDispose = geoDisposals;
    first.stage.dispose(); first.stage.dispose();
    first.host.remove();
    second.stage.snapshot();
    const secondAlive = second.stage.renderer.info.memory.geometries > 0 && otherDisposals === 0;
    second.stage.dispose(); second.host.remove();
    const remount = mount();
    const remounted = remount.stage.renderer.info.memory.geometries > 0;
    remount.stage.dispose(); remount.host.remove();
    // Retained disposed Stage must not continue its animation loop.
    let frames = 0;
    first.stage.renderer.render = () => { frames++; };
    first.stage.dirty = true;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    return { sharedWithinStage, independent: geo !== otherGeo, beforeDispose, geoDisposals, otherDisposals, envDisposals, shadowDisposals, textureDisposals, hadTexture: Boolean(texture), secondAlive, remounted, frames };
  });
  assert.equal(lifecycle.sharedWithinStage, true);
  assert.equal(lifecycle.independent, true);
  assert.equal(lifecycle.beforeDispose, 0);
  assert.equal(lifecycle.geoDisposals, 1);
  assert.equal(lifecycle.otherDisposals, 1);
  assert.equal(lifecycle.envDisposals, 1);
  assert.equal(lifecycle.shadowDisposals, 1);
  assert.equal(lifecycle.textureDisposals, lifecycle.hadTexture ? 1 : 0);
  assert.equal(lifecycle.secondAlive, true);
  assert.equal(lifecycle.remounted, true);
  assert.equal(lifecycle.frames, 0);
  console.log("GPU lifecycle:", JSON.stringify({ memory, lifecycle }));

  await page.getByRole("button", { name: "JSON", exact: true }).first().click();
  await page.getByRole("button", { name: "Редактировать", exact: true }).click();
  const editor = page.getByRole("textbox").last();
  const original = await editor.inputValue();
  await editor.fill('{"id":"iso7089"}');
  await page.getByRole("button", { name: "Применить", exact: true }).click();
  await page.getByText(/required property/).waitFor();
  assert.equal(await stl.isDisabled(), false, "invalid JSON must not replace the current definition");

  const badPassport = JSON.parse(original);
  badPassport.standards = badPassport.standards.map((ref) => ({ ...ref, rel: "≈" }));
  await editor.fill(JSON.stringify(badPassport));
  await page.getByRole("button", { name: "Применить", exact: true }).click();
  await page.getByText(/требуется ровно один основной стандарт/).waitFor();
  assert.equal(await stl.isDisabled(), false, "invalid passport must not replace the current definition");

  const badGeometry = JSON.parse(original);
  badGeometry.bodies[0].solid = { type: "thread", major: 10, pitch: 0, z0: 0, z1: 10 };
  await editor.fill(JSON.stringify(badGeometry));
  await page.getByRole("button", { name: "Применить", exact: true }).click();
  await page.getByText("Ошибка генерации", { exact: true }).waitFor();
  assert.equal(await stl.isDisabled(), true, "failed build must not export the preceding successful model");
  assert.equal(await page.getByRole("button", { name: "PNG", exact: true }).isDisabled(), true);
  await page.getByRole("button", { name: "Состав", exact: true }).click();
  assert.equal(await page.getByRole("button", { name: "CSV", exact: true }).isDisabled(), true);
  await page.getByRole("button", { name: "JSON", exact: true }).first().click();
  await page.getByRole("button", { name: "Сбросить", exact: true }).click();
  await page.waitForFunction(() => [...document.querySelectorAll("button")].find((b) => b.textContent === "STL")?.disabled === false);
  // Exercise actual CSG/WASM in the production worker, not just the plain washer.
  for (const id of ["iso4017", "bearing_dgbb", "bearing_thrust"]) {
    await page.goto(`http://localhost:4174/?part=${id}`);
    await page.waitForFunction(() => [...document.querySelectorAll("button")].find((b) => b.textContent === "STL")?.disabled === false);
    assert.ok(await page.evaluate(() => window.__stage.renderer.info.memory.geometries > 0), `${id}: visible rendered geometry`);
    assert.equal(await page.getByText("Ошибка генерации", { exact: true }).count(), 0);
  }
  await mkdir("out", { recursive: true });
  await page.screenshot({ path: "out/browser-geometry.png" });
  await runPartLinkChecks(browser, "http://localhost:4174");
  await runBoltPairChecks(browser, "http://localhost:4174");
  await runResponsiveChecks(browser, "http://localhost:4174");
  await runShadingChecks(browser, "http://localhost:4174");
  await runMaterialBridgeChecks(browser, "http://localhost:4174");
  await runMaterialChecks(browser, "http://localhost:4174");
  await runProcessChecks(browser, "http://localhost:4174");
  // The no-Worker fallback must load the same kernel, not a second boolean engine.
  await page.addInitScript(() => { window.Worker = undefined; });
  await page.goto("http://localhost:4174/?part=iso4017");
  await page.waitForFunction(() => [...document.querySelectorAll("button")].find((b) => b.textContent === "STL")?.disabled === false);
  assert.equal(await page.evaluate(() => window.__workerMessages), 0);
  assert.deepEqual(errors, [], "no uncaught browser errors");
  console.log("Browser checks passed: production Worker, stale responses, export freshness/download, JSON rejection, build failure/recovery, CSG/WASM in worker and fallback, GPU plateau and Stage teardown/remount.");
} finally {
  await browser?.close();
  await new Promise((resolve, reject) => server.httpServer.close((error) => error ? reject(error) : resolve()));
}
