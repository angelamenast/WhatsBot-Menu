// Tarjetas de planes a partir de los datos reales de la API (home y checkout).
// Nada de precios ni beneficios escritos a mano: si cambia un plan en la base, cambia aquí.
import type { Plan } from './platform';

const money = (value: number) => new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(value);
export const periodLabel = (plan: Plan) => plan.duracionMeses === 1 ? 'mes' : plan.duracionMeses === 12 ? 'año' : `${plan.duracionMeses} meses`;
export const isAnnual = (plan: Plan) => plan.duracionMeses >= 12;

// Beneficios comunes a todos los planes (lo que hace hoy la plataforma).
const COMMON = ['Agente de IA que atiende por WhatsApp', 'Catálogo de productos y precios', 'Tablero de pedidos', 'Tono, estilo y mensajes a tu medida'];

export function planFeatures(plan: Plan): string[] {
  const messages = plan.limiteMensajes == null ? 'Mensajes ilimitados' : `Hasta ${plan.limiteMensajes.toLocaleString('es-CO')} mensajes al mes`;
  return [messages, ...COMMON];
}

export const sortPlans = (plans: Plan[]) => [...plans].sort((a, b) => a.precio - b.precio);

interface Options {
  selectedId?: string | null;
  // Texto del botón; en el checkout cambia si la tarjeta está elegida.
  actionLabel: (plan: Plan, selected: boolean) => string;
  // Si se da, el botón es un enlace; si no, un botón que avisa con onSelect.
  href?: (plan: Plan) => string;
  onSelect?: (plan: Plan) => void;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text?: string) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

export function renderPlanCards(container: HTMLElement, plans: Plan[], options: Options) {
  const sorted = sortPlans(plans);
  // Se destaca el plan sin límite de mensajes, o el más completo si todos tienen límite.
  const highlight = sorted.find(plan => plan.limiteMensajes == null) ?? sorted[sorted.length - 1];
  container.replaceChildren(...sorted.map(plan => {
    const selected = options.selectedId ? plan.id === options.selectedId : false;
    const featured = plan === highlight && sorted.length > 1;
    const card = el('article', 'plan-card relative flex flex-col h-full rounded-2xl bg-white p-8 border transition-all duration-200 '
      + (selected ? 'border-2 border-orange-500 shadow-xl' : featured ? 'border-2 border-orange-300 shadow-lg' : 'border-zinc-200 shadow-sm'));
    card.dataset.planId = plan.id;
    if (featured) card.append(el('span', 'absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-orange-500 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white shadow-sm', 'Sin límite de mensajes'));

    card.append(el('h3', 'text-xl font-bold text-zinc-900', plan.nombre));
    const price = el('p', 'mt-4 flex items-baseline gap-1');
    price.append(el('span', 'text-4xl font-extrabold tracking-tight text-zinc-900', money(plan.precio)), el('span', 'text-sm text-zinc-500', `COP / ${periodLabel(plan)}`));
    card.append(price);

    const list = el('ul', 'mt-6 mb-8 space-y-3 flex-grow');
    planFeatures(plan).forEach((feature, index) => {
      const item = el('li', 'flex items-start gap-3 text-sm ' + (index === 0 ? 'font-semibold text-zinc-900' : 'text-zinc-600'));
      const icon = el('span', 'material-symbols-outlined text-orange-500 text-[20px] leading-5', 'check_circle');
      icon.setAttribute('aria-hidden', 'true');
      item.append(icon, el('span', '', feature));
      list.append(item);
    });
    card.append(list);

    const buttonClass = 'w-full inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3 text-sm font-bold transition-colors cursor-pointer '
      + (selected || featured ? 'bg-orange-500 text-white hover:bg-orange-600 shadow-md' : 'bg-zinc-100 text-zinc-900 hover:bg-orange-50 hover:text-orange-700');
    const label = options.actionLabel(plan, selected);
    if (options.href) {
      const link = el('a', buttonClass, label);
      link.href = options.href(plan);
      card.append(link);
    } else {
      const button = el('button', buttonClass, label);
      button.type = 'button';
      button.setAttribute('aria-pressed', String(selected));
      button.addEventListener('click', () => options.onSelect?.(plan));
      card.append(button);
      card.classList.add('cursor-pointer');
      card.addEventListener('click', event => { if (!(event.target as HTMLElement).closest('button')) options.onSelect?.(plan); });
    }
    return card;
  }));
}

export function renderPlansMessage(container: HTMLElement, message: string, retry?: () => void) {
  const box = el('div', 'col-span-full rounded-2xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-600');
  box.append(el('p', '', message));
  if (retry) {
    const button = el('button', 'mt-4 rounded-lg bg-zinc-100 px-4 py-2 font-semibold text-zinc-900 hover:bg-zinc-200 cursor-pointer', 'Volver a intentar');
    button.type = 'button';
    button.addEventListener('click', retry);
    box.append(button);
  }
  container.replaceChildren(box);
}
