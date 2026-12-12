import { ageYears, changeMoney, changeStats, clamp, companyValuation, formatMoney, currentWorld, hasTrait, pushFeed, worldOf } from '../core';
import { COMPANY_PREFIX, COMPANY_SUFFIX } from '../data/names';
import { SEASONS, SECTORS } from '../data/sectors';
import { chance, pick, rrange } from '../rng';
import type { Company, CompanyMonth, Deltas, GameState, SectorId } from '../types';
import { effectiveAgenda } from './agenda';
import { bonuses } from './shop';
import { dec, t } from '../../i18n';

/** Meses seguidos no vermelho até a falência (antes eram 4: curto demais para reagir). */
export const BANKRUPT_MONTHS = 6;
/** Juros mensais e prazo do empréstimo da empresa. */
export const LOAN_RATE = 0.018;
export const LOAN_TERM = 24;

/** Salário mensal do gerente neste setor e cidade. */
export const managerCost = (c: Company) => Math.round(SECTORS[c.sector].mgr * currentWorld().city.wage);

export function suggestCompanyName(g: GameState, sector: SectorId): string {
  return `${pick(g, COMPANY_PREFIX)} ${pick(g, COMPANY_SUFFIX[sector] ?? COMPANY_SUFFIX.cafe)}`;
}

/** Multiplicador sazonal de demanda no mês t. */
export const seasonFactor = (sector: SectorId, t: number) => SEASONS[SECTORS[sector].season][((t % 12) + 12) % 12];

/** Parcela do empréstimo (tabela price). */
export const loanPayment = (principal: number) => Math.round((principal * LOAN_RATE) / (1 - Math.pow(1 + LOAN_RATE, -LOAN_TERM)));

export function canFound(g: GameState, sector: SectorId): string | null {
  if (g.company) return t('Você já tem uma empresa.');
  if (ageYears(g) < 18) return t('Precisa ter 18 anos.');
  if (g.money < SECTORS[sector].startCost) return t('Precisa de {v}.', { v: formatMoney(SECTORS[sector].startCost) });
  return null;
}

export function foundCompany(g: GameState, sector: SectorId, name: string): string {
  const err = canFound(g, sector);
  if (err) return err;
  const def = SECTORS[sector];
  changeMoney(g, -def.startCost);
  const p = g.player.stats;
  g.company = {
    name: name.trim() || suggestCompanyName(g, sector),
    sector,
    founded: g.t,
    cash: def.startCost * 0.75,
    quality: clamp(42 + (p.inteligencia - 50) / 5 + (hasTrait(g.player, 'criativo') ? 10 : 0)),
    price: 1,
    marketing: Math.round(def.mktScale * 0.6),
    awareness: 20,
    employees: def.startStaff,
    branches: 1,
    reputation: 50,
    manager: false,
    salaryDraw: 0,
    negativeMonths: 0,
    last: null,
    history: [],
  };
  if (g.agenda.empresa < 10) g.agenda.empresa = 15;
  const msg = t('Nasceu a {name}! {icon} Investimento de {v} (75% vira caixa, 25% foi para montar o negócio).', { name: t(g.company.name), icon: def.icon, v: formatMoney(def.startCost) });
  pushFeed(g, '🏁', msg, 'milestone');
  return msg;
}

/** Simula um mês sem efeitos colaterais — usado pela UI para prévias. */
export function forecast(g: GameState, c: Company, noise = 1): CompanyMonth {
  const def = SECTORS[c.sector];
  const { city } = worldOf(g);
  const founderHours = effectiveAgenda(g).empresa;
  const priceFactor = Math.pow(c.price, -1.6);
  const attract = (0.35 + 0.65 * (c.quality / 100)) * priceFactor * (0.5 + c.reputation / 100);
  const demand = Math.round(def.market * city.size * c.branches * (c.awareness / 100) * attract * seasonFactor(c.sector, g.t) * noise);
  const founderCap = founderHours >= 10 ? def.capPerEmployee * Math.min(1, founderHours / 40) : 0;
  const capacity = Math.round(c.employees * def.capPerEmployee + founderCap);
  const customers = Math.min(demand, capacity);
  const revenue = Math.round(customers * def.ticket * c.price);
  const interest = Math.round((c.debt ?? 0) * LOAN_RATE);
  const principal = Math.min(c.debt ?? 0, Math.max(0, (c.debtPay ?? 0) - interest));
  const costs = Math.round(
    customers * def.unitCost + c.employees * def.salary * city.wage + c.branches * def.fixed * city.cost + c.marketing + (c.manager ? managerCost(c) : 0) + c.salaryDraw + interest,
  );
  return { t: g.t, revenue, costs, profit: revenue - costs, customers, demand, capacity, cash: c.cash + revenue - costs - principal, interest };
}

