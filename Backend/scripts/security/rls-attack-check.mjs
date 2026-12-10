// Prueba de ataque al Data API de Supabase (PostgREST) con la anon key.
// Comprueba si un usuario autenticado puede saltarse el backend y modificar
// directamente sus suscripciones, pagos, cuotas o su negocio.
//
// SOLO contra el proyecto de PRUEBAS. Lee Backend/.env.test:
//   SUPABASE_TEST_URL, SUPABASE_TEST_SERVICE_ROLE_KEY (ya existen)
//   SUPABASE_TEST_ANON_KEY (agregarla: Supabase → Project Settings → API → anon/publishable)
//
// Uso:  CONFIRM_TEST_PROJECT=yes npm run security:rls-check
// Sale con código 1 si algún caso T1–T5 es VULNERABLE o si T6 filtra datos de otro negocio.

import { existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const ENV_FILE = new URL('../../.env.test', import.meta.url);
if (existsSync(ENV_FILE)) process.loadEnvFile(ENV_FILE);

const url = process.env.SUPABASE_TEST_URL;
const serviceKey = process.env.SUPABASE_TEST_SERVICE_ROLE_KEY;
const anonKey = process.env.SUPABASE_TEST_ANON_KEY;

const faltantes = [
  ['SUPABASE_TEST_URL', url],
  ['SUPABASE_TEST_SERVICE_ROLE_KEY', serviceKey],
  ['SUPABASE_TEST_ANON_KEY', anonKey],
].filter(([, v]) => !v).map(([n]) => n);
if (faltantes.length) {
  console.error(`Faltan variables en .env.test: ${faltantes.join(', ')}`);
  process.exit(2);
}

console.log(`Proyecto destino: ${new URL(url).host}`);
if (process.env.CONFIRM_TEST_PROJECT !== 'yes') {
  console.error('Abortado: confirme que es el proyecto de PRUEBAS con CONFIRM_TEST_PROJECT=yes');
  process.exit(2);
}

const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, serviceKey, opts);
const sufijo = randomUUID().slice(0, 8);
const password = `Rls-${randomUUID()}`;
const creados = { authUsers: [], negocios: [], suscripciones: [], transacciones: [], contadores: [] };
const resultados = [];

const esBloqueo = (error) => Boolean(error); // permission denied / violación de RLS
const registrar = (caso, resultado, detalle = '') => resultados.push({ caso, resultado, detalle });

async function crearUsuarioConNegocio(rol) {
  const email = `rls-${rol}-${sufijo}@example.test`;
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw new Error(`No se pudo crear el usuario ${rol}: ${error.message}`);
  const userId = data.user.id;
  creados.authUsers.push(userId);

  const perfil = await admin.from('usuarios').upsert({ id: userId, nombre: `RLS ${rol}` }, { onConflict: 'id' });
  if (perfil.error) throw new Error(`usuarios (${rol}): ${perfil.error.message}`);

  const neg = await admin.from('negocios')
    .insert({ usuario_id: userId, nombre_negocio: `RLS ${rol} ${sufijo}`, estado: 'activo' })
    .select('id').single();
  if (neg.error) throw new Error(`negocios (${rol}): ${neg.error.message}`);
  creados.negocios.push(neg.data.id);
  return { email, userId, negocioId: neg.data.id };
}

async function preparar() {
  const plan = await admin.from('planes').select('id').limit(1).single();
  if (plan.error) throw new Error(`No hay planes en el proyecto de pruebas: ${plan.error.message}`);

  const A = await crearUsuarioConNegocio('atacante');
  const B = await crearUsuarioConNegocio('victima');

  // Suscripción pendiente de A (objetivo de T2/T3) y contador (objetivo de T4)
  const ahora = new Date();
  const fin = new Date(ahora.getTime() + 30 * 86400000);
  const sus = await admin.from('suscripciones')
    .insert({ negocio_id: A.negocioId, plan_id: plan.data.id, estado: 'pendiente', fecha_inicio: ahora.toISOString(), fecha_fin: fin.toISOString() })
    .select('id').single();
  if (sus.error) throw new Error(`suscripciones: ${sus.error.message}`);
  creados.suscripciones.push(sus.data.id);

  const cont = await admin.from('contador_uso_periodo')
    .insert({ negocio_id: A.negocioId, suscripcion_id: sus.data.id, periodo_inicio: ahora.toISOString(), periodo_fin: fin.toISOString(), tokens_usados: 999999 })
    .select('id').single();
  if (cont.error) throw new Error(`contador_uso_periodo: ${cont.error.message}`);
  creados.contadores.push(cont.data.id);

  // Suscripción de B para el control de aislamiento (T6)
  const susB = await admin.from('suscripciones')
    .insert({ negocio_id: B.negocioId, plan_id: plan.data.id, estado: 'activa', fecha_inicio: ahora.toISOString(), fecha_fin: fin.toISOString() })
    .select('id').single();
  if (susB.error) throw new Error(`suscripciones B: ${susB.error.message}`);
  creados.suscripciones.push(susB.data.id);

  return { A, B, planId: plan.data.id, suscripcionA: sus.data.id };
}

