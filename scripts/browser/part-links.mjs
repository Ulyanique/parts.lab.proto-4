import assert from "node:assert/strict";

/** Actual production app: cold start, live hash, history, query writer and reload. */
export async function runPartLinkChecks(browser, baseUrl) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.addInitScript(() => {
    localStorage.setItem("partgen:prefs:v1", JSON.stringify({ quality: "draft" }));
    Object.defineProperty(navigator, "clipboard", { configurable: true,
      value: { writeText: async text => { window.__copiedPartLink = text; } } });
  });
  const ready = () => page.waitForFunction(() => [...document.querySelectorAll("button")].find(b => b.textContent === "STL")?.disabled === false);
  const size = page.getByRole("combobox", { name: "Под винт", exact: true });
  const material = page.getByRole("combobox", { name: "Материал / покрытие", exact: true });
  const expectSize = value => page.waitForFunction(value => document.querySelector('select[aria-label="Под винт"]')?.value === value, value);
  try {
    await page.goto(`${baseUrl}/?part=iso4017#iso7089?size=M12&m_main=brass`);
    await expectSize("M12"); await ready();
    assert.equal(await material.inputValue(), "brass", "hash slot applied without query leakage");
    assert.equal(new URL(page.url()).hash, "#iso7089?size=M12&m_main=brass", "reader must not rewrite pasted links");
    await page.evaluate(() => { window.__linkStage = window.__stage; location.hash = "#iso7089?size=M16"; });
    await expectSize("M16"); await ready();
    assert.equal(await material.inputValue(), "zinc_clear", "live link replaces target slots, not a partial merge");
    assert.ok(await page.evaluate(() => window.__stage === window.__linkStage), "live link retains Stage");
    const historyLength = await page.evaluate(() => history.length);
    await page.getByRole("button", { name: "Ссылка", exact: true }).click();
    const copied = await page.evaluate(() => window.__copiedPartLink);
    assert.equal(new URL(copied).hash, "", "copied query must not retain authoritative old hash");
    assert.equal(new URL(copied).searchParams.get("p.size"), "M16");
    assert.equal(await page.evaluate(() => history.length), historyLength, "copy uses replaceState");
    await page.reload(); await expectSize("M16"); await ready();
    assert.equal(await material.inputValue(), "zinc_clear");

    // Real browser Back triggers popstate: return from hash to a query-only entry.
    await page.goto(`${baseUrl}/?part=iso7089&p.size=M12`);
    await expectSize("M12"); await ready();
    await page.evaluate(() => { location.hash = "#iso7089?size=M20"; });
    await expectSize("M20"); await ready();
    await page.goBack(); await expectSize("M12"); await ready();
    assert.equal(new URL(page.url()).hash, "");
    await page.goForward(); await expectSize("M20"); await ready();
    await page.evaluate(() => { location.hash = "#constructor?size=M10"; });
    await page.waitForFunction(() => location.hash.startsWith("#constructor"));
    // Wait past the asynchronous hashchange, then inspect the unchanged form.
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.equal(await size.inputValue(), "M20", "unknown/unsafe live ID preserves current state");
    await page.getByRole("button", { name: "Сброс", exact: true }).click();
    await expectSize("M10"); await ready();
    assert.equal(new URL(page.url()).hash, "", "reset removes stale hash too");
    await page.screenshot({ path: "out/browser-part-links.png" });

    await page.goto(`${baseUrl}/#%ZZ`); await ready();
    assert.equal(await page.getByRole("combobox", { name: "Резьба", exact: true }).inputValue(), "M10", "malformed cold link safely uses default part");
    assert.deepEqual(errors, []);
    console.log("Part link checks passed: hash/query precedence, live replacement, Stage preservation, query copy/reload, real Back/Forward, invalid ID, reset, malformed cold link.");
  } finally { await page.close(); }
}