/** Custos mensais que existem mesmo sem vender nada (equipe, aluguel, marketing, gerente, juros, pró-labore). */
export function fixedBurn(g: GameState, c: Company): number {
  const def = SECTORS[c.sector];
  const { city } = worldOf(g);
  return Math.round(
    c.employees * def.salary * city.wage + c.branches * def.fixed * city.cost + c.marketing + (c.manager ? managerCost(c) : 0) + c.salaryDraw + (c.debt ?? 0) * LOAN_RATE,
  );
}

/** Quantos meses o caixa aguenta no ritmo atual (Infinity se a empresa dá lucro). */
export function runwayMonths(c: Company): number {
  const recent = c.history.slice(-3);
  if (!recent.length) return Infinity;
  const avg = recent.reduce((a, m) => a + m.profit, 0) / recent.length;
  if (avg >= 0) return Infinity;
  return Math.max(0, c.cash / -avg);
}

export type Health = 'ok' | 'warn' | 'danger';
export function companyHealth(c: Company): Health {
  if (c.cash < 0) return 'danger';
  const r = runwayMonths(c);
  if (r <= 3) return 'danger';
  if (r <= 8 || (c.last && c.last.profit < 0)) return 'warn';
  return 'ok';
}

function autoManage(c: Company, m: CompanyMonth, season: number) {
  const def = SECTORS[c.sector];
  // Dimensiona pela demanda "sem sazonalidade", para não contratar e demitir toda hora.
  const base = m.demand / Math.max(0.5, season);
  const needed = Math.ceil((base * 1.1) / def.capPerEmployee);
  if (needed > c.employees) c.employees = Math.min(needed, c.employees + 2);
  else if (needed < c.employees - 1) c.employees = Math.max(1, c.employees - 1);
  const lean = m.profit < 0 && c.cash < fixedBurnApprox(c, m) * 3;
  const target = clamp(Math.round(m.revenue * 0.1), def.mktScale * (lean ? 0.2 : 0.4), def.mktScale * 2.5 * c.branches);
  c.marketing = Math.round(target / 50) * 50;
  if (m.demand > m.capacity * 1.4 && c.price < 1.5) c.price = Math.round((c.price + 0.05) * 100) / 100;
  if (m.demand < m.capacity * 0.6 && c.price > 0.8) c.price = Math.round((c.price - 0.05) * 100) / 100;
}

const fixedBurnApprox = (c: Company, m: CompanyMonth) => Math.max(1, m.costs - m.customers * SECTORS[c.sector].unitCost);

