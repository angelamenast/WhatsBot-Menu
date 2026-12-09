import { platform, type Plan, type Business, type Subscription, type Connection } from './platform';
import { ApiError, isPlanExpired } from '../api/http';
import { syncUserSession } from './userSession';
import { notify, confirmAction } from './notifications';
import { setText as text, loadPageData, showBusinessSetup } from './page-data';
import { rememberRedirect, showOnboardingBanner } from './onboarding-guard';
import { accountHasPassword, pendingSteps, redirectFor } from './onboarding';
import { emailChangeNotice, emailChangeResult } from './account-messages';
import { describeUsage } from './token-usage';
import { renderPlanCards, renderPlansMessage, periodLabel, isAnnual, sortPlans } from './plan-cards';

// La integración modifica datos y eventos de los componentes originales, no su diseño.
const path = location.pathname.replace(/\/$/, '') || '/';
const $ = <T extends Element = HTMLElement>(selector: string) => document.querySelector<T>(selector);
const value = (id: string) => $<HTMLInputElement>('#' + id)?.value.trim() || '';
const input = (id: string, content: string) => { const element = $<HTMLInputElement>('#' + id); if (element) element.value = content; };
const money = (amount: number) => new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(amount);
const failure = (error: unknown) => notify(error instanceof Error ? error.message : 'No se pudo completar la operación.', 'error');
async function act(element: HTMLButtonElement | null, action: () => Promise<void>) {
  if (element?.dataset.busy) return;
  if (element) { element.dataset.busy = 'true'; element.disabled = true; }
  try { await action(); } catch (error) { failure(error); }
  finally { if (element) { delete element.dataset.busy; element.disabled = false; } }
}
function captureClick(selector: string, action: (element: HTMLElement) => void) {
  document.addEventListener('click', event => {
    const element = (event.target as Element).closest<HTMLElement>(selector);
    if (!element) return;
    event.preventDefault(); event.stopImmediatePropagation(); action(element);
  }, true);
}
function captureForm(id: string, action: () => Promise<void>) {
  document.addEventListener('submit', event => {
    if ((event.target as Element).id !== id) return;
    event.preventDefault(); event.stopImmediatePropagation();
    void act($<HTMLButtonElement>(`#${id} button[type="submit"]`), action);
  }, true);
}
let business: Business | null = null;
let subscription: Subscription | null = null;
let plans: Plan[] = [];

