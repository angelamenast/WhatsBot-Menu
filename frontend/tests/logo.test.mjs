import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');

test('el logo es solo el símbolo y aparece en todos los layouts como icono', async () => {
  const logo = await read('../src/components/common/Logo.astro');
  assert.match(logo, /src="\/logo\.png"/);
  assert.doesNotMatch(logo, />\s*Tremia\s*</);
  for (const layout of ['Layout', 'BillingLayout', 'CheckoutLayout', 'OrdersLayout', 'ProfileLayout', 'VinculacionWppLayout']) {
    assert.match(await read(`../src/layouts/${layout}.astro`), /rel="icon" type="image\/png" href="\/logo\.png"/, layout);
  }
});

test('dentro de la app el logo lleva al panel, no al inicio público (no parece un cierre de sesión)', async () => {
  assert.match(await read('../src/components/common/Logo.astro'), /href = "\/"/);
  assert.match(await read('../src/components/common/Sidebar.astro'), /<Logo href="\/orders" \/>/);
  assert.match(await read('../src/layouts/CheckoutLayout.astro'), /<Logo href="\/orders" \/>/);
});

test('con la sesión abierta, el inicio público muestra "Ir a mi panel" en vez de iniciar sesión', async () => {
  const navbar = await read('../src/components/common/Navbar.astro');
  assert.match(navbar, /data-user-only hidden href="\/orders"[^>]*>Ir a mi panel/);
  assert.match(navbar, /hasVerifiedSession\(\)/);
});