export function companyTick(g: GameState, acc: Deltas) {
  const c = g.company;
  if (!c) return;
  const def = SECTORS[c.sector];

  // Marketing → alcance; reputação → boca a boca.
  const target = 100 * (1 - Math.exp(-c.marketing / (def.mktScale * c.branches)));
  c.awareness = clamp(c.awareness + (target - c.awareness) * 0.25 + (c.reputation - 50) / 50);

  // Sem o dono por perto, um gerente mantém o padrão de qualidade; sem ninguém, a qualidade murcha devagar (com piso).
  const founderHours = effectiveAgenda(g).empresa;
  // A equipe também cuida do padrão: ~3h de "atenção" por funcionário, até 12h.
  const hours = Math.max(founderHours, c.manager ? 14 : 0) + Math.min(12, c.employees * 3);
  const raw = Math.sqrt(hours) * 0.12 - 0.15 + (hasTrait(g.player, 'criativo') ? 0.1 : 0) + Math.min(0.3, bonuses(g).prod * 0.012);
  // Rendimentos decrescentes: melhorar de 90 para 100 é bem mais difícil que de 40 para 50.
  const drift = raw > 0 ? raw * clamp((97 - c.quality) / 50, 0, 1) : raw;
  c.quality = clamp(drift < 0 && c.quality <= 30 ? c.quality : c.quality + drift);

  // Imprevistos do setor: caros, mas cabem numa reserva de caixa razoável.
  if (g.t - c.founded > 3 && chance(g, def.risk * 0.035)) {
    const cost = Math.round(def.fixed * currentWorld().city.cost * rrange(g, 0.6, 1.6));
    c.cash -= cost;
    pushFeed(g, '🔧', t('{mishap} Custo: {v}.', { mishap: t(def.mishap), v: formatMoney(cost) }), 'bad');
  }

  const noiseHalf = 0.08 + 0.14 * def.risk;
  const m = forecast(g, c, rrange(g, 1 - noiseHalf, 1 + noiseHalf));
  const principal = Math.min(c.debt ?? 0, Math.max(0, (c.debtPay ?? 0) - (m.interest ?? 0)));
  c.cash = m.cash;
  if (c.debt) {
    c.debt = Math.max(0, c.debt - principal);
    if (c.debt < 1) { c.debt = 0; c.debtPay = 0; }
  }
  if (c.salaryDraw > 0) changeMoney(g, c.salaryDraw, acc);

  const overflow = m.capacity > 0 ? m.demand / m.capacity : 2;
  c.reputation = clamp(c.reputation + (c.quality - 45) / 30 - (overflow > 1.3 ? 2.5 : 0) - (c.price > 1.6 ? 0.8 : 0) + 0.1);

  c.last = m;
  c.history.push(m);
  if (c.history.length > 36) c.history.shift();

  if (c.manager) autoManage(c, m, seasonFactor(c.sector, g.t));

  if (m.profit > 0 && c.history.length % 12 === 0) changeStats(g, { felicidade: 3 }, acc);

  // O dono cobre o rombo com dinheiro do próprio bolso enquanto puder.
  if (c.cash < 0 && g.money > 0) {
    const cover = Math.min(g.money, -c.cash);
    changeMoney(g, -cover, acc);
    c.cash += cover;
    if (!g.flags.aviso_cobertura || (g.flags.aviso_cobertura as number) < g.t - 6) {
      g.flags.aviso_cobertura = g.t;
      pushFeed(g, '🩹', t('Você tirou {v} do bolso para cobrir o caixa da {name}.', { v: formatMoney(cover), name: t(c.name) }), 'bad');
    }
  }

  if (c.cash < 0) {
    c.negativeMonths += 1;
    const left = BANKRUPT_MONTHS - c.negativeMonths;
    if (c.negativeMonths === 1) pushFeed(g, '⚠️', t('{name} está no vermelho! Faltam {n} meses para a falência: aporte, peça um empréstimo ou monte um plano de recuperação.', { name: t(c.name), n: left }), 'bad');
    else if (left > 0 && (c.negativeMonths === 3 || left === 1)) pushFeed(g, '🚨', t('{name} segue no vermelho. Faltam {n} meses para a falência!', { name: t(c.name), n: left }), 'bad');
    if (c.negativeMonths >= BANKRUPT_MONTHS) {
      const loss = c.cash - (c.debt ?? 0);
      pushFeed(g, '💥', t('{name} faliu. As dívidas de {v} caíram no seu colo.', { name: t(c.name), v: formatMoney(-loss) }), 'bad');
      changeMoney(g, loss, acc);
      changeStats(g, { felicidade: -20, estresse: 20 }, acc);
      g.company = null;
      g.agenda.empresa = 0;
      g.flags.faliu = ((g.flags.faliu as number) ?? 0) + 1;
    }
  } else {
    c.negativeMonths = 0;
    // Aviso antecipado: o caixa ainda é positivo, mas está acabando.
    const r = runwayMonths(c);
    if (r <= 4 && (!g.flags.aviso_caixa || (g.flags.aviso_caixa as number) < g.t - 4)) {
      g.flags.aviso_caixa = g.t;
      pushFeed(g, '📉', t('O caixa da {name} dura cerca de {n} meses no ritmo atual. Corte custos, aumente as vendas ou peça um empréstimo.', { name: t(c.name), n: Math.max(1, Math.round(r)) }), 'bad');
    }
  }
}

// ---------- Ações do jogador ----------

