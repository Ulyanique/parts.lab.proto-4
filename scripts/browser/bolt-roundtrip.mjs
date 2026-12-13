import assert from 'node:assert/strict';
import { checkBoltEvidence } from './bolt-evidence.mjs';

/** Two original production apps. Observe Worker messages without modifying deliveries or payloads. */
export async function runBoltRoundtrip(browser, { localUrl, peerUrl, profile, peerHash, out }) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1100 } });
  const errors = [];
  try {
    const local = await context.newPage(), peer = await context.newPage();
    for (const [name, page] of [['local', local], ['peer', peer]]) {
      page.on('pageerror', error => errors.push(`${name}: ${error.message}`));
      page.on('console', message => { if (message.type() === 'error') errors.push(`${name}: ${message.text()}`); });
      await page.addInitScript(() => {
        localStorage.setItem('partgen:prefs:v1', JSON.stringify({ quality: 'draft' }));
        const Native = window.Worker;
        window.Worker = class extends Native {
          constructor(...args) {
            super(...args);
            this.addEventListener('message', event => {
              if (event.data.type === 'built') window.__pairPeer = event.data.report;
              if (event.data.ok && event.data.result) window.__pairLocal = event.data.result;
            });
          }
        };
        Object.defineProperty(navigator, 'clipboard', { configurable: true,
          value: { writeText: async text => { window.__pairCopied = text; } } });
      });
    }
    const ready = () => local.waitForFunction(() => window.__pairLocal && [...document.querySelectorAll('button')].find(b => b.textContent === 'STL')?.disabled === false);
    await local.goto(`${localUrl}/?part=iso4017`); await ready();
    const panel = local.getByTestId('bolt-pair');
    await panel.locator('summary').first().click();
    await checkBoltEvidence(panel);
    await panel.getByTestId('bolt-pair-evidence').screenshot({ path: `${out}/evidence.png` });
    await panel.getByTestId('bolt-pair-evidence').locator('summary').click();
    await panel.getByRole('button', { name: 'Копировать hash для proto-3', exact: true }).click();
    const outgoing = await local.evaluate(() => window.__pairCopied);
    assert.equal(outgoing, peerHash, 'use actual local UI copy, not an invented compatible peer URL');
    await peer.goto(`${peerUrl}/${outgoing}`);
    await peer.waitForFunction(() => window.__pairPeer, null, { timeout: 60000 });
    const peerReport = await peer.evaluate(() => window.__pairPeer);
    assert.deepEqual(peerReport.params, profile.peer.params);
    assert.ok(peerReport.triangles > 0 && peerReport.mass > 0 && peerReport.volume > 0);
    assert.equal(await peer.getByRole('combobox', { name: 'Резьба', exact: true }).inputValue(), 'M10');
    assert.equal(await peer.getByRole('spinbutton', { name: /Длина l/ }).inputValue(), '40');
    assert.equal(await peer.getByRole('combobox', { name: 'Класс прочности', exact: true }).inputValue(), '8.8');
    assert.equal(await peer.getByRole('combobox', { name: 'Материал / покрытие', exact: true }).inputValue(), 'zinc');
    const peerCanvas = peer.locator('canvas').first();
    assert.ok(await peerCanvas.isVisible());
    const canvasBox = await peerCanvas.boundingBox();
    assert.ok(canvasBox.width > 100 && canvasBox.height > 100, 'actual visible peer viewer');
    const peerDensity = peerReport.mass / peerReport.volume * 1e6;
    assert.ok(Math.abs(peerDensity - profile.densityKgM3) < 1e-6, 'rendered peer report uses intended density');
    const dimensions = {};
    for (const [key, expected] of Object.entries(profile.dimensionsMm)) {
      const dim = peerReport.dims.find(d => d.id === key);
      assert.ok(dim, `peer displayed dimension ${key}`);
      dimensions[key] = Number(dim.value);
      assert.equal(dimensions[key], expected);
    }
    await peer.getByRole('button', { name: 'Ссылка', exact: true }).click();
    const copiedPeer = await peer.evaluate(() => window.__pairCopied);
    assert.equal(new URL(copiedPeer).hash, '#iso4017?size=M10&l=40');
    // Copied abbreviated peer URL must work in its own app on reload.
    await peer.reload();
    await peer.waitForFunction(() => window.__pairPeer, null, { timeout: 60000 });
    assert.deepEqual(await peer.evaluate(() => window.__pairPeer.params), profile.peer.params);
    await peer.screenshot({ path: `${out}/proto3.png` });
    // Actual peer-native writer result is ambiguous at our explicit transfer boundary.
    const input = panel.getByLabel('Ссылка болта proto-3', { exact: true });
    const check = panel.getByRole('button', { name: 'Проверить ссылку болта', exact: true });
    const apply = panel.getByRole('button', { name: 'Применить конфигурацию болта LABS', exact: true });
    const before = await local.evaluate(() => ({ mass: window.__pairLocal.mass, volume: window.__pairLocal.volume }));
    await input.fill(copiedPeer); await check.click();
    assert.equal(await apply.isDisabled(), true);
    assert.equal(await panel.getByTestId('bolt-pair-report').count(), 0);
    await panel.getByRole('status').filter({ hasText: /grade.*finish/ }).waitFor();
    assert.deepEqual(await local.evaluate(() => ({ mass: window.__pairLocal.mass, volume: window.__pairLocal.volume })), before, 'refusal must be atomic');
    const refusal = await panel.getByRole('status').textContent();
    await panel.screenshot({ path: `${out}/short-link-refused.png` });
    // Recover by making the defaults explicit, not by adding an implicit alloy alias.
    await panel.getByRole('button', { name: 'Подготовить явный hash (8.8 / zinc)', exact: true }).click();
    assert.equal(await input.inputValue(), outgoing);
    assert.equal(await apply.isDisabled(), true, 'text preparation is not inspection or consent');
    assert.equal(await panel.getByTestId('bolt-pair-report').count(), 0);
    assert.deepEqual(await local.evaluate(() => ({ mass: window.__pairLocal.mass, volume: window.__pairLocal.volume })), before);
    await check.click();
    await panel.getByTestId('bolt-pair-report').waitFor();
    assert.equal(await apply.isDisabled(), true, 'inspection is not consent');
    await panel.getByLabel('Принимаю замену параметров и материала болта', { exact: true }).check();
    await apply.click(); await ready();
    const acceptedHash = new URL(local.url()).hash;
    await local.reload(); await ready();
    assert.equal(await local.getByRole('combobox', { name: 'Резьба', exact: true }).inputValue(), 'M10');
    assert.equal(await local.getByRole('combobox', { name: 'Длина l', exact: true }).inputValue(), '40');
    assert.equal(await local.getByRole('combobox', { name: 'Материал / покрытие', exact: true }).inputValue(), 'zinc_clear');
    const localReport = await local.evaluate(() => ({ massG: window.__pairLocal.mass, volumeMm3: window.__pairLocal.volume }));
    const localDensity = localReport.massG / localReport.volumeMm3 * 1e6;
    assert.ok(Math.abs(localDensity - profile.densityKgM3) < 1e-6);
    await local.screenshot({ path: `${out}/proto4.png` });
    assert.deepEqual(errors, [], 'no uncaught browser or shader/console errors in either app');
    return {
      checks: { historicalEvidencePanel: true, localUiCopy: true, peerColdBuildAndFields: true, peerNativeShareReload: true,
        abbreviatedPeerRefusedAtomically: true, explicitRecoveryWithConsent: true, localReload: true, bothDensityChecks: true },
      peer: { params: peerReport.params, dimensionsMm: dimensions, massG: peerReport.mass, volumeMm3: peerReport.volume,
        densityKgM3: peerDensity, triangles: peerReport.triangles, nativeCopiedHash: new URL(copiedPeer).hash, quality: 'original peer build defaults' },
      local: { ...localReport, densityKgM3: localDensity, acceptedHash, quality: 'draft' },
      difference: { massG: peerReport.mass - localReport.massG, volumeMm3: peerReport.volume - localReport.volumeMm3,
        meaning: 'Observed different geometry/tessellation policies; not a mass-equivalence assertion, accuracy ranking or certification.' },
      refusal, errors,
    };
  } finally { await context.close(); }
}