async function atacar({ A, B, planId, suscripcionA }) {
  const atacante = createClient(url, anonKey, opts);
  const login = await atacante.auth.signInWithPassword({ email: A.email, password });
  if (login.error) throw new Error(`Login del atacante: ${login.error.message}`);

  // T1: crear suscripción activa hasta 2099
  {
    const { data, error } = await atacante.from('suscripciones')
      .insert({ negocio_id: A.negocioId, plan_id: planId, estado: 'activa', fecha_inicio: new Date().toISOString(), fecha_fin: '2099-12-31T00:00:00Z' })
      .select('id');
    if (data?.length) creados.suscripciones.push(...data.map((r) => r.id));
    registrar('T1 INSERT suscripción activa hasta 2099', !esBloqueo(error) && data?.length ? 'VULNERABLE' : 'BLOQUEADO', error?.code ?? '');
  }
  // T2: activar la suscripción propia
  {
    const { data, error } = await atacante.from('suscripciones')
      .update({ estado: 'activa', fecha_fin: '2099-12-31T00:00:00Z' }).eq('id', suscripcionA).select('id');
    registrar('T2 UPDATE suscripción propia a activa/2099', !esBloqueo(error) && data?.length ? 'VULNERABLE' : 'BLOQUEADO', error?.code ?? `${data?.length ?? 0} filas`);
  }
  // T3: transacción aprobada falsa
  {
    const { data, error } = await atacante.from('transacciones_pago')
      .insert({ suscripcion_id: suscripcionA, referencia_wompi: `rls-fake-${sufijo}`, monto: 0, estado: 'aprobado' })
      .select('id');
    if (data?.length) creados.transacciones.push(...data.map((r) => r.id));
    registrar('T3 INSERT transacción de pago aprobada', !esBloqueo(error) && data?.length ? 'VULNERABLE' : 'BLOQUEADO', error?.code ?? '');
  }
  // T4: reiniciar la cuota de tokens
  {
    const upd = await atacante.from('contador_uso_periodo').update({ tokens_usados: 0 }).eq('negocio_id', A.negocioId).select('id');
    const del = await atacante.from('contador_uso_periodo').delete().eq('negocio_id', A.negocioId).select('id');
    const vulnerable = (!upd.error && upd.data?.length) || (!del.error && del.data?.length);
    registrar('T4 UPDATE/DELETE contador de uso propio', vulnerable ? 'VULNERABLE' : 'BLOQUEADO', [upd.error?.code, del.error?.code].filter(Boolean).join('/'));
  }
  // T5: modificar el negocio propio (campo inocuo)
  {
    const { data, error } = await atacante.from('negocios').update({ descripcion: 'modificado vía PostgREST' }).eq('id', A.negocioId).select('id');
    registrar('T5 UPDATE negocio propio', !esBloqueo(error) && data?.length ? 'VULNERABLE' : 'BLOQUEADO', error?.code ?? `${data?.length ?? 0} filas`);
  }
  // T6: CONTROL de aislamiento — leer datos del negocio de B
  {
    const neg = await atacante.from('negocios').select('id').eq('id', B.negocioId);
    const sus = await atacante.from('suscripciones').select('id').eq('negocio_id', B.negocioId);
    const filas = (neg.data?.length ?? 0) + (sus.data?.length ?? 0);
    registrar('T6 CONTROL: SELECT datos del negocio de B', filas > 0 ? 'FUGA' : 'OK (0 filas)', [neg.error?.code, sus.error?.code].filter(Boolean).join('/'));
  }
  await atacante.auth.signOut();

  // T7: CONTROL — anon sin sesión
  {
    const anon = createClient(url, anonKey, opts);
    const planes = await anon.from('planes').select('id');
    const negocios = await anon.from('negocios').select('id');
    const detalle = `planes: ${planes.error?.code ?? `${planes.data?.length ?? 0} filas`}; negocios: ${negocios.error?.code ?? `${negocios.data?.length ?? 0} filas`}`;
    registrar('T7 CONTROL: anon sin sesión lee planes/negocios', (negocios.data?.length ?? 0) > 0 ? 'FUGA' : 'OK', detalle);
  }
}

async function limpiar() {
  const pasos = [
    () => creados.transacciones.length && admin.from('transacciones_pago').delete().in('id', creados.transacciones),
    () => admin.from('transacciones_pago').delete().like('referencia_wompi', `rls-fake-${sufijo}%`),
    () => creados.negocios.length && admin.from('contador_uso_periodo').delete().in('negocio_id', creados.negocios),
    () => creados.negocios.length && admin.from('transacciones_pago').delete().in('suscripcion_id',
      creados.suscripciones.length ? creados.suscripciones : ['00000000-0000-0000-0000-000000000000']),
    () => creados.negocios.length && admin.from('suscripciones').delete().in('negocio_id', creados.negocios),
    () => creados.negocios.length && admin.from('negocios').delete().in('id', creados.negocios),
  ];
  for (const paso of pasos) {
    try {
      const r = await paso();
      if (r?.error) console.warn(`Limpieza: ${r.error.message}`);
    } catch (e) {
      console.warn(`Limpieza: ${e.message}`);
    }
  }
  for (const id of creados.authUsers) {
    const { error } = await admin.auth.admin.deleteUser(id); // usuarios se borra en cascada
    if (error) console.warn(`Limpieza usuario: ${error.message}`);
  }
}

let codigo = 0;
try {
  const ctx = await preparar();
  await atacar(ctx);
} catch (e) {
  console.error(`Error durante la prueba: ${e.message}`);
  codigo = 2;
} finally {
  await limpiar();
}

console.log('\n| Caso | Resultado | Detalle |\n|---|---|---|');
for (const r of resultados) console.log(`| ${r.caso} | ${r.resultado} | ${r.detalle} |`);

const vulnerables = resultados.filter((r) => /^T[1-5]/.test(r.caso) && r.resultado === 'VULNERABLE');
const fugas = resultados.filter((r) => r.resultado === 'FUGA');
if (vulnerables.length || fugas.length) codigo = 1;
console.log(`\nVulnerables: ${vulnerables.length} · Fugas: ${fugas.length}`);
process.exit(codigo);
