// src/utils/pantry.js
//
// Apoio da "Minha despensa": categorias (nome e ícone) e o cálculo de "este item está
// há tempo demais?". Só contas e textos — nada de tela ou rede.
//
// As chaves de categoria são EXATAMENTE as que as funções de IA gravam em
// pantry_items.category (veja analyze-pantry-photo e parse-pantry-text).

export const CATEGORY_INFO = {
  vegetais:               { label: 'Vegetais',               icon: 'leaf-outline' },
  frutas:                 { label: 'Frutas',                 icon: 'nutrition-outline' },
  cereais_e_graos:        { label: 'Cereais e grãos',        icon: 'grid-outline' },
  carnes_e_ovos:          { label: 'Carnes e ovos',          icon: 'restaurant-outline' },
  laticinios:             { label: 'Laticínios',             icon: 'water-outline' },
  condimentos_e_temperos: { label: 'Condimentos e temperos', icon: 'flask-outline' },
  bebidas:                { label: 'Bebidas',                icon: 'cafe-outline' },
  outros:                 { label: 'Outros',                 icon: 'ellipsis-horizontal-circle-outline' },
};

// Ordem em que as categorias aparecem na tela.
export const CATEGORY_ORDER = Object.keys(CATEGORY_INFO);

// Itens sem categoria (ou com uma categoria desconhecida) caem em "Outros".
export function categoryOf(item) {
  return CATEGORY_INFO[item?.category] ? item.category : 'outros';
}

const DAY_MS = 24 * 60 * 60 * 1000;
const STALE_AFTER_DAYS = 30; // sem validade conhecida: avisa depois de 30 dias sem atualização

// Diz em que situação está um item da despensa. Devolve:
//   { status: 'ok' | 'soon' | 'old' | 'expired', message: string | null }
//
// Ordem de prioridade (do mais preciso ao menos):
//   1. Data de validade informada (expiration_date)  → vencido / vence em breve
//   2. Validade típica estimada pela IA (estimated_shelf_life_days), contada desde a
//      última atualização do item (updated_at)       → passou do prazo / perto do prazo
//   3. Sem nenhuma das duas: tempo desde a última atualização (30 dias)
export function getFreshness(item, now = new Date()) {
  if (item.expiration_date) {
    // "T23:59:59": o item vale até o FIM do dia de validade (no fuso do celular)
    const expiresAt = new Date(`${item.expiration_date}T23:59:59`);
    const daysLeft = Math.floor((expiresAt.getTime() - now.getTime()) / DAY_MS);
    if (daysLeft < 0) {
      const ago = -daysLeft;
      return { status: 'expired', message: `Vencido há ${ago} ${ago === 1 ? 'dia' : 'dias'}` };
    }
    if (daysLeft === 0) return { status: 'soon', message: 'Vence hoje' };
    if (daysLeft <= 2) return { status: 'soon', message: `Vence em ${daysLeft} ${daysLeft === 1 ? 'dia' : 'dias'}` };
    return { status: 'ok', message: null };
  }

  const base = new Date(item.updated_at ?? item.created_at ?? now);
  const ageDays = Math.floor((now.getTime() - base.getTime()) / DAY_MS);

  if (item.estimated_shelf_life_days > 0) {
    const left = item.estimated_shelf_life_days - ageDays;
    if (left < 0) return { status: 'old', message: `Na despensa há ${ageDays} dias — passou do prazo típico (~${item.estimated_shelf_life_days} dias)` };
    if (left <= 2) return { status: 'soon', message: 'Pode estragar em breve' };
    return { status: 'ok', message: null };
  }

  if (ageDays > STALE_AFTER_DAYS) {
    return { status: 'old', message: `Sem atualização há ${ageDays} dias` };
  }
  return { status: 'ok', message: null };
}

// Há quantos dias a despensa inteira não é atualizada (usa o item mexido mais recentemente).
export function daysSinceLastUpdate(items, now = new Date()) {
  if (!items.length) return 0;
  const latest = Math.max(...items.map((i) => new Date(i.updated_at ?? i.created_at).getTime()));
  return Math.floor((now.getTime() - latest) / DAY_MS);
}

export const LIST_STALE_AFTER_DAYS = STALE_AFTER_DAYS;
