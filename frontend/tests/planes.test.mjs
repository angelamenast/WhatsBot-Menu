import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const js = ts.transpileModule(await read('../src/services/plan-cards.ts'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const { planFeatures, periodLabel, isAnnual, sortPlans } = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));

const basico = { id: 'b', nombre: 'Básico', precio: 15000, limiteMensajes: 1000, limiteTokens: null, duracionMeses: 1 };
const pro = { id: 'p', nombre: 'Pro', precio: 35000, limiteMensajes: null, limiteTokens: null, duracionMeses: 1 };

test('los beneficios del plan salen de sus datos: límite de mensajes o ilimitados', () => {
  assert.equal(planFeatures(basico)[0], 'Hasta 1.000 mensajes al mes');
  assert.equal(planFeatures(pro)[0], 'Mensajes ilimitados');
});
test('periodo y orden de los planes según la API', () => {
  assert.equal(periodLabel(basico), 'mes');
  assert.equal(periodLabel({ ...pro, duracionMeses: 12 }), 'año');
  assert.equal(isAnnual({ ...pro, duracionMeses: 12 }), true);
  assert.deepEqual(sortPlans([pro, basico]).map(plan => plan.id), ['b', 'p']);
});
test('el home y el checkout no tienen planes, precios ni pruebas gratis escritos a mano', async () => {
  for (const file of ['../src/components/home/Pricing.astro', '../src/components/home/Hero.astro', '../src/components/checkout/PricingSection.astro', '../src/components/checkout/OrderSummary.astro', '../src/components/checkout/PaymentSummary.astro']) {
    const source = await read(file);
    assert.doesNotMatch(source, /prueba gratis|14 días|Starter|Enterprise|Low Cost|High Cost|\$29|WhatsBot/i, file);
  }
  assert.match(await read('../src/components/home/Pricing.astro'), /platform\.plans\(\)/);
});
test('la barra pública está en español', async () => {
  const navbar = await read('../src/components/common/Navbar.astro');
  assert.doesNotMatch(navbar, />\s*(Product|Solutions|Pricing|Resources|Log In|Get Started)\s*</);
});
