import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const js = ts.transpileModule(await read('../src/services/token-usage.ts'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const { describeUsage } = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));

const base = { planVigente: true, tokensUsados: 12500, limiteTokens: 50000, porcentajeUsado: 25, periodoInicio: '2026-11-20T17:00:00.000Z', periodoFin: '2026-12-20T17:00:00.000Z' };

test('con límite muestra usados, límite, lo que queda y la barra', () => {
  const view = describeUsage(base);
  assert.equal(view.used, '12.500');
  assert.equal(view.limit, '/ 50.000 tokens');
  assert.equal(view.bar, 25);
  assert.equal(view.tone, 'ok');
  assert.match(view.detail, /Te quedan 37\.500 tokens/);
  assert.match(view.period, /^Periodo del 20 (de )?nov\.? al 20 (de )?dic\.?$/);
});
test('avisa cerca del límite y al llegar a él', () => {
  assert.equal(describeUsage({ ...base, tokensUsados: 42000, porcentajeUsado: 84 }).tone, 'warning');
  const full = describeUsage({ ...base, tokensUsados: 51000, porcentajeUsado: 102 });
  assert.equal(full.tone, 'danger');
  assert.equal(full.bar, 100);
  assert.match(full.detail, /el agente deja de responder/);
});
test('sin límite no hay barra y sin plan no hay consumo', () => {
  const unlimited = describeUsage({ ...base, limiteTokens: null, porcentajeUsado: null });
  assert.equal(unlimited.limit, 'tokens · sin límite');
  assert.equal(unlimited.bar, null);
  const noPlan = describeUsage({ ...base, planVigente: false });
  assert.equal(noPlan.tone, 'muted');
  assert.equal(noPlan.period, 'Sin plan vigente');
});