export function setCompany<K extends 'price' | 'marketing' | 'employees' | 'salaryDraw' | 'manager'>(
  g: GameState, key: K, value: Company[K],
) {
  if (!g.company) return;
  g.company[key] = value;
}

export function investQuality(g: GameState): string {
  const c = g.company;
  if (!c) return '';
  const cost = qualityCost(c);
  if (c.cash < cost) return t('Caixa insuficiente.');
  c.cash -= cost;
  const gain = Math.max(1.5, (100 - c.quality) * 0.12);
  c.quality = clamp(c.quality + gain);
  const msg = t('Investimento em qualidade: +{v} pontos ({v2}).', { v: dec(gain, 1), v2: formatMoney(cost) });
  pushFeed(g, '✨', msg, 'good');
  return msg;
}

export const qualityCost = (c: Company) => Math.round(SECTORS[c.sector].startCost * 0.12 * (1 + c.quality / 50));

const def0 = (c: Company) => SECTORS[c.sector];

export const branchCost = (c: Company) => Math.round(SECTORS[c.sector].branchCost * (1 + (c.branches - 1) * 0.35));

export function openBranch(g: GameState): string {
  const c = g.company;
  if (!c) return '';
  const cost = branchCost(c);
  if (c.cash < cost) return t('Caixa insuficiente: precisa de {v}.', { v: formatMoney(cost) });
  c.cash -= cost;
  c.branches += 1;
  c.employees += 1;
  c.awareness = clamp(c.awareness * 0.85);
  const msg = def0(c).digital ? t('{name} chegou a um novo mercado! 🌎', { name: t(c.name) }) : t('Nova filial da {name} inaugurada! ✂️🎀', { name: t(c.name) });
  pushFeed(g, SECTORS[c.sector].building, msg, 'milestone');
  return msg;
}

export function transferToCompany(g: GameState, amount: number): string {
  const c = g.company;
  if (!c || amount <= 0) return '';
  const v = Math.min(amount, Math.max(0, g.money));
  if (v <= 0) return t('Você não tem dinheiro para aportar.');
  g.money -= v;
  c.cash += v;
  return t('Você aportou {v} na empresa.', { v: formatMoney(v) });
}

export function withdrawFromCompany(g: GameState, amount: number): string {
  const c = g.company;
  if (!c || amount <= 0) return '';
  const v = Math.min(amount, Math.max(0, c.cash));
  if (v <= 0) return t('O caixa está vazio.');
  c.cash -= v;
  g.money += v;
  return t('Você retirou {v} da empresa.', { v: formatMoney(v) });
}

export function sellCompany(g: GameState, priceOverride?: number): string {
  const c = g.company;
  if (!c) return '';
  const value = priceOverride ?? companyValuation(g);
  changeMoney(g, value);
  g.company = null;
  g.agenda.empresa = 0;
  g.flags.vendeu_empresa = true;
  const msg = t('Você vendeu a {name} por {v}. 🤝', { name: t(c.name), v: formatMoney(value) });
  pushFeed(g, '💼', msg, 'milestone');
  return msg;
}

// ---------- Crédito, recuperação e encerramento ----------

/** Limite de crédito disponível: depende do faturamento recente e do tamanho do negócio. */
export function loanLimit(c: Company): number {
  const recent = c.history.slice(-6);
  const avgRev = recent.length ? recent.reduce((a, m) => a + m.revenue, 0) / recent.length : 0;
  const base = SECTORS[c.sector].startCost * 0.3 + avgRev * 2;
  return Math.max(0, Math.round((base - (c.debt ?? 0)) / 500) * 500);
}

export function takeLoan(g: GameState, amount: number): string {
  const c = g.company;
  if (!c || amount <= 0) return '';
  const limit = loanLimit(c);
  if (amount > limit) return limit < 500 ? t('O banco não libera mais crédito para a empresa.') : t('O banco libera no máximo {v}.', { v: formatMoney(limit) });
  c.debt = (c.debt ?? 0) + amount;
  c.debtPay = loanPayment(c.debt);
  c.cash += amount;
  c.negativeMonths = Math.max(0, c.negativeMonths - 2);
  const msg = t('Empréstimo de {v} aprovado. Parcela de {p}/mês por {n} meses (juros de {r}% ao mês).', { v: formatMoney(amount), p: formatMoney(c.debtPay), n: LOAN_TERM, r: dec(LOAN_RATE * 100, 1) });
  pushFeed(g, '🏦', msg, 'info');
  return msg;
}

