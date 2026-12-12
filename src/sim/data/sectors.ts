import type { SectorId } from '../types';

/** Perfis de sazonalidade: 12 multiplicadores de demanda (jan..dez), média ~1. */
export type SeasonId = 'flat' | 'festas' | 'varejo' | 'aulas' | 'verao' | 'safra' | 'frio';

export const SEASONS: Record<SeasonId, number[]> = {
  flat: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  /** Fim de ano forte, começo do ano fraco. */
  festas: [0.8, 0.85, 0.9, 0.95, 1, 1, 1.05, 1, 1, 1.05, 1.15, 1.25],
  /** Dia das Mães, Black Friday e Natal. */
  varejo: [0.8, 0.8, 0.9, 0.95, 1.1, 0.95, 0.9, 0.9, 0.95, 1.05, 1.3, 1.4],
  /** Volta às aulas em janeiro/fevereiro e julho/agosto. */
  aulas: [1.35, 1.3, 1.05, 0.9, 0.85, 0.85, 1.15, 1.1, 0.9, 0.85, 0.8, 0.7],
  /** Verão e começo do ano. */
  verao: [1.25, 1.2, 1.05, 0.95, 0.85, 0.8, 0.8, 0.85, 0.95, 1.05, 1.1, 1.2],
  /** Colheita concentrada: entressafra muito fraca. */
  safra: [0.6, 0.7, 1.3, 1.9, 1.9, 1.4, 1, 0.8, 0.7, 0.6, 0.6, 0.5],
  /** Inverno aquece o negócio. */
  frio: [0.8, 0.8, 0.9, 1, 1.15, 1.25, 1.25, 1.15, 1, 0.9, 0.85, 0.8],
};

export interface SectorDef {
  id: SectorId;
  name: string;
  icon: string;
  building: string;
  startCost: number;
  /** Ticket médio por cliente/mês com preço 1.0. */
  ticket: number;
  unitCost: number;
  /** Clientes potenciais por filial por mês. */
  market: number;
  capPerEmployee: number;
  salary: number;
  fixed: number;
  branchCost: number;
  /** Verba de marketing que leva a ~63% de alcance. */
  mktScale: number;
  pitch: string;
  /** Salário mensal de um gerente (base; ajustado pelo custo salarial da cidade). */
  mgr: number;
  /** Funcionários iniciais. */
  startStaff: number;
  season: SeasonId;
  /** 0 a 1: oscilação da demanda e chance de imprevistos caros. */
  risk: number;
  /** Texto do imprevisto típico do setor (aparece no feed). */
  mishap: string;
  /** Negócio digital: expande para "mercados" em vez de "filiais". */
  digital?: boolean;
  /** Dificuldade percebida (1 fácil .. 5 difícil), para a UI. */
  difficulty: 1 | 2 | 3 | 4 | 5;
}

