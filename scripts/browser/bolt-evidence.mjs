import assert from 'node:assert/strict';

/** Shared local/two-app check: historical observations must not masquerade as current parity. */
export async function checkBoltEvidence(panel) {
  const evidence = panel.getByTestId('bolt-pair-evidence');
  const summary = evidence.locator('summary');
  await summary.focus();
  await summary.press('Enter');
  assert.equal(await evidence.getAttribute('open'), '');
  const table = evidence.getByRole('table', { name: /Наблюдения закреплённого примера — не текущий расчёт/ });
  await table.waitFor();
  for (const mass of ['31,323', '30,431', '30,523']) assert.ok((await table.textContent()).includes(mass));
  assert.ok((await evidence.textContent()).includes('не независимое внедрение'));
  assert.ok((await evidence.textContent()).includes('точность по нормативному изданию'));
  assert.equal(await evidence.evaluate(e => e.scrollWidth <= e.clientWidth + 1), true, 'evidence panel fits its column');
}
