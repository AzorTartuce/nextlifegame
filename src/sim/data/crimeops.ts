/** Negócios ilegais contínuos: renda mensal em troca de calor, risco e rivais. Tudo abstrato, só mecânica de jogo. */
export interface OpDef {
  id: string;
  name: string;
  icon: string;
  desc: string;
  minAge: number;
  /** Custo de montar o negócio (nível 1). */
  setup: number;
  /** Renda mensal por nível, antes de custos. */
  income: [number, number];
  /** Calor mensal por nível. */
  heat: number;
  /** Chance mensal de estouro (por nível). */
  bust: number;
  /** Crime usado como acusação se o negócio for descoberto. */
  crime: string;
  /** Inteligência mínima. */
  minInt?: number;
  /** Pode viciar o dono (mexe com vício de drogas). */
  drug?: boolean;
}

export const OPS: OpDef[] = [
  { id: 'op_revenda', name: 'Revenda de produtos ilegais', icon: '💊', desc: 'Uma rede pequena de revenda no bairro. Renda constante, calor constante.', minAge: 16, setup: 3000, income: [400, 1400], heat: 1.6, bust: 0.012, crime: 'trafico', drug: true },
  { id: 'op_receptacao', name: 'Desmanche e receptação', icon: '🔧', desc: 'Peças e mercadorias sem procedência, com compradores fiéis.', minAge: 18, setup: 12000, income: [1000, 3800], heat: 2.2, bust: 0.013, crime: 'receptacao' },
  { id: 'op_jogo', name: 'Jogo clandestino', icon: '🎲', desc: 'Uma casa de apostas sem alvará, aberta de quinta a domingo.', minAge: 18, setup: 10000, income: [1200, 4000], heat: 2, bust: 0.012, crime: 'jogo_ilegal' },
  { id: 'op_contrabando', name: 'Rota de contrabando', icon: '🚢', desc: 'Cargas sem nota que cruzam a cidade toda semana.', minAge: 18, setup: 15000, income: [1500, 5000], heat: 2.5, bust: 0.015, crime: 'contrabando' },
  { id: 'op_falsificacao', name: 'Oficina de falsificação', icon: '🖨️', desc: 'Documentos e produtos falsos para quem não faz perguntas.', minAge: 18, setup: 20000, income: [1800, 5500], heat: 2.4, bust: 0.014, crime: 'falsificar', minInt: 40 },
  { id: 'op_ciber', name: 'Operação de cibercrime', icon: '💻', desc: 'Ataques e fraudes digitais rodando em segundo plano.', minAge: 16, setup: 8000, income: [1000, 6000], heat: 1.8, bust: 0.014, crime: 'ciberataque', minInt: 50 },
  { id: 'op_golpes', name: 'Central de golpes', icon: '🎭', desc: 'Uma equipe de telefonistas aplicando estelionato em escala.', minAge: 18, setup: 18000, income: [2000, 6500], heat: 2.6, bust: 0.015, crime: 'golpe' },
];
export const opById = (id: string) => OPS.find((o) => o.id === id)!;

export const MAX_OPS = 4;
export const MAX_LEVEL = 3;
export const MAX_CREW = 10;
export const MAX_TURF = 5;
export const CREW_COST = 2500;
export const CREW_WAGE = 300;
export const LAWYER_FEE = 1500;
export const LAUNDER_FEE = 0.22;