export function repayLoan(g: GameState): string {
  const c = g.company;
  if (!c || !(c.debt && c.debt > 0)) return t('A empresa não tem dívida.');
  if (c.cash < c.debt) return t('Caixa insuficiente: a dívida é {v}.', { v: formatMoney(c.debt) });
  c.cash -= c.debt;
  c.debt = 0;
  c.debtPay = 0;
  return t('Empréstimo quitado.');
}

const RECOVERY_COOLDOWN = 12;
export function canRestructure(g: GameState): string | null {
  const c = g.company;
  if (!c) return t('Você não tem empresa.');
  if (c.restructuredAt !== undefined && g.t - c.restructuredAt < RECOVERY_COOLDOWN) return t('Você já fez um plano de recuperação há pouco. Aguarde alguns meses.');
  return null;
}

/** Plano de recuperação: enxuga equipe e marketing, normaliza o preço e dá fôlego de caixa. */
export function restructureCompany(g: GameState): string {
  const c = g.company;
  const err = canRestructure(g);
  if (!c || err) return err ?? '';
  const def = SECTORS[c.sector];
  const m = c.last ?? forecast(g, c);
  const base = m.demand / Math.max(0.5, seasonFactor(c.sector, g.t));
  const need = Math.max(def.startStaff > 1 ? Math.ceil(def.startStaff / 2) : 1, Math.ceil((base * 1.05) / def.capPerEmployee));
  const cutStaff = Math.max(0, c.employees - need);
  c.employees = Math.min(c.employees, need);
  c.marketing = Math.min(c.marketing, Math.round((def.mktScale * 0.4 * c.branches) / 50) * 50);
  if (c.price > 1.3 || c.price < 0.9) c.price = 1;
  c.manager = c.manager && m.profit > managerCost(c) ? true : false;
  c.salaryDraw = 0;
  c.reputation = clamp(c.reputation - 3);
  c.negativeMonths = Math.max(0, c.negativeMonths - 3);
  c.restructuredAt = g.t;
  const msg = t('Plano de recuperação: {n} cortes na equipe, marketing enxuto, preço normalizado e pró-labore zerado. Reputação -3.', { n: cutStaff });
  pushFeed(g, '🛟', msg, 'info');
  return msg;
}

/** Fecha a empresa de forma controlada: vende o que sobrou, quita dívidas e devolve o saldo. */
export function closeCompany(g: GameState): string {
  const c = g.company;
  if (!c) return '';
  const salvage = Math.round(SECTORS[c.sector].startCost * 0.15 * c.branches);
  const net = c.cash + salvage - (c.debt ?? 0);
  changeMoney(g, net);
  g.company = null;
  g.agenda.empresa = 0;
  g.flags.fechou_empresa = true;
  const msg = net >= 0
    ? t('Você encerrou a {name} de forma organizada e recebeu {v}.', { name: t(c.name), v: formatMoney(net) })
    : t('Você encerrou a {name}. As dívidas de {v} ficaram com você.', { name: t(c.name), v: formatMoney(-net) });
  pushFeed(g, '📦', msg, 'info');
  return msg;
}

/** Gerente só compensa quando o lucro médio cobre o salário dele com folga. */
export function managerWorthIt(c: Company): boolean {
  const recent = c.history.slice(-6);
  if (!recent.length) return false;
  const avg = recent.reduce((a, m) => a + m.profit, 0) / recent.length;
  // Se o gerente já está contratado, o lucro atual já o inclui.
  return avg - (c.manager ? 0 : managerCost(c)) > managerCost(c) * 0.5;
}

export type Insight = { icon: string; text: string; tone: 'good' | 'bad' | 'info' };

