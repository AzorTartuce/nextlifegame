import { t } from '../../../i18n';
import { changeMoney, clamp } from '../../core';
import { crimeById } from '../../data/crime';
import { addCondition } from '../../systems/health';
import { acquit, arrest, attemptCrime, serveSentence } from '../../systems/crime';
import { lawyerEdge, snitchDeal } from '../../systems/crimeops';
import { queueDeath } from '../../systems/lifestate';
import { role } from '../binders';
import type { GameState } from '../../types';
import type { Storylet } from '../engine';

const trial = (g: GameState) => g.life.crime.trial!;
const serve = (g: GameState, mult: number) => serveSentence(g, Math.max(1, Math.round(trial(g).months * mult)), trial(g).crime);
const pena = (months: number) => (months >= 24 ? t('{n} anos', { n: Math.round(months / 12) }) : t('{n} meses', { n: months }));
const conduct = (g: GameState, d: number) => { if (g.life.crime.prison) g.life.crime.prison.conduct = clamp(g.life.crime.prison.conduct + d); };

export const CRIME: Storylet[] = [
  {
    id: 'julgamento', title: 'Julgamento', icon: '⚖️', scene: 'perigo', manual: true,
    bind: {
      crime: (g) => t(crimeById(trial(g).crime).name),
      pena: (g) => pena(trial(g).months),
      custo: (g) => String(Math.round(3000 + trial(g).months * 250)),
      suborno: (g) => String(Math.round(8000 + trial(g).months * 500)),
      fianca: (g) => String(Math.round(4000 + trial(g).months * 250)),
    },
    text: 'Você está no tribunal, acusado de: {crime}. O promotor pede {pena} de prisão. O que você faz?',
    choices: [
      {
        label: 'Aceitar o advogado público', hint: 'Grátis',
        outcomes: [
          { chance: (g) => 0.12 + g.player.stats.inteligencia / 600, text: 'O defensor público fez milagre: faltaram provas e você foi absolvido.', effects: { run: (g) => { acquit(g); } } },
          { chance: 1, text: 'O defensor tinha quarenta processos naquela manhã. Condenado.', effects: { run: (g) => { serve(g, 1); } } },
        ],
      },
      {
        label: 'Contratar um advogado particular ({$custo})', when: (g, ctx) => g.money >= Number(ctx.custo),
        effects: { run: (g, ctx) => { changeMoney(g, -Number(ctx.custo)); } },
        outcomes: [
          { chance: (g) => 0.42 + g.player.stats.inteligencia / 500, text: 'O advogado caro desmontou o caso da acusação. Absolvido!', effects: { run: (g) => { acquit(g); } } },
          { chance: 1, text: 'Nem o melhor advogado salvou você, mas ele negociou uma pena menor.', effects: { run: (g) => { serve(g, 0.8); } } },
        ],
      },
      { label: 'Confessar e negociar a pena', text: 'Você confessou. O juiz reconheceu a colaboração e reduziu a pena.', effects: { run: (g) => { serve(g, 0.6); } } },
      {
        label: 'Subornar o juiz ({$suborno})', hint: 'Muito arriscado', when: (g, ctx) => g.money >= Number(ctx.suborno),
        effects: { karma: -8, run: (g, ctx) => { changeMoney(g, -Number(ctx.suborno)); } },
        outcomes: [
          { chance: 0.4, text: 'O envelope sumiu da mesa e o processo, do tribunal. Absolvido.', effects: { run: (g) => { acquit(g); } } },
          { chance: 1, text: 'O juiz era honesto. Agora há mais uma acusação.', effects: { run: (g) => { serve(g, 1.4); } } },
        ],
      },
      {
        label: 'Usar o seu advogado criminalista', hint: 'Mensalidade já paga', when: (g) => g.life.crime.ext.lawyer,
        outcomes: [
          { chance: (g) => 0.4 + lawyerEdge(g) + g.player.stats.inteligencia / 600, text: 'O seu advogado conhecia cada brecha do processo. Absolvido!', effects: { run: (g) => { acquit(g); } } },
          { chance: 1, text: 'Seu advogado não conseguiu a absolvição, mas negociou uma pena bem menor.', effects: { run: (g) => { serve(g, 0.65); } } },
        ],
      },
      {
        label: 'Pagar fiança e recorrer em liberdade ({$fianca})', hint: 'Protege seus bens', when: (g, ctx) => g.life.crime.ext.lawyer && g.money >= Number(ctx.fianca),
        effects: { run: (g, ctx) => { changeMoney(g, -Number(ctx.fianca)); g.life.crime.ext.bail = true; } },
        outcomes: [
          { chance: 0.4, text: 'O recurso foi aceito e a pena caiu pela metade.', effects: { run: (g) => { serve(g, 0.5); } } },
          { chance: 1, text: 'O recurso foi negado, mas seus bens ficaram protegidos do confisco.', effects: { run: (g) => { serve(g, 0.9); } } },
        ],
      },
      {
        label: 'Fazer uma delação premiada', hint: 'Entrega o grupo e os negócios', when: (g) => !!g.life.crime.gang || g.life.crime.ext.ops.length > 0 || g.life.crime.ext.crew > 0,
        text: 'Você entregou o esquema. A pena encolheu, mas agora tem gente querendo vê-lo calado.',
        effects: { run: (g) => { snitchDeal(g); serve(g, 0.35); } },
      },
    ],
    en: {
      title: 'Trial', text: 'You are in court, charged with: {crime}. The prosecutor asks for {pena} in prison. What do you do?',
      choices: [
        { label: 'Accept the public defender', hint: 'Free', outcomes: ['The public defender worked a miracle: evidence was missing and you were acquitted.', 'The defender had forty cases that morning. Convicted.'] },
        { label: 'Hire a private lawyer ({$custo})', outcomes: ['The expensive lawyer dismantled the prosecution’s case. Acquitted!', 'Not even the best lawyer could save you, but he negotiated a lighter sentence.'] },
        { label: 'Confess and negotiate', text: 'You confessed. The judge recognized your cooperation and reduced the sentence.' },
        { label: 'Bribe the judge ({$suborno})', hint: 'Very risky', outcomes: ['The envelope vanished from the desk and the case from the court. Acquitted.', 'The judge was honest. Now there is one more charge.'] },
        { label: 'Use your criminal defense lawyer', hint: 'Retainer already paid', outcomes: ['Your lawyer knew every loophole in the case. Acquitted!', 'Your lawyer could not get an acquittal, but negotiated a much lighter sentence.'] },
        { label: 'Post bail and appeal while free ({$fianca})', hint: 'Protects your assets', outcomes: ['The appeal was accepted and the sentence was cut in half.', 'The appeal was denied, but your assets were protected from seizure.'] },
        { label: 'Take a plea deal', hint: 'Hands over the group and businesses', text: 'You gave up the scheme. The sentence shrank, but now people want you silent.' },
      ],
    },
  },

  // ---------- Convites do mundo do crime ----------
  {
    id: 'convite_furto', title: 'Aposta de amigos', icon: '🛍️', scene: 'perigo', minAge: 12, maxAge: 22, cooldown: 36,
    bind: { amigo: role('amigo', 'conhecido') },
    text: '{amigo.nome} desafia: "Aposto que você não tem coragem de pegar um doce naquela loja sem pagar."',
    choices: [
      { label: 'Aceitar o desafio', effects: { run: (g) => attemptCrime(g, 'furto_loja', true) } },
      { label: 'Recusar', text: '"Prefiro ficar com meu nome limpo." {amigo.nome} zoou um pouco, mas respeitou.', effects: { karma: 1 } },
    ],
    en: { title: 'Dare from friends', text: '{amigo.nome} dares you: “Bet you do not have the guts to grab candy at that store without paying.”', choices: [{ label: 'Take the dare' }, { label: 'Decline', text: '“I would rather keep my record clean.” {amigo.nome} teased a bit, but respected it.' }] },
  },
  {
    id: 'dinheiro_facil', title: 'Dinheiro fácil', icon: '🤑', scene: 'dinheiro', minAge: 18, cooldown: 48, weight: 0.6,
    when: (g) => g.money < 1000 || (g.life.counters.crimes ?? 0) > 0,
    text: 'Um conhecido sussurra um esquema: "Meia hora de trabalho, sem risco, dinheiro na hora."',
    choices: [
      { label: 'Entrar no esquema', effects: { run: (g) => attemptCrime(g, 'golpe', true) } },
      { label: 'Dizer que não', text: 'Você foi embora antes de ouvir os detalhes. Dormiu em paz.', effects: { karma: 2 } },
    ],
    en: { title: 'Easy money', text: 'An acquaintance whispers a scheme: “Half an hour of work, no risk, cash on the spot.”', choices: [{ label: 'Join the scheme' }, { label: 'Say no', text: 'You left before hearing the details. You slept in peace.' }] },
  },

  // ---------- Vida na prisão ----------
  {
    id: 'prisao_briga', title: 'Briga no pátio', icon: '🥊', scene: 'perigo', prison: true, cooldown: 6, weight: 1.2,
    text: 'No pátio, um detento esbarra em você de propósito. O pátio inteiro está olhando.',
    choices: [
      {
        label: 'Revidar', hint: 'Saúde ajuda',
        outcomes: [
          { chance: (g) => 0.4 + g.player.stats.saude / 400 + (g.life.health.martial ? Math.floor(g.life.health.martial.belt) * 0.06 : 0), text: 'Você foi mais rápido. Ninguém mexeu com você de novo.', effects: { stats: { carisma: 1, estresse: 4 }, run: (g) => { conduct(g, -10); } } },
          { chance: 1, text: 'A briga terminou na enfermaria, e você é quem estava na maca.', effects: { stats: { saude: -15, estresse: 8 }, run: (g) => { conduct(g, -10); } } },
        ],
      },
      { label: 'Apanhar calado', text: 'Doeu, mas você evitou problemas maiores com a direção.', effects: { stats: { saude: -8, estresse: 6 }, run: (g) => { conduct(g, 2); } } },
      { label: 'Pedir proteção a um grupo', text: 'Eles aceitaram. Agora você deve favores.', effects: { karma: -2, run: (g) => { if (g.life.crime.prison) g.life.crime.prison.gang = 'grupo'; conduct(g, -8); } } },
    ],
    en: { title: 'Yard fight', text: 'In the yard, an inmate bumps into you on purpose. The whole yard is watching.', choices: [{ label: 'Fight back', hint: 'Health helps', outcomes: ['You were faster. Nobody messed with you again.', 'The fight ended in the infirmary, and you were the one on the stretcher.'] }, { label: 'Take it quietly', text: 'It hurt, but you avoided bigger trouble with the warden.' }, { label: 'Ask a group for protection', text: 'They accepted. Now you owe favors.' }] },
  },
  {
    id: 'prisao_visita', title: 'Dia de visita', icon: '💌', scene: 'casa', prison: true, cooldown: 8,
    bind: { p: role('mae', 'pai', 'conjuge', 'parceiro', 'irmao', 'amigo', 'filho') },
    text: '{p.nome} atravessou a cidade para te ver por vinte minutos através do vidro.',
    effects: { stats: { felicidade: 8, estresse: -6 }, rel: { p: 8 } },
    en: { title: 'Visiting day', text: '{p.nome} crossed the city to see you for twenty minutes through the glass.' },
  },
  {
    id: 'prisao_motim', title: 'Rebelião', icon: '🔥', scene: 'perigo', prison: true, cooldown: 24, weight: 0.4,
    text: 'Gritos nos corredores: uma rebelião começou. Os portões da ala estão abertos.',
    choices: [
      {
        label: 'Participar', hint: 'Perigoso',
        outcomes: [
          { chance: 0.1, text: 'A situação saiu do controle. Você não saiu vivo da rebelião.', effects: { run: (g) => { queueDeath(g, 'motim'); } } },
          { chance: 1, text: 'A polícia retomou o controle. Você levou punição e mais seis meses.', effects: { stats: { saude: -10, estresse: 10 }, karma: -3, run: (g) => { if (g.life.crime.prison) { g.life.crime.prison.monthsLeft += 6; g.life.crime.prison.total += 6; } conduct(g, -20); } } },
        ],
      },
      { label: 'Ficar quieto na cela', text: 'Você passou a noite no chão, ouvindo tudo. No dia seguinte, estava ileso.', effects: { stats: { estresse: 6 }, run: (g) => { conduct(g, 4); } } },
    ],
    en: { title: 'Riot', text: 'Screams in the corridors: a riot has started. The wing gates are open.', choices: [{ label: 'Join in', hint: 'Dangerous', outcomes: ['Things got out of hand. You did not leave the riot alive.', 'Police regained control. You got punished and six more months.'] }, { label: 'Stay quiet in the cell', text: 'You spent the night on the floor, hearing everything. The next day you were unharmed.' }] },
  },
  {
    id: 'prisao_estudo', title: 'Supletivo na cadeia', icon: '🎓', scene: 'escola', prison: true, cooldown: 12,
    text: 'A direção oferece aulas de supletivo para quem quiser estudar. Cada hora vale pontos de conduta.',
    choices: [
      { label: 'Estudar', text: 'Foram meses de caderno e giz. Você aprendeu mais do que esperava.', effects: { stats: { inteligencia: 1.5, felicidade: 3 }, run: (g) => { conduct(g, 8); } } },
      { label: 'Ignorar', text: 'O tempo na cela custou a passar.', effects: { stats: { estresse: 3 } } },
    ],
    en: { title: 'High school in prison', text: 'The administration offers equivalency classes for anyone who wants to study. Every hour earns conduct points.', choices: [{ label: 'Study', text: 'Months of notebooks and chalk. You learned more than expected.' }, { label: 'Ignore it', text: 'Time in the cell dragged on.' }] },
  },
  {
    id: 'prisao_doente', title: 'Enfermaria lotada', icon: '🤒', scene: 'saude', prison: true, cooldown: 24,
    text: 'Uma gripe se espalhou pela ala. Você acordou com febre e a enfermaria está lotada.',
    effects: { stats: { saude: -5, estresse: 5 }, run: (g) => { addCondition(g, 'gripe'); } },
    en: { title: 'Packed infirmary', text: 'A flu spread through the wing. You woke up with a fever and the infirmary is packed.' },
  },
  {
    id: 'prisao_carta', title: 'Carta de casa', icon: '✉️', scene: 'casa', prison: true, cooldown: 12,
    text: 'Entregaram uma carta dobrada em quatro. A letra era conhecida.',
    effects: { stats: { felicidade: 5, estresse: -4 } },
    en: { title: 'Letter from home', text: 'They handed over a letter folded in four. The handwriting was familiar.' },
  },
  // ---------- Mundo do crime: novos eventos ----------
  {
    id: 'crime_convite_online', title: 'Convite no fórum', icon: '📱', scene: 'perigo', minAge: 14, maxAge: 25, cooldown: 48, weight: 0.7,
    text: 'Num grupo da internet, um desconhecido jura que ensina um jeito de "multiplicar" dinheiro de gente distraída. Parece fácil demais.',
    choices: [
      { label: 'Entrar na brincadeira', hint: 'Estelionato', effects: { run: (g) => attemptCrime(g, 'golpe_online', true) } },
      { label: 'Denunciar o grupo', text: 'Você mandou os prints para a plataforma. Dormiu com a consciência leve.', effects: { karma: 3 } },
      { label: 'Ignorar', text: 'Você fechou a aba e foi fazer outra coisa.' },
    ],
    en: { title: 'Forum invitation', text: 'In an online group, a stranger swears he can teach a way to “multiply” money from distracted people. It looks too easy.', choices: [{ label: 'Play along', hint: 'Fraud' }, { label: 'Report the group', text: 'You sent the screenshots to the platform. You slept with a light conscience.' }, { label: 'Ignore it', text: 'You closed the tab and did something else.' }] },
  },
  {
    id: 'crime_convite_receptador', title: 'Preço bom demais', icon: '📦', scene: 'dinheiro', minAge: 16, cooldown: 36, weight: 0.6,
    when: (g) => g.money < 5000 || (g.life.counters.crimes ?? 0) > 1,
    text: 'Um conhecido oferece uma caixa de eletrônicos por um terço do preço, "sem perguntas". Você pode revender com lucro.',
    choices: [
      { label: 'Comprar e revender', hint: 'Receptação', effects: { run: (g) => attemptCrime(g, 'receptacao', true) } },
      { label: 'Recusar', text: 'Se é barato demais, alguém já pagou caro por isso. Você recusou.', effects: { karma: 1 } },
    ],
    en: { title: 'Price too good', text: 'An acquaintance offers a box of electronics for a third of the price, “no questions asked”. You could resell it at a profit.', choices: [{ label: 'Buy and resell', hint: 'Receiving stolen goods' }, { label: 'Decline', text: 'If it is too cheap, someone already paid dearly for it. You declined.' }] },
  },
  {
    id: 'crime_policial_propina', title: 'Policial corrupto', icon: '🚔', scene: 'perigo', minAge: 16, cooldown: 24, weight: 0.8,
    when: (g) => !g.life.crime.prison && g.life.crime.heat >= 20,
    bind: { valor: (g) => String(Math.round(1500 + g.life.crime.heat * 40)) },
    text: 'Um policial o aborda na saída de casa: "Seu nome anda circulando na delegacia. Posso fazer o papel sumir, mas isso tem preço: {$valor}."',
    choices: [
      {
        label: 'Pagar ({$valor})', hint: 'Baixa o calor', when: (g, ctx) => g.money >= Number(ctx.valor),
        text: 'O envelope trocou de mãos. A pasta sumiu da gaveta, mas agora ele sabe onde você mora.',
        effects: { karma: -2, run: (g, ctx) => { changeMoney(g, -Number(ctx.valor)); g.life.crime.heat = clamp(g.life.crime.heat - 25); g.life.crime.ext.cop = Math.max(g.life.crime.ext.cop, 3); g.life.crime.ext.bribes += 1; } },
      },
      {
        label: 'Recusar',
        outcomes: [
          { chance: (g) => 0.15 + g.life.crime.heat / 400, text: 'O policial não gostou da recusa e abriu um inquérito contra você.', effects: { run: (g) => { arrest(g, g.life.crime.last ?? 'golpe_online', 'investigacao'); } } },
          { chance: 1, text: 'Ele bufou e foi embora. Por enquanto, nada aconteceu.', effects: { stats: { estresse: 4 } } },
        ],
      },
    ],
    en: { title: 'Corrupt cop', text: 'A police officer approaches you outside your home: “Your name has been going around the station. I can make the file disappear, but it has a price: {$valor}.”', choices: [{ label: 'Pay ({$valor})', hint: 'Lowers heat', text: 'The envelope changed hands. The folder vanished from the drawer, but now he knows where you live.' }, { label: 'Refuse', outcomes: ['The officer did not like the refusal and opened an inquiry against you.', 'He huffed and left. For now, nothing happened.'] }] },
  },
  {
    id: 'crime_rival_tregua', title: 'Rival na porta', icon: '🥷', scene: 'perigo', minAge: 16, cooldown: 18, weight: 0.9,
    when: (g) => g.life.crime.ext.ops.length > 0 && !g.life.crime.prison,
    bind: { valor: (g) => String(Math.round(3000 + g.life.crime.ext.ops.length * 2500 + g.life.crime.ext.turf * 1500)) },
    text: 'Um chefe rival marca uma conversa. Ele quer uma fatia dos seus negócios, ou um acordo de paz em troca de {$valor}.',
    choices: [
      {
        label: 'Pagar a trégua ({$valor})', when: (g, ctx) => g.money >= Number(ctx.valor),
        text: 'Os dois lados apertaram as mãos. A paz custa caro, mas dura alguns meses.',
        effects: { run: (g, ctx) => { changeMoney(g, -Number(ctx.valor)); g.life.crime.ext.rep = clamp(g.life.crime.ext.rep + 2); } },
      },
      {
        label: 'Mostrar força', hint: 'Equipe e saúde ajudam',
        outcomes: [
          { chance: (g) => 0.35 + g.life.crime.ext.crew * 0.05 + g.player.stats.saude / 500, text: 'O rival percebeu que você não é fácil. Ele recuou, e seu nome ganhou peso na rua.', effects: { karma: -3, stats: { estresse: 6 }, run: (g) => { g.life.crime.ext.rep = clamp(g.life.crime.ext.rep + 6); g.life.crime.heat = clamp(g.life.crime.heat + 8); } } },
          { chance: 1, text: 'A conversa virou briga. Você saiu machucado e com o território abalado.', effects: { karma: -3, stats: { saude: -15, estresse: 10 }, run: (g) => { if (g.life.crime.ext.crew > 0) g.life.crime.ext.crew -= 1; } } },
        ],
      },
      { label: 'Fechar um negócio e sair do bairro', text: 'Você abriu mão de um negócio para evitar guerra.', when: (g) => g.life.crime.ext.ops.length > 1, effects: { run: (g) => { g.life.crime.ext.ops.pop(); } } },
    ],
    en: { title: 'Rival at the door', text: 'A rival boss sets up a talk. He wants a cut of your businesses, or a peace deal in exchange for {$valor}.', choices: [{ label: 'Pay for a truce ({$valor})', text: 'Both sides shook hands. Peace is expensive, but it lasts a few months.' }, { label: 'Show strength', hint: 'Crew and health help', outcomes: ['The rival realized you are no pushover. He backed off, and your name gained weight on the street.', 'The talk turned into a fight. You left hurt and with your turf shaken.'] }, { label: 'Close a business and leave the neighborhood', text: 'You gave up a business to avoid war.' }] },
  },
  {
    id: 'crime_membro_delata', title: 'Alguém falou demais', icon: '🐀', scene: 'perigo', minAge: 16, cooldown: 24, weight: 0.7,
    when: (g) => g.life.crime.ext.crew >= 3 && !g.life.crime.prison,
    text: 'Um dos seus subordinados foi visto saindo da delegacia. Pode ter falado demais.',
    choices: [
      {
        label: 'Afastá-lo da equipe', text: 'Você cortou o contato e mudou os pontos de encontro. A atenção ainda subiu um pouco.',
        effects: { karma: -1, run: (g) => { g.life.crime.ext.crew = Math.max(0, g.life.crime.ext.crew - 1); g.life.crime.heat = clamp(g.life.crime.heat + 10); } },
      },
      { label: 'Fingir que não viu', text: 'Você preferiu não mexer. A polícia anda mais perto do que antes.', effects: { run: (g) => { g.life.crime.heat = clamp(g.life.crime.heat + 22); } } },
    ],
    en: { title: 'Someone talked too much', text: 'One of your subordinates was seen leaving the police station. He may have talked too much.', choices: [{ label: 'Cut him from the crew', text: 'You cut contact and changed meeting points. Attention still rose a little.' }, { label: 'Pretend not to see it', text: 'You preferred not to act. The police are closer than before.' }] },
  },
  {
    id: 'crime_familia_descobre', title: 'A família descobre', icon: '😔', scene: 'casa', minAge: 14, cooldown: 36, weight: 0.8,
    when: (g) => g.life.crime.record > 0 || g.life.crime.ext.juvRecord > 0 || g.life.crime.ext.ops.length > 0 || (g.life.counters.crimes ?? 0) >= 3,
    bind: { p: role('mae', 'pai') },
    text: '{p.nome} encontrou sinais de que você anda metido em coisa errada: dinheiro de origem estranha, mensagens, gente nova por perto.',
    choices: [
      { label: 'Contar a verdade', text: '{p.nome} chorou, mas ficou ao seu lado. Pediu que você largasse tudo isso.', effects: { rel: { p: -4 }, karma: 2, stats: { estresse: 5 } } },
      {
        label: 'Mentir',
        outcomes: [
          { chance: 0.5, text: '{p.nome} quis acreditar em você. Por enquanto, a mentira colou.', effects: { rel: { p: -2 } } },
          { chance: 1, text: '{p.nome} descobriu a mentira e se sentiu traído.', effects: { rel: { p: -15 }, stats: { felicidade: -6 } } },
        ],
      },
      { label: 'Dar dinheiro para a família', hint: 'Compra o silêncio', when: (g) => g.money >= 3000, text: '{p.nome} aceitou sem perguntar, mas o olhar disse tudo.', effects: { money: -3000, rel: { p: -6 } } },
    ],
    en: { title: 'The family finds out', text: '{p.nome} found signs you are mixed up in something wrong: money of strange origin, messages, new people around.', choices: [{ label: 'Tell the truth', text: '{p.nome} cried, but stayed by your side. Asked you to drop all of this.' }, { label: 'Lie', outcomes: ['{p.nome} wanted to believe you. For now, the lie stuck.', '{p.nome} found out about the lie and felt betrayed.'] }, { label: 'Give money to the family', hint: 'Buys silence', text: '{p.nome} accepted without asking, but the look said it all.' }] },
  },
  {
    id: 'crime_escandalo_politico', title: 'Escândalo de corrupção', icon: '📰', scene: 'perigo', minAge: 18, cooldown: 36, weight: 0.8,
    when: (g) => !!g.life.special.politics && g.life.special.politics.office >= 0 && (g.life.crime.ext.bribes > 0 || g.life.crime.ext.dirty > 20000),
    text: 'Uma reportagem liga seu nome a propinas e dinheiro sem origem. A oposição pede explicações.',
    choices: [
      { label: 'Negar tudo', text: 'Você negou em rede nacional. A aprovação despencou, mas o cargo se manteve.', effects: { karma: -2, run: (g) => { const p = g.life.special.politics; if (p) { p.approval = clamp(p.approval - 15); p.scandals += 1; } } } },
      { label: 'Pedir desculpas publicamente', text: 'O pedido de desculpas foi visto como sincero, e o estrago ficou menor.', effects: { stats: { estresse: 8 }, run: (g) => { const p = g.life.special.politics; if (p) { p.approval = clamp(p.approval - 6); p.scandals += 1; } g.life.crime.ext.bribes = 0; } } },
    ],
    en: { title: 'Corruption scandal', text: 'A news story links your name to bribes and money of unknown origin. The opposition demands answers.', choices: [{ label: 'Deny everything', text: 'You denied it on national TV. Approval plunged, but you kept the office.' }, { label: 'Apologize publicly', text: 'The apology was seen as sincere, and the damage was smaller.' }] },
  },
  {
    id: 'prisao_reformatorio', title: 'Aula no reformatório', icon: '🏫', scene: 'escola', prison: true, cooldown: 6, weight: 1.5,
    when: (g) => g.life.crime.ext.reform,
    text: 'Os educadores do reformatório oferecem oficina e reforço escolar. Quem participa ganha pontos de conduta.',
    choices: [
      { label: 'Participar', text: 'Você descobriu que levava jeito para aquilo. A conduta melhorou.', effects: { stats: { inteligencia: 1.2, felicidade: 3 }, run: (g) => { conduct(g, 8); } } },
      { label: 'Ficar de braços cruzados', text: 'Os meses se arrastaram. A conduta ficou onde estava.', effects: { stats: { estresse: 3 } } },
    ],
    en: { title: 'Class at the juvenile center', text: 'The juvenile center educators offer workshops and tutoring. Those who join earn conduct points.', choices: [{ label: 'Join in', text: 'You found out you had a knack for it. Conduct improved.' }, { label: 'Stay idle', text: 'The months dragged on. Conduct stayed where it was.' }] },
  },
  {
    id: 'crime_fiscal_empresa', title: 'Fiscal na empresa', icon: '🧾', scene: 'negocio', minAge: 18, cooldown: 36, weight: 0.8,
    when: (g) => !!g.company && g.life.crime.ext.laundered > 0,
    text: 'Um auditor aparece na sua empresa para "checar umas notas". Ele olha demais para certos números.',
    choices: [
      { label: 'Colaborar com tudo', hint: 'Honestidade custa', text: 'Você abriu os livros. O auditor ficou com a pulga atrás da orelha, mas nada se provou.', effects: { stats: { estresse: 8 }, run: (g) => { g.life.crime.heat = clamp(g.life.crime.heat + 8); } } },
      {
        label: 'Oferecer um "agrado"', hint: 'Arriscado', when: (g) => g.money >= 5000,
        outcomes: [
          { chance: 0.5, text: 'O auditor guardou o envelope e a pasta. Nada mais foi perguntado.', effects: { money: -5000, karma: -3, run: (g) => { g.life.crime.ext.bribes += 1; } } },
          { chance: 1, text: 'O auditor registrou a tentativa de suborno. Agora a polícia está interessada.', effects: { karma: -3, run: (g) => { arrest(g, 'falsificar', 'investigacao'); } } },
        ],
      },
    ],
    en: { title: 'Auditor at the company', text: 'An auditor shows up at your company to “check a few invoices”. He looks too long at certain numbers.', choices: [{ label: 'Cooperate fully', hint: 'Honesty has a price', text: 'You opened the books. The auditor stayed suspicious, but nothing was proven.' }, { label: 'Offer a “gift”', hint: 'Risky', outcomes: ['The auditor pocketed the envelope and the folder. Nothing else was asked.', 'The auditor recorded the bribe attempt. Now the police are interested.'] }] },
  },
];
