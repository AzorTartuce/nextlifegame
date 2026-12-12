import type { GameState } from '../types';

/** Bicos avulsos (freelas). `pay` é o valor-base por trabalho, escalado pelo salário da cidade e pela reputação. */
export interface GigDef {
  id: string;
  icon: string;
  name: string;
  desc: string;
  pay: number;
  minAge: number;
  /** Motivo pelo qual o jogador não pode fazer este bico, ou null. */
  need: (g: GameState) => string | null;
  /** Estresse que o bico custa. */
  stress: number;
  /** Habilidade que mais pesa no pagamento. */
  skill: 'inteligencia' | 'carisma' | 'saude' | 'aparencia';
}

const hasDegree = (g: GameState, ...d: string[]) => d.some((x) => (g.education.degrees as string[]).includes(x));

export const GIGS: GigDef[] = [
  { id: 'faxina', icon: '🧹', name: 'Faxina e pequenos reparos', desc: 'Casas e escritórios precisam de uma mão. Paga pouco, mas sempre tem.', pay: 450, minAge: 16, need: (g) => (g.player.stats.saude < 35 ? 'Saúde 35' : null), stress: 3, skill: 'saude' },
  { id: 'aulas', icon: '🧑‍🏫', name: 'Aulas particulares', desc: 'Reforço escolar para quem está perdido em matemática.', pay: 700, minAge: 16, need: (g) => (g.player.stats.inteligencia < 55 ? 'Inteligência 55' : null), stress: 2, skill: 'inteligencia' },
  { id: 'programacao', icon: '💻', name: 'Freela de programação', desc: 'Um site, um bot, um sistema de estoque. Cliente com pressa.', pay: 1500, minAge: 16, need: (g) => (hasDegree(g, 'tecnologia') || g.player.stats.inteligencia >= 70 ? null : 'Diploma: Ciência da Computação'), stress: 4, skill: 'inteligencia' },
  { id: 'design', icon: '🎨', name: 'Freela de design', desc: 'Logotipo, cardápio, post de rede social. O cliente quer "mais pop".', pay: 1100, minAge: 16, need: (g) => (hasDegree(g, 'artes') || g.player.stats.aparencia >= 60 ? null : 'Diploma: Artes & Design'), stress: 3, skill: 'aparencia' },
  { id: 'redacao', icon: '📝', name: 'Redação e tradução', desc: 'Textos, legendas e traduções por encomenda.', pay: 900, minAge: 16, need: (g) => (hasDegree(g, 'letras', 'jornalismo') || g.player.stats.inteligencia >= 55 ? null : 'Inteligência 55'), stress: 2, skill: 'inteligencia' },
  { id: 'foto', icon: '📷', name: 'Fotografar um evento', desc: 'Aniversários, formaturas e casamentos de gente que "tem uma câmera boa".', pay: 1000, minAge: 16, need: (g) => (g.player.stats.carisma < 40 ? 'Carisma 40' : null), stress: 3, skill: 'carisma' },
  { id: 'corrida', icon: '🚗', name: 'Corridas de aplicativo', desc: 'Rodar à noite com o carro, a playlist e a paciência.', pay: 650, minAge: 18, need: (g) => (g.life.licenses.carro ? null : 'Licença: carteira de motorista'), stress: 3, skill: 'carisma' },
  { id: 'obra', icon: '🧱', name: 'Mão de obra em reformas', desc: 'Carregar saco, pintar parede, trocar piso. Puxado e honesto.', pay: 800, minAge: 18, need: (g) => (g.player.stats.saude < 50 ? 'Saúde 50' : null), stress: 4, skill: 'saude' },
  { id: 'festa', icon: '🎧', name: 'Animar festas', desc: 'Som, microfone e a coragem de dançar primeiro.', pay: 1000, minAge: 16, need: (g) => (g.player.stats.carisma < 55 ? 'Carisma 55' : null), stress: 2, skill: 'carisma' },
  { id: 'consultoria', icon: '📋', name: 'Consultoria avulsa', desc: 'Um diagnóstico rápido para pequenas empresas. Exige diploma e nome no mercado.', pay: 3000, minAge: 21, need: (g) => (!g.education.degrees.length ? 'Ensino superior' : g.life.renda.rep < 30 ? 'Reputação de freelancer 30' : null), stress: 3, skill: 'inteligencia' },
];

/** Pequenos negócios que rendem sem você: máquinas, lavanderias, carrinhos... */
export interface BizDef {
  id: string;
  icon: string;
  name: string;
  desc: string;
  /** Investimento inicial (escalado pelo custo de vida da cidade). */
  cost: number;
  /** Rendimento líquido mensal médio, em fração do investimento. */
  yield: number;
  /** Chance mensal de um conserto/prejuízo. */
  breakdown: number;
  max: number;
}

export const BIZ: BizDef[] = [
  { id: 'vending', icon: '🥤', name: 'Máquinas de venda', desc: 'Refrigerante, salgadinho e café em pontos movimentados. Reponha e recolha as moedas.', cost: 5000, yield: 0.022, breakdown: 0.04, max: 4 },
  { id: 'lavanderia', icon: '🧺', name: 'Lavanderia self-service', desc: 'Máquinas de lavar de moeda em bairro de prédios. Rende estável.', cost: 28000, yield: 0.018, breakdown: 0.03, max: 2 },
  { id: 'carrinho', icon: '🌭', name: 'Carrinho de lanches', desc: 'Um ponto fixo e um funcionário. Rende mais, oscila mais.', cost: 7000, yield: 0.028, breakdown: 0.07, max: 3 },
  { id: 'bikes', icon: '🚲', name: 'Aluguel de bicicletas', desc: 'Bikes para turistas e para quem esqueceu o carro. Chuva derruba as vendas.', cost: 12000, yield: 0.021, breakdown: 0.05, max: 2 },
];

export const bizById = (id: string) => BIZ.find((b) => b.id === id);

export const BOOK_TITLES = [
  'O Último Verão', 'Cartas ao Vento', 'Memórias de um Caderno', 'A Cidade Sem Relógios', 'Sombras na Varanda',
  'O Segredo do Farol', 'Pequeno Manual de Recomeços', 'Fio de Silêncio', 'A Casa dos Ecos', 'Noites de Papel',
];
export const SONG_TITLES = [
  'Coração de Vidro', 'Madrugada', 'Pra Te Esperar', 'Onda Nova', 'Linha do Horizonte',
  'Sem Pressa', 'Luz do Fim da Tarde', 'Dança Comigo', 'Voo Baixo', 'Meu Lugar',
];
export const CHANNEL_NAMES = ['Canal do Dia a Dia', 'Vida em Pixels', 'Câmera na Mão', 'Papo Reto', 'Mundo Aberto', 'Bastidores', 'Giro Digital'];