/** Dicas do "consultor" — transformam números em linguagem humana. */
export function advisorInsights(g: GameState, max = 4): Insight[] {
  const c = g.company;
  if (!c || !c.last) return c ? [{ icon: '🕐', text: t('Primeiro mês de operação. Avance o tempo para ver os resultados.'), tone: 'info' }] : [];
  const def = SECTORS[c.sector];
  const m = c.last;
  const out: Insight[] = [];
  const runway = runwayMonths(c);
  if (c.cash < 0) out.push({ icon: '🚨', text: t('Caixa negativo há {n} meses. Em {left} meses a empresa quebra: aporte, empréstimo ou plano de recuperação agora.', { n: c.negativeMonths, left: Math.max(0, BANKRUPT_MONTHS - c.negativeMonths) }), tone: 'bad' });
  else if (runway <= 6) out.push({ icon: '⏳', text: t('No ritmo atual o caixa dura cerca de {n} meses. Hora de cortar custos ou captar dinheiro.', { n: Math.max(1, Math.round(runway)) }), tone: 'bad' });
  if (m.demand > m.capacity * 1.15) out.push({ icon: '🚶‍♂️🚶‍♀️🚶', text: t('Filas! {v} clientes não foram atendidos. Contrate mais gente.', { v: m.demand - m.capacity }), tone: 'bad' });
  if (m.capacity > m.demand * 1.6 && c.employees > 1) out.push({ icon: '🥱', text: t('Equipe ociosa. Dá pra reduzir funcionários ou investir em marketing.'), tone: 'info' });
  if (c.awareness < 25) out.push({ icon: '📣', text: t('Pouca gente conhece sua marca. Aumente o marketing.'), tone: 'info' });
  if (c.quality < 40) out.push({ icon: '🧪', text: t('Clientes reclamam da qualidade. Invista ou dedique mais horas.'), tone: 'bad' });
  const unitMargin = def.ticket * c.price - def.unitCost;
  if (unitMargin <= 0) out.push({ icon: '🧮', text: t('Cada venda dá prejuízo: o preço não cobre nem o custo do produto.'), tone: 'bad' });
  if (c.price > 1.5 && m.demand < m.capacity) out.push({ icon: '🏷️', text: t('Preço salgado está espantando clientes.'), tone: 'info' });
  if (c.price < 0.8 && m.demand > m.capacity) out.push({ icon: '💡', text: t('Sobra cliente: você pode cobrar mais caro.'), tone: 'info' });
  if (c.manager && m.profit < 0 && managerCost(c) > Math.abs(m.profit) * 0.5) out.push({ icon: '🧑‍💼', text: t('O gerente custa {v}/mês e pesa no resultado. Considere cuidar você mesmo por um tempo.', { v: formatMoney(managerCost(c)) }), tone: 'info' });
  if (c.salaryDraw > 0 && m.profit < 0) out.push({ icon: '💼', text: t('Você retira {v}/mês de pró-labore com a empresa no prejuízo. Reduza até a casa se equilibrar.', { v: formatMoney(c.salaryDraw) }), tone: 'info' });
  if (!c.manager && effectiveAgenda(g).empresa < 10) out.push({ icon: '🕰️', text: t('Você dedica pouco tempo à empresa e não tem gerente: a qualidade tende a cair.'), tone: 'info' });
  const next = seasonFactor(c.sector, g.t + 1);
  if (next <= 0.8 && def.season !== 'flat') out.push({ icon: '🍂', text: t('Mês que vem costuma ser fraco no seu setor ({p}% do normal). Segure a reserva de caixa.', { p: Math.round(next * 100) }), tone: 'info' });
  else if (next >= 1.2 && def.season !== 'flat') out.push({ icon: '🎉', text: t('Mês que vem costuma ser forte ({p}% do normal). Garanta equipe e estoque.', { p: Math.round(next * 100) }), tone: 'good' });
  if ((c.debt ?? 0) > 0) out.push({ icon: '🏦', text: t('Dívida de {v}, parcela de {p}/mês.', { v: formatMoney(c.debt ?? 0), p: formatMoney(c.debtPay ?? 0) }), tone: 'info' });
  if (m.profit > 0 && c.cash > branchCost(c) * 1.3) out.push({ icon: '🗺️', text: t('Caixa saudável. Que tal abrir uma filial?'), tone: 'good' });
  if (m.profit < 0) out.push({ icon: '🩸', text: t('Prejuízo de {v} no mês.', { v: formatMoney(-m.profit) }), tone: 'bad' });
  if (!out.length) out.push({ icon: '👌', text: t('Operação redondinha. Continue assim!'), tone: 'good' });
  // Urgentes (bad) primeiro.
  out.sort((a, b) => Number(b.tone === 'bad') - Number(a.tone === 'bad'));
  return out.slice(0, max);
}