export const SECTORS: Record<SectorId, SectorDef> = {
  cafe: {
    id: 'cafe', name: 'Cafeteria', icon: '☕', building: '🏪', startCost: 20000, ticket: 18, unitCost: 6,
    market: 2250, capPerEmployee: 600, salary: 1900, fixed: 3000, branchCost: 25000, mktScale: 2000,
    pitch: 'Barata para começar, margens apertadas. Ótima para aprender.',
    mgr: 2600, startStaff: 1, season: 'frio', risk: 0.15, difficulty: 1,
    mishap: 'A máquina de espresso quebrou e foi preciso consertar às pressas.',
  },
  roupas: {
    id: 'roupas', name: 'Loja de Roupas', icon: '👕', building: '🏬', startCost: 40000, ticket: 120, unitCost: 45,
    market: 610, capPerEmployee: 150, salary: 2100, fixed: 6000, branchCost: 45000, mktScale: 3500,
    pitch: 'Marketing e qualidade fazem toda a diferença.',
    mgr: 3200, startStaff: 1, season: 'varejo', risk: 0.25, difficulty: 2,
    mishap: 'Um lote de peças veio com defeito e foi devolvido com prejuízo.',
  },
  app: {
    id: 'app', name: 'Startup de App', icon: '📱', building: '🏢', startCost: 30000, ticket: 12, unitCost: 1,
    market: 3400, capPerEmployee: 1500, salary: 4500, fixed: 1500, branchCost: 60000, mktScale: 4000,
    pitch: 'Alto risco, escala enorme. Novos mercados = novas "filiais".',
    mgr: 5500, startStaff: 1, season: 'flat', risk: 0.5, difficulty: 4, digital: true,
    mishap: 'Os servidores caíram num pico de acesso e a conta de nuvem explodiu.',
  },
  academia: {
    id: 'academia', name: 'Academia', icon: '🏋️', building: '🏟️', startCost: 60000, ticket: 110, unitCost: 10,
    market: 630, capPerEmployee: 120, salary: 2300, fixed: 9000, branchCost: 70000, mktScale: 3000,
    pitch: 'Cara de abrir, receita recorrente e estável.',
    mgr: 3600, startStaff: 1, season: 'verao', risk: 0.1, difficulty: 2,
    mishap: 'Uma esteira pifou e a manutenção custou caro.',
  },
  restaurante: {
    id: 'restaurante', name: 'Restaurante', icon: '🍽️', building: '🍴', startCost: 55000, ticket: 65, unitCost: 24,
    market: 1500, capPerEmployee: 220, salary: 2200, fixed: 8000, branchCost: 60000, mktScale: 3000,
    pitch: 'Casa cheia no fim do ano. Insumos caros e muita rotina.',
    mgr: 3400, startStaff: 2, season: 'festas', risk: 0.3, difficulty: 3,
    mishap: 'A câmara fria falhou e você perdeu uma semana de insumos.',
  },
  eletronicos: {
    id: 'eletronicos', name: 'Loja de Eletrônicos', icon: '🔌', building: '🏬', startCost: 70000, ticket: 420, unitCost: 300,
    market: 870, capPerEmployee: 45, salary: 2300, fixed: 9000, branchCost: 80000, mktScale: 4500,
    pitch: 'Ticket alto e margem fina. Black Friday decide o ano.',
    mgr: 3500, startStaff: 2, season: 'varejo', risk: 0.3, difficulty: 3,
    mishap: 'Um fornecedor atrasou a entrega e você teve de comprar mais caro.',
  },
  agencia: {
    id: 'agencia', name: 'Agência de Marketing', icon: '📢', building: '🏢', startCost: 35000, ticket: 2500, unitCost: 500,
    market: 20, capPerEmployee: 12, salary: 4200, fixed: 4000, branchCost: 50000, mktScale: 3000,
    pitch: 'Poucos clientes grandes. Reputação vale mais que preço.',
    mgr: 5500, startStaff: 1, season: 'festas', risk: 0.35, difficulty: 3,
    mishap: 'Um cliente grande atrasou o pagamento e o caixa sentiu.',
  },
  games: {
    id: 'games', name: 'Estúdio de Games', icon: '🎮', building: '🕹️', startCost: 90000, ticket: 25, unitCost: 3,
    market: 3500, capPerEmployee: 4000, salary: 5500, fixed: 5000, branchCost: 90000, mktScale: 7000,
    pitch: 'Pode estourar ou encalhar. Qualidade é tudo, e o caixa precisa aguentar.',
    mgr: 6500, startStaff: 2, season: 'festas', risk: 0.7, difficulty: 5, digital: true,
    mishap: 'Um bug grave no lançamento rendeu reembolsos em massa.',
  },
  fabrica: {
    id: 'fabrica', name: 'Fábrica Pequena', icon: '🏭', building: '🏭', startCost: 150000, ticket: 40, unitCost: 22,
    market: 7500, capPerEmployee: 900, salary: 2000, fixed: 22000, branchCost: 160000, mktScale: 4000,
    pitch: 'Custo fixo pesado, volume grande e receita estável.',
    mgr: 4200, startStaff: 4, season: 'flat', risk: 0.2, difficulty: 3,
    mishap: 'Uma máquina parou e a linha de produção ficou travada por dias.',
  },
  clinica: {
    id: 'clinica', name: 'Clínica', icon: '🩺', building: '🏥', startCost: 120000, ticket: 220, unitCost: 40,
    market: 860, capPerEmployee: 90, salary: 6000, fixed: 16000, branchCost: 130000, mktScale: 3500,
    pitch: 'Profissionais caros, demanda constante e reputação decisiva.',
    mgr: 6000, startStaff: 2, season: 'frio', risk: 0.2, difficulty: 3,
    mishap: 'Um equipamento precisou de manutenção urgente e cara.',
  },
  idiomas: {
    id: 'idiomas', name: 'Escola de Idiomas', icon: '🗣️', building: '🏫', startCost: 30000, ticket: 280, unitCost: 25,
    market: 137, capPerEmployee: 60, salary: 2600, fixed: 4500, branchCost: 40000, mktScale: 2000,
    pitch: 'Matrículas explodem em janeiro e julho. Receita recorrente.',
    mgr: 3400, startStaff: 1, season: 'aulas', risk: 0.15, difficulty: 2,
    mishap: 'Um professor pediu demissão no meio do semestre e a turma reclamou.',
  },
  ecommerce: {
    id: 'ecommerce', name: 'E-commerce', icon: '📦', building: '🏢', startCost: 45000, ticket: 95, unitCost: 52,
    market: 1020, capPerEmployee: 500, salary: 2000, fixed: 3500, branchCost: 50000, mktScale: 6000,
    pitch: 'Vive de marketing e logística. Black Friday é o jogo.',
    mgr: 3200, startStaff: 1, season: 'varejo', risk: 0.35, difficulty: 3, digital: true,
    mishap: 'Uma greve de transportadoras atrasou as entregas e gerou reembolsos.',
  },
  barbearia: {
    id: 'barbearia', name: 'Barbearia / Salão', icon: '💈', building: '💈', startCost: 15000, ticket: 55, unitCost: 8,
    market: 375, capPerEmployee: 160, salary: 1700, fixed: 1800, branchCost: 18000, mktScale: 900,
    pitch: 'Barata, simples e com clientela fiel. Cresce devagar.',
    mgr: 2400, startStaff: 1, season: 'festas', risk: 0.1, difficulty: 1,
    mishap: 'Um equipamento quebrou e a cadeira ficou parada.',
  },
  transportadora: {
    id: 'transportadora', name: 'Transportadora', icon: '🚚', building: '🚛', startCost: 100000, ticket: 900, unitCost: 520,
    market: 277, capPerEmployee: 25, salary: 2600, fixed: 12000, branchCost: 110000, mktScale: 2500,
    pitch: 'Combustível e manutenção mordem a margem. Contratos dão estabilidade.',
    mgr: 3800, startStaff: 2, season: 'varejo', risk: 0.4, difficulty: 4,
    mishap: 'O diesel disparou e um caminhão foi parar na oficina.',
  },
  agro: {
    id: 'agro', name: 'Fazenda / Agro', icon: '🌾', building: '🚜', startCost: 110000, ticket: 1500, unitCost: 620,
    market: 100, capPerEmployee: 60, salary: 1800, fixed: 9000, branchCost: 120000, mktScale: 1500,
    pitch: 'Receita concentrada na safra e clima imprevisível. Exige reserva de caixa.',
    mgr: 3500, startStaff: 2, season: 'safra', risk: 0.6, difficulty: 5,
    mishap: 'Uma geada atingiu a lavoura e parte da safra foi perdida.',
  },
};