async function profile() {
  const [{ user }, mine] = await Promise.all([platform.me(), platform.business()]);
  business = mine;
  // Cuenta de Google sin contraseña todavía: el perfil ofrece crearla (misma regla que el backend).
  let createPassword = !accountHasPassword(user);
  window.dispatchEvent(new CustomEvent('password-mode', { detail: { create: createPassword } }));
  input('admin-name', user.user_metadata.nombre || user.user_metadata.full_name || '');
  input('business-name', mine?.nombreNegocio || '');
  text('#current-email-display', user.email);
  const showEmailChange = (current: string | undefined, pending: string | null | undefined) => {
    const box = $('#email-change-pending'); if (!box) return;
    box.textContent = emailChangeNotice(current, pending); box.hidden = !pending;
  };
  showEmailChange(user.email, user.new_email);
  text('#avatar-initials', (value('admin-name') || 'U').split(' ').map(part => part[0]).join('').slice(0, 2).toUpperCase());
  const emailButton = $<HTMLButtonElement>('#email-form button[type="submit"]');
  const validateEmail = () => { if (emailButton) emailButton.disabled = !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value('new-email')) || value('new-email') !== value('confirm-new-email'); };
  $('#email-form')?.addEventListener('input', validateEmail);
  captureForm('profile-form', async () => {
    const name = value('admin-name'); const businessName = value('business-name');
    if (!name) throw new Error('Escribe tu nombre.');
    if (businessName) {
      business = await platform.saveBusiness(Boolean(business), { nombre_negocio: businessName, descripcion: business?.descripcion || undefined });
    }
    await platform.profile({ nombre: name }); await syncUserSession();
    notify(business ? 'Perfil y negocio guardados en el servidor.' : 'Perfil guardado. Puedes registrar tu negocio cuando estés listo.', 'success');
    // Guardar nombre y negocio no completa el paso obligatorio: se recuerda qué falta.
    if (createPassword) { notify('Aún falta un paso obligatorio: crear tu contraseña, más abajo en esta página.', 'warning'); $('#password-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  });
  captureForm('email-form', async () => {
    if (value('new-email') !== value('confirm-new-email')) throw new Error('Los correos no coinciden.');
    const requested = value('new-email');
    const { user: updated } = await platform.profile({ email: requested });
    const result = emailChangeResult(requested, updated);
    $<HTMLFormElement>('#email-form')?.reset();
    if (result.kind === 'changed') {
      text('#current-email-display', result.email); showEmailChange(result.email, null); await syncUserSession();
      notify('Correo actualizado. Desde ahora entra con ' + result.email + '.', 'success');
    } else {
      showEmailChange(updated.email ?? user.email, result.pending);
      notify('Te enviamos un enlace de confirmación. El correo nuevo solo sirve para entrar después de confirmarlo; mientras tanto, entra con el actual.', 'info');
    }
  });
  captureForm('password-form', async () => {
    const password = $<HTMLInputElement>('#new-password')?.value || '';
    if (password !== $<HTMLInputElement>('#confirm-new-password')?.value) throw new Error('Las contraseñas no coinciden.');
    const { user: updated } = await platform.profile(createPassword ? { password } : { password, currentPassword: $<HTMLInputElement>('#current-password')?.value || '' });
    $<HTMLFormElement>('#password-form')?.reset();
    $('#new-password')?.dispatchEvent(new Event('input', { bubbles: true }));
    notify(createPassword ? 'Contraseña creada. Ya puedes entrar también con tu correo.' : 'Contraseña actualizada.', 'success');
    if (createPassword) {
      // Desde ahora la cuenta tiene contraseña: cambiarla pide la actual y el aviso de onboarding desaparece.
      createPassword = false;
      window.dispatchEvent(new CustomEvent('password-mode', { detail: { create: false } }));
      // El backend ya confirmó la marca en su respuesta; se relee la cuenta sin reutilizar una lectura anterior al cambio.
      const account = await syncUserSession({ force: true }).catch(() => null);
      showOnboardingBanner(pendingSteps(accountHasPassword(updated) || (account?.hasPassword ?? true)));
    }
  });
  captureClick('#btn-manage-wa', () => location.assign('/vincular-whatsapp'));
}

const normalize = (name: string) => name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
export function resolvePlan(key: string, available: Plan[], billing = 'monthly'): Plan | undefined {
  const exact = available.find(plan => plan.id === key); if (exact) return exact;
  const aliases: Record<string, string[]> = { starter:['starter','gratis','free','basico','basic'], pro:['pro','professional','profesional','lowcost'], enterprise:['enterprise','highcost','premium','empresarial'] };
  const candidates = available.filter(plan => (aliases[key] || [key]).some(alias => normalize(plan.nombre).replace(/mensual|monthly|anual|annual/g, '') === alias));
  // La periodicidad sale de duracionMeses (API), no del nombre del plan.
  return candidates.find(plan => (plan.duracionMeses >= 12) === (billing === 'annual'));
}
const billingLabel = (plan: Plan) => plan.duracionMeses === 1 ? 'Mensual' : plan.duracionMeses === 12 ? 'Anual' : `Cada ${plan.duracionMeses} meses`;
let billingChoice = 'monthly';
const plansFor = (billing: string) => plans.filter(plan => isAnnual(plan) === (billing === 'annual'));
function selectedPlan() {
  const query = new URLSearchParams(location.search);
  const chosen = resolvePlan(query.get('plan') || localStorage.getItem('checkout_plan') || 'pro', plans, billingChoice);
  if (chosen || path !== '/checkout/plans') return chosen;
  // Sin elección previa se propone el plan más completo de la periodicidad visible.
  const visible = sortPlans(plansFor(billingChoice));
  return visible.find(plan => plan.limiteMensajes == null) ?? visible[visible.length - 1];
}
function choosePlan(plan: Plan) {
  localStorage.setItem('checkout_plan', plan.id);
  const url = new URL(location.href); url.searchParams.set('plan', plan.id); history.replaceState(null, '', url);
  updateCheckout();
}
function paintPlanGrid(plan: Plan | undefined) {
  const grid = $('#plans-grid'); if (!grid) return;
  const toggle = $('#billing-toggle');
  if (toggle) {
    toggle.hidden = !(plans.some(isAnnual) && plans.some(item => !isAnnual(item)));
    for (const option of toggle.querySelectorAll<HTMLElement>('[data-billing]')) {
      const active = option.dataset.billing === billingChoice;
      option.classList.toggle('bg-surface-container-lowest', active); option.classList.toggle('text-primary', active);
      option.classList.toggle('shadow-sm', active); option.classList.toggle('font-bold', active); option.classList.toggle('text-on-surface-variant', !active);
      option.setAttribute('aria-pressed', String(active));
    }
  }
  const visible = plansFor(billingChoice);
  if (!visible.length) { renderPlansMessage(grid, 'No hay planes disponibles en este momento. Escríbenos desde Soporte.'); return; }
  renderPlanCards(grid, visible, { selectedId: plan?.id, actionLabel: (_, selected) => selected ? '✓ Plan seleccionado' : 'Elegir este plan', onSelect: choosePlan });
}
function updateCheckout() {
  const plan = selectedPlan();
  paintPlanGrid(plan);
  for (const selector of ['#summary-plan-title', '#pay-summary-plan']) text(selector, plan ? 'Plan ' + plan.nombre : 'Selecciona un plan disponible');
  for (const selector of ['#summary-base-price', '#order-total', '#pay-summary-subtotal', '#pay-summary-total']) text(selector, plan ? money(plan.precio) : '—');
  for (const selector of ['#summary-plan-billing', '#pay-summary-badge']) text(selector, plan ? billingLabel(plan) : 'Sin seleccionar');
  text('#summary-period', plan ? 'COP / ' + periodLabel(plan) : '');
  const proceed = $<HTMLButtonElement>('#btn-proceed-pay'); if (proceed) proceed.disabled = !plan;
}
async function checkout() {
  plans = await platform.plans();
  const query = new URLSearchParams(location.search);
  const exact = plans.find(plan => plan.id === (query.get('plan') || localStorage.getItem('checkout_plan')));
  billingChoice = exact ? (isAnnual(exact) ? 'annual' : 'monthly') : (query.get('billing') || localStorage.getItem('checkout_billing') || 'monthly');
  if (!plansFor(billingChoice).length) billingChoice = billingChoice === 'annual' ? 'monthly' : 'annual';
  updateCheckout();
  captureClick('#billing-toggle [data-billing]', option => {
    billingChoice = option.dataset.billing === 'annual' ? 'annual' : 'monthly';
    localStorage.setItem('checkout_billing', billingChoice); localStorage.removeItem('checkout_plan');
    const url = new URL(location.href); url.searchParams.delete('plan'); history.replaceState(null, '', url);
    updateCheckout();
  });
  const pay = async () => {
    const plan = selectedPlan(); if (!plan) throw new Error('Este plan no está disponible en la API. Elige otro.');
    if (!(await platform.business())) { notify('Primero registra tu negocio en Perfil.'); location.assign('/profile'); return; }
    const result = await platform.checkout(plan.id);
    const url = new URL(result.paymentUrl); if (url.protocol !== 'https:') throw new Error('El enlace de pago no es válido.');
    localStorage.setItem('checkout_subscription', result.suscripcionId);
    location.assign(url.href);
  };
  captureClick('#btn-proceed-pay', () => {
    const plan = selectedPlan();
    if (!plan) { notify('Selecciona un plan disponible.'); return; }
    localStorage.setItem('checkout_selected_id', plan.id);
    localStorage.setItem('checkout_plan', plan.id);
    location.assign('/checkout/payment?plan=' + encodeURIComponent(plan.id));
  });
  captureForm('card-form', pay);
}

// El diseño de facturación viene pintado como plan vencido; el color y la etiqueta salen del estado real.
const billingStatus: Record<string, { label: string; badge: string; dot: string; alert: string; icon: string; iconName: string; pill: string; title: string; cta: string }> = {
  ACTIVO: { label: 'Activo', badge: 'bg-emerald-100 border-emerald-200 text-emerald-700', dot: 'bg-emerald-600', alert: 'from-emerald-50 border-emerald-200', icon: 'bg-emerald-600', iconName: 'check', pill: 'bg-emerald-600', title: 'Tu suscripción está activa', cta: 'Renovar Plan Ahora' },
  POR_VENCER: { label: 'Por vencer', badge: 'bg-amber-100 border-amber-200 text-amber-700', dot: 'bg-amber-500', alert: 'from-amber-50 border-amber-200', icon: 'bg-amber-500', iconName: 'schedule', pill: 'bg-amber-500', title: 'Tu suscripción está por vencer', cta: 'Renovar Plan Ahora' },
  VENCIDO: { label: 'Vencido', badge: 'bg-red-100 border-red-200 text-red-700', dot: 'bg-red-600', alert: 'from-red-50 border-red-200', icon: 'bg-red-600', iconName: 'priority_high', pill: 'bg-red-600', title: 'Tu suscripción venció', cta: 'Renovar Plan Ahora' },
  SIN_PLAN: { label: 'Sin plan', badge: 'bg-zinc-100 border-zinc-200 text-zinc-600', dot: 'bg-zinc-400', alert: 'from-zinc-50 border-zinc-200', icon: 'bg-zinc-500', iconName: 'info', pill: 'bg-zinc-500', title: 'Aún no tienes un plan activo', cta: 'Elegir un plan' },
};
const usageTone = { ok: 'bg-emerald-500', warning: 'bg-amber-500', danger: 'bg-red-600', muted: 'bg-zinc-300' };
// El consumo es informativo: si falla no bloquea la página de facturación.
async function tokenUsage() {
  const card = $('[data-integration="token-usage"]'); if (!card) return;
  try {
    const view = describeUsage(await platform.usage());
    text('[data-usage-used]', view.used, card); text('[data-usage-limit]', view.limit, card);
    text('[data-usage-period]', view.period, card); text('[data-usage-detail]', view.detail, card);
    const track = card.querySelector<HTMLElement>('[data-usage-bar-track]');
    const bar = card.querySelector<HTMLElement>('[data-usage-bar]');
    if (track && bar) {
      track.hidden = view.bar === null;
      bar.style.width = (view.bar ?? 0) + '%';
      bar.className = 'h-full rounded-full transition-all ' + usageTone[view.tone];
    }
  } catch {
    text('[data-usage-period]', 'No pudimos cargar el consumo en este momento.', card);
  }
}
async function billing() {
  void tokenUsage();
  subscription = await platform.subscription();
  const status = billingStatus[subscription.estado] || billingStatus.SIN_PLAN;
  const card = $('[data-integration="billing-plan"]');
  if (card) {
    text('h2', subscription.plan?.nombre || 'Sin plan', card);
    text('.font-black', subscription.plan ? money(subscription.plan.precio) : '—', card);
    const badge = card.querySelector<HTMLElement>('[data-billing-badge]');
    const dot = card.querySelector<HTMLElement>('[data-billing-dot]');
    if (badge && dot) {
      badge.className = 'px-2.5 py-0.5 rounded-full border text-xs font-bold flex items-center gap-1 shrink-0 ' + status.badge;
      dot.className = 'w-1.5 h-1.5 rounded-full ' + status.dot;
      badge.replaceChildren(dot, ' ' + status.label);
    }
    text('.text-orange-600.font-bold.block', subscription.fechaFin ? 'Vence: ' + new Date(subscription.fechaFin).toLocaleDateString('es-CO') : 'Sin fecha de vencimiento', card);
    text('.text-xs.font-semibold.text-zinc-500', subscription.plan ? 'COP · ' + billingLabel(subscription.plan) : 'COP', card);
  }
  const alert = $('[data-integration="billing-alert"]');
  if (alert) {
    // Con el plan activo y sin aviso del backend no hay nada que alertar.
    alert.hidden = subscription.estado === 'ACTIVO' && !subscription.alerta;
    alert.className = 'relative overflow-hidden rounded-2xl bg-gradient-to-r via-zinc-100 to-zinc-50 p-4 sm:p-6 border shadow-xs ' + status.alert;
    const icon = alert.querySelector<HTMLElement>('[data-billing-alert-icon]');
    if (icon) { icon.className = 'w-10 h-10 rounded-xl text-white flex items-center justify-center shrink-0 shadow-xs ' + status.icon; text('.material-symbols-outlined', status.iconName, icon); }
    const pill = alert.querySelector<HTMLElement>('[data-billing-alert-pill]');
    if (pill) { pill.className = 'px-2.5 py-0.5 rounded-full text-white text-[11px] font-extrabold uppercase tracking-wide ' + status.pill; pill.textContent = status.label; }
    text('[data-billing-alert-cta]', status.cta, alert);
    text('h3', subscription.alerta?.mensaje || status.title, alert);
    text('p', subscription.fechaFin ? 'Vigencia hasta ' + new Date(subscription.fechaFin).toLocaleDateString('es-CO') : 'Elige un plan para activar tu suscripción.', alert);
  }
  captureClick('[data-integration="billing-plan"] a[href*="checkout/payment"], [data-integration="billing-alert"] a[href*="checkout/payment"]', element => {
    void act(element as HTMLButtonElement, async () => {
      if (!subscription?.plan) { location.assign('/checkout/plans'); return; }
      let result;
      try { result = await platform.renew(); } catch (error) {
        if (!(error instanceof ApiError) || error.status !== 409) throw error;
        if (!(await confirmAction(error.message, 'Renovar anticipadamente', 'Renovar plan'))) return;
        result = await platform.renew(true);
      }
      const url = new URL(result.paymentUrl); if (url.protocol !== 'https:') throw new Error('Enlace de pago inválido.');
      localStorage.setItem('renewal_reference', result.referencia); location.assign(url.href);
    });
  });
  const reference = localStorage.getItem('renewal_reference');
  if (reference) {
    // Una referencia vieja o ya resuelta no debe bloquear la página ni repetir el aviso.
    try {
      const result = await platform.renewal(reference); notify(result.mensaje);
      if (result.estado !== 'PENDIENTE') localStorage.removeItem('renewal_reference');
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 404) throw error;
      localStorage.removeItem('renewal_reference');
    }
  }
}

async function whatsapp() {
  // Tres estados según GET /whatsapp/connections: vacío = sin conectar, CONNECTED o FAILED.
  const form = $<HTMLFormElement>('#whatsapp-link-form')!;
  const submit = $<HTMLButtonElement>('#wa-submit')!;
  const cancelChange = $<HTMLButtonElement>('#wa-cancel-change')!;
  let connection: Connection | null = null;
  let writable = true;
  let changing = false;
  const paint = () => {
    const connected = connection?.status === 'CONNECTED';
    $('#wa-loading')!.hidden = true;
    $('#wa-simulated')!.hidden = !connection?.simulated;
    $('#wa-plan-notice')!.hidden = writable;
    $('#wa-connected')!.hidden = !connected;
    text('#wa-number', connection?.phoneNumber ? '+' + connection.phoneNumber : 'Número no disponible');
    $('#wa-failed')!.hidden = connection?.status !== 'FAILED';
    form.hidden = connected && !changing;
    $('#wa-replace-warning')!.hidden = !connected;
    cancelChange.hidden = !connected;
    submit.textContent = connected ? 'Reemplazar número' : 'Conectar';
    for (const control of form.querySelectorAll<HTMLInputElement | HTMLButtonElement>('input, button')) control.disabled = !writable;
    cancelChange.disabled = false;
    const change = $<HTMLButtonElement>('#wa-change'); if (change) change.disabled = !writable;
  };
  const [current, status] = await Promise.all([platform.connection(), platform.subscription()]);
  connection = current; writable = status.puedeEditar; paint();
  captureClick('#wa-change', () => { changing = true; paint(); $<HTMLInputElement>('#phone-number-id')?.focus(); });
  captureClick('#wa-cancel-change', () => { changing = false; form.reset(); paint(); });
  captureForm('whatsapp-link-form', async () => {
    if (!writable) return;
    const phoneNumberId = value('phone-number-id'); const wabaId = value('waba-id');
    if (![phoneNumberId, wabaId].every(id => /^\d{1,32}$/.test(id))) throw new Error('Los identificadores de Meta solo llevan números (hasta 32 dígitos).');
    if (connection?.status === 'CONNECTED' && !(await confirmAction('Si Meta no valida el número nuevo, perderás la conexión actual y el bot dejará de responder.', 'Reemplazar el número', 'Reemplazar'))) return;
    submit.textContent = 'Validando con Meta…';
    try {
      // El resultado se decide por status del body: FAILED llega con 200, no como error HTTP.
      const result = await platform.connect(phoneNumberId, wabaId);
      connection = await platform.connection(); changing = false;
      if (result.status === 'CONNECTED') { form.reset(); notify(connection?.simulated ? 'Conexión de prueba registrada. No es una conexión real.' : 'Número conectado.', 'success'); }
      else notify('Meta no validó el número. Revisa los identificadores e inténtalo de nuevo.', 'error');
      await syncUserSession();
    } catch (error) {
      if (isPlanExpired(error)) writable = false;
      throw error;
    } finally { paint(); }
  });
  if (new URLSearchParams(location.search).get('configure') === 'agent') { location.replace('/customization'); }
}

const orders = async () => (await import('./orders-board')).initOrders();

if (document.documentElement.dataset.appState === 'loading' && localStorage.getItem('auth_token')) {
  const run = ['/customization','/catalog'].includes(path) ? async () => (await import('./customization')).initCustomization() : path === '/profile' ? profile : path === '/orders' ? orders : path === '/billing' ? billing : path === '/vincular-whatsapp' ? whatsapp : path.startsWith('/checkout/') ? checkout : null;
  void loadPageData(async () => {
    const account = await syncUserSession();
    // Onboarding de inicio de sesión: sin contraseña (cuenta de Google), cualquier pantalla lleva a crearla.
    const pending = pendingSteps(account?.hasPassword ?? true);
    const target = redirectFor(path, pending);
    if (target) { rememberRedirect(path); location.replace(target); await new Promise(() => {}); }
    showOnboardingBanner(pending);
    const requiresBusiness = ['/orders','/billing','/vincular-whatsapp','/customization','/catalog'].includes(path) || path.startsWith('/checkout/');
    if (requiresBusiness && account?.hasBusiness === false) { showBusinessSetup(); return; }
    if (run) await run();
  }).then(() => {
    // El contenido aparece después de cargar: el ancla (p. ej. #personality del onboarding) se aplica al final.
    if (location.hash) { try { document.querySelector(location.hash)?.scrollIntoView({ block: 'start' }); } catch { /* hash no es un selector válido */ } }
  }).catch(failure);
}
