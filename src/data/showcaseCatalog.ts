import { Chapter, ChapterPage, Series, SeriesFormat } from '../types';
import { buildShowcasePageDataUrl, ShowcasePageSpec } from '../utils/showcasePageArt';

import coverCinzaTinta from '../assets/images/cover_cinza_tinta_1797843465229.jpg';
import coverVentoKagera from '../assets/images/cover_vento_kagera_1797843467302.jpg';
import coverBecoEclipse from '../assets/images/cover_beco_eclipse_1797843466222.jpg';
import coverOrbitaVermelha from '../assets/images/cover_orbita_vermelha_1797843467257.jpg';
import coverCoroaEstilhacos from '../assets/images/cover_coroa_estilhacos_1797843469101.jpg';
import coverSinalZero from '../assets/images/cover_sinal_zero_1797843467879.jpg';

import pageCinzaTinta from '../assets/images/page_cinza_tinta_1797843484580.jpg';
import pageVentoKagera from '../assets/images/page_vento_kagera_1797843483417.jpg';
import pageBecoEclipse from '../assets/images/page_beco_eclipse_v2_1797843506192.jpg';
import pageOrbitaVermelha from '../assets/images/page_orbita_vermelha_1797843483895.jpg';
import pageCoroaEstilhacos from '../assets/images/page_coroa_estilhacos_1797843484242.jpg';
import pageSinalZero from '../assets/images/page_sinal_zero_1797843484815.jpg';

const SHOWCASE_HIDDEN_KEY = 'nanquim_showcase_hidden';

export interface ShowcaseMeta {
  coverUrl: string;
  interiorArtUrl: string;
  format: SeriesFormat;
  seriesIndex: number;
  sceneMotif: ShowcasePageSpec['sceneMotif'];
  accentColor: string;
  secondaryColor: string;
  chapterMoods: Array<{ accent: string; secondary: string; bgTone: string; panelTone: string }>;
  bgTone: string;
  inkTone: string;
  panelTone: string;
  width: number;
  height: number;
  storyBeats: string[];
  dialogues: Array<[string, string]>;
  sfxPool: string[];
}

const SHOWCASE_META: Record<string, ShowcaseMeta> = {
  demo_cinza_tinta: {
    coverUrl: coverCinzaTinta,
    interiorArtUrl: pageCinzaTinta,
    format: 'MANGA',
    seriesIndex: 1,
    sceneMotif: 'RAIN_CITY',
    accentColor: '#E53935',
    secondaryColor: '#D9A441',
    chapterMoods: [
      { accent: '#E53935', secondary: '#D9A441', bgTone: '#F6F3EC', panelTone: '#1A1A1D' },
      { accent: '#B83227', secondary: '#8E6D3F', bgTone: '#F1ECE1', panelTone: '#231C1B' },
      { accent: '#4C6478', secondary: '#E53935', bgTone: '#EDF0F2', panelTone: '#192128' },
      { accent: '#D9A441', secondary: '#E53935', bgTone: '#F5EFE2', panelTone: '#1C1814' },
    ],
    bgTone: '#F6F3EC',
    inkTone: '#151517',
    panelTone: '#1A1A1D',
    width: 900,
    height: 1200,
    storyBeats: [
      'A chuva sobre Quioto apaga o cheiro da fuligem, mas a tinta vermelha ainda pulsa no papel queimado.',
      'Entre os tipos móveis da velha gráfica, Kenji encontra a prova tipográfica que nunca deveria ter sido impressa.',
      'Cada linha manuscrita desenha a rua exatamente como ela vai ruir antes do amanhecer.',
      'O mestre impressor dizia que existem três tipos de nanquim: o que conta, o que esconde e o que cobra.',
      'No beco das lanternas apagadas, os passos do cobrador ressoam mais alto que o sino do templo.',
      'Se a próxima prancha secar antes da meia-noite, o nome riscado na margem deixará de existir.',
      'Kenji fecha a matriz de madeira com as mãos manchadas. Não há mais tempo para rascunhos.',
    ],
    dialogues: [
      ['Você reconhece essa caligrafia?', 'Não pode ser. Esse mestre sumiu há dez anos.'],
      ['A gráfica ardeu inteira ontem.', 'E mesmo assim esta folha está úmida.'],
      ['Não vire a última página!', 'Tarde demais. Eu já li o meu nome.'],
      ['Eles levaram as placas de cobre.', 'Mas esqueceram o carimbo vermelho no altar.'],
    ],
    sfxPool: ['ゴゴゴ', 'ドン', 'ザッ', 'カチッ', 'シーン'],
  },
  demo_vento_kagera: {
    coverUrl: coverVentoKagera,
    interiorArtUrl: pageVentoKagera,
    format: 'MANGA',
    seriesIndex: 2,
    sceneMotif: 'MOUNTAIN_BRIDGE',
    accentColor: '#C57B2C',
    secondaryColor: '#6E5A3E',
    chapterMoods: [
      { accent: '#C57B2C', secondary: '#6E5A3E', bgTone: '#F5EFE2', panelTone: '#2C241C' },
      { accent: '#4C7A68', secondary: '#C57B2C', bgTone: '#EDF3EF', panelTone: '#1B2823' },
      { accent: '#8E5A3B', secondary: '#D9A441', bgTone: '#F4ECE2', panelTone: '#2A1D16' },
    ],
    bgTone: '#F5EFE2',
    inkTone: '#211B14',
    panelTone: '#2C241C',
    width: 900,
    height: 1200,
    storyBeats: [
      'As pontes suspensas de Kagera rangem quando o vento do sul traz folhas de papel dobrado do vale alto.',
      'A cartógrafa Sora desenha cada corrente de ar como se fosse um rio invisível acima das nuvens.',
      'O falcão de origami pousa no parapeito com uma coordenada traçada a grafite no interior da asa.',
      'Nenhum mapa oficial registra a ilha do relógio parado, mas a bússola insiste em girar para o leste.',
      'Entre os arcos de cedro, o velho mensageiro espera com uma xícara fria e um pacto inacabado.',
      'Quando a neblina baixa, o horizonte se abre e revela torres ligadas por fios de seda.',
      'Sora fecha o caderno de couro. A expedição começa antes que a próxima monção apague a trilha.',
    ],
    dialogues: [
      ['A bússola quebrou de novo?', 'Não. Ela só aponta para o que está em movimento.'],
      ['Você realmente vai atravessar a ponte velha?', 'O falcão já escolheu o caminho.'],
      ['O mapa da capital não mostra esse vale.', 'Alguns lugares sobrevivem porque ninguém os desenha.'],
      ['Guarde este selo de cera.', 'Se o vento virar, siga o sino de bronze.'],
    ],
    sfxPool: ['サァァ', 'パサッ', 'コン', 'ゴオッ', 'ヒュウ'],
  },
  demo_beco_eclipse: {
    coverUrl: coverBecoEclipse,
    interiorArtUrl: pageBecoEclipse,
    format: 'HQ',
    seriesIndex: 3,
    sceneMotif: 'NOIR_ALLEY',
    accentColor: '#E8A53A',
    secondaryColor: '#E53935',
    chapterMoods: [
      { accent: '#E8A53A', secondary: '#E53935', bgTone: '#111216', panelTone: '#1C1D24' },
      { accent: '#E55A4F', secondary: '#E8A53A', bgTone: '#151013', panelTone: '#25181D' },
      { accent: '#5A9BD4', secondary: '#E8A53A', bgTone: '#0E131B', panelTone: '#182230' },
      { accent: '#F0C75E', secondary: '#9B4DCA', bgTone: '#131018', panelTone: '#231C2B' },
    ],
    bgTone: '#111216',
    inkTone: '#F2EFE9',
    panelTone: '#1C1D24',
    width: 900,
    height: 1200,
    storyBeats: [
      'São Paulo, novembro de 1994. A garoa transforma o asfalto da Consolação em um espelho partido.',
      'O detetive Túlio acende o fósforo na entrada da galeria. O último rolo de filme ainda estava no envelope.',
      'Clara conhecia cada sombra do Beco do Eclipse, mas ninguém na redação sabia quem pagava o aluguel da sala 402.',
      'A fita cassete gira devagar: trinta segundos de chuva, um telefone fora do gancho e duas vozes conhecidas.',
      'Os arquivos da delegacia desapareceram na mesma noite em que o relógio da estação parou às 23h14.',
      'No fundo do bar sem letreiro, alguém deixou um jornal dobrado com o endereço do galpão na Lapa.',
      'Quando o eclipse começa a fechar a rua, a verdade finalmente perde o medo de aparecer.',
    ],
    dialogues: [
      ['Esse endereço não existe mais.', 'Existe se você procurar no mapa de 1988.'],
      ['Por que me ligou só agora?', 'Porque agora eles também sabem da fotografia.'],
      ['Solta a pasta, Túlio.', 'Só depois que você disser quem estava no carro.'],
      ['A chuva não vai apagar o que foi visto.', 'Mas ajuda muita gente a fingir que dormiu.'],
    ],
    sfxPool: ['CRACK', 'CLICK', 'BZZZ', 'PLOC', 'BAM'],
  },
  demo_orbita_vermelha: {
    coverUrl: coverOrbitaVermelha,
    interiorArtUrl: pageOrbitaVermelha,
    format: 'HQ',
    seriesIndex: 4,
    sceneMotif: 'MARS_HORIZON',
    accentColor: '#D9643A',
    secondaryColor: '#5CC2D4',
    chapterMoods: [
      { accent: '#D9643A', secondary: '#5CC2D4', bgTone: '#141214', panelTone: '#2A1D1B' },
      { accent: '#E09F3E', secondary: '#64B5F6', bgTone: '#171310', panelTone: '#2C2118' },
      { accent: '#5CC2D4', secondary: '#D9643A', bgTone: '#0E1418', panelTone: '#16242B' },
    ],
    bgTone: '#141214',
    inkTone: '#F5EDE4',
    panelTone: '#2A1D1B',
    width: 900,
    height: 1200,
    storyBeats: [
      'Sol 418. A estação avançada Ares-IV recebe o mesmo eco de rádio a cada dezessete minutos exatos.',
      'A engenheira Lúcia recalibra a antena principal enquanto a poeira vermelha arranha o domo de observação.',
      'Nos registros de telemetria, a assinatura do sinal bate com um módulo que deixou a órbita seis anos antes.',
      'O comandante prefere classificar a anomalia como interferência solar e encerrar a janela de escuta.',
      'Do lado de fora da eclusa, o horizonte marciano fica silencioso antes da tempestade elétrica cruzar o cânion.',
      'No terminal de emergência, três palavras chegam limpas em meio à estática: "ESTAMOS NO SUBSOLO."',
      'Lúcia destrava o traje de superfície. O protocolo de silêncio acabou de virar passado.',
    ],
    dialogues: [
      ['É ruído do cinturão magnético?', 'Ruído não repete em código hexadecimal.'],
      ['A autonomia do rover mal cobre ida e volta.', 'Então não podemos errar a primeira curva.'],
      ['Você está escutando o radar?', 'Tem uma comporta abrindo abaixo da cratera.'],
      ['Avisa a Terra agora.', 'A janela fechou. Decidimos sozinhos.'],
    ],
    sfxPool: ['BEEP', 'VOOOSH', 'CLANK', 'ZZZT', 'ECHO'],
  },
  demo_coroa_estilhacos: {
    coverUrl: coverCoroaEstilhacos,
    interiorArtUrl: pageCoroaEstilhacos,
    format: 'MANHWA',
    seriesIndex: 5,
    sceneMotif: 'JADE_MIRROR',
    accentColor: '#D9A441',
    secondaryColor: '#48A999',
    chapterMoods: [
      { accent: '#D9A441', secondary: '#48A999', bgTone: '#101619', panelTone: '#1B282B' },
      { accent: '#48A999', secondary: '#D9A441', bgTone: '#0D1715', panelTone: '#172C27' },
      { accent: '#C87D87', secondary: '#D9A441', bgTone: '#171115', panelTone: '#2B1D23' },
      { accent: '#7FA9D6', secondary: '#E0C070', bgTone: '#0E141C', panelTone: '#1A2535' },
    ],
    bgTone: '#101619',
    inkTone: '#F5F1E8',
    panelTone: '#1B282B',
    width: 860,
    height: 1480,
    storyBeats: [
      'No Salão dos Espelhos de Jade, cada herdeiro carrega um fragmento da coroa partida há três gerações.',
      'Seohyun aprende desde cedo que um sorriso gentil corta mais fundo que qualquer lâmina de cerimônia.',
      'Quando o selo imperial racha sob a luz da lua cheia, os retratos da galeria voltam a murmurar.',
      'O duque do norte oferece uma aliança silenciosa: metade do conselho em troca de uma única verdade.',
      'Entre pétalas secas e seda esmeralda, o juramento de infância ganha o peso de uma coroa real.',
      'Nenhum cortesão ousa levantar os olhos quando os sinos de jade anunciam o início do julgamento.',
      'Se o trono só pode ser inteiro após a queda, Seohyun está pronta para partir o último espelho.',
    ],
    dialogues: [
      ['Você realmente vai entrar no salão hoje?', 'Alguém precisa quebrar o silêncio da corte.'],
      ['Este selo não deveria responder a você.', 'Talvez a coroa tenha cansado dos mesmos donos.'],
      ['Confia em mim só até o amanhecer.', 'Na corte, até o amanhecer é tempo demais.'],
      ['Seu reflexo está diferente.', 'Porque parei de usar a máscara deles.'],
    ],
    sfxPool: ['CRAC', 'TIN', 'SWOOSH', 'BRILHO', 'CLASH'],
  },
  demo_sinal_zero: {
    coverUrl: coverSinalZero,
    interiorArtUrl: pageSinalZero,
    format: 'MANHWA',
    seriesIndex: 6,
    sceneMotif: 'CYBER_GRID',
    accentColor: '#7C5CFF',
    secondaryColor: '#29D4E6',
    chapterMoods: [
      { accent: '#7C5CFF', secondary: '#29D4E6', bgTone: '#0D0E16', panelTone: '#181A2E' },
      { accent: '#29D4E6', secondary: '#FF5D8F', bgTone: '#0A1318', panelTone: '#132530' },
      { accent: '#6EE7B7', secondary: '#7C5CFF', bgTone: '#0B1412', panelTone: '#162925' },
    ],
    bgTone: '#0D0E16',
    inkTone: '#F2F0FA',
    panelTone: '#181A2E',
    width: 860,
    height: 1480,
    storyBeats: [
      'Setor 9, Seul, 2079. A fita magnética azul é a única mídia imune à varredura de rede da cidade.',
      'Jae insere o adaptador pirata no trem noturno e escuta uma frequência apagada há cinco anos.',
      'A cada parada subterrânea, os outdoors holográficos piscam a mesma sequência binária em verde ácido.',
      'O cartão de acesso roubado abre um andar que não aparece nos elevadores oficiais da torre central.',
      'Por trás do vidro blindado, centenas de vozes antigas continuam rodando em loop como fantasmas digitais.',
      'Se a transmissão chegar ao topo antes das quatro da manhã, todas as travas da cidade vão cair juntas.',
      'Jae ajusta o fone e pressiona REC. O Sinal Zero voltou ao ar.',
    ],
    dialogues: [
      ['Você tem certeza que essa fita funciona?', 'Analógico não precisa de permissão do servidor.'],
      ['A segurança subiu para o nível 12.', 'Ótimo. Então temos três minutos de vantagem.'],
      ['Quem gravou essa mensagem?', 'Alguém que já sabia o final antes da gente entrar.'],
      ['Aperta o play logo!', 'Se eu apertar, não tem como voltar a dormir.'],
    ],
    sfxPool: ['GLITCH', 'BZZT', 'PLAY', 'CLICK', 'PULSE'],
  },
};

export const SHOWCASE_SERIES: Series[] = [
  {
    id: 'demo_cinza_tinta',
    title: 'Cinza de Tinta',
    format: 'MANGA',
    author: 'Haruto Sato',
    synopsis:
      'Em uma Quioto chuvosa e silenciosa, o jovem restaurador Kenji descobre uma matriz tipográfica sobrevivente a um incêndio que imprime páginas capazes de prever o desfecho de crimes ainda não cometidos.',
    genres: ['Seinen', 'Mistério', 'Ação'],
    status: 'EM_LANCAMENTO',
    language: 'pt-BR',
    cover_url: coverCinzaTinta,
    published: true,
    rating_avg: 4.9,
    rating_count: 184,
    views_count: 4280,
    chapters_count: 4,
    created_at: '2026-10-12T10:00:00.000Z',
    updated_at: '2026-12-20T18:30:00.000Z',
  },
  {
    id: 'demo_vento_kagera',
    title: 'Vento sobre Kagera',
    format: 'MANGA',
    author: 'Yuki Takahashi',
    synopsis:
      'Entre pontes suspensas e vales de cedro, a cartógrafa Sora segue um falcão de origami capaz de revelar rotas aéreas escondidas por trás das nuvens e desvendar o destino da ilha sem tempo.',
    genres: ['Aventura', 'Fantasia', 'Drama'],
    status: 'FINALIZADO',
    language: 'pt-BR',
    cover_url: coverVentoKagera,
    published: true,
    rating_avg: 4.7,
    rating_count: 142,
    views_count: 3120,
    chapters_count: 3,
    created_at: '2026-09-04T12:00:00.000Z',
    updated_at: '2026-12-18T14:20:00.000Z',
  },
  {
    id: 'demo_beco_eclipse',
    title: 'Beco do Eclipse',
    format: 'HQ',
    author: 'Rafael Mendes & Clara Duarte',
    synopsis:
      'São Paulo, 1994. Um detetive em fim de carreira e uma fotojornalista seguem a pista de um rolo de filme extraviado que liga o submundo das galerias noturnas a um apagão inexplicado.',
    genres: ['Noir', 'Policial', 'Mistério'],
    status: 'EM_LANCAMENTO',
    language: 'pt-BR',
    cover_url: coverBecoEclipse,
    published: true,
    rating_avg: 4.8,
    rating_count: 211,
    views_count: 5190,
    chapters_count: 4,
    created_at: '2026-10-01T09:00:00.000Z',
    updated_at: '2026-12-21T00:10:00.000Z',
  },
  {
    id: 'demo_orbita_vermelha',
    title: 'Órbita Vermelha',
    format: 'HQ',
    author: 'Marcos Oliveira',
    synopsis:
      'Na estação avançada Ares-IV, uma engenheira capta um eco de rádio vindo do subsolo marciano com a assinatura de uma tripulação desaparecida seis anos antes.',
    genres: ['Ficção Científica', 'Suspense', 'Aventura'],
    status: 'FINALIZADO',
    language: 'pt-BR',
    cover_url: coverOrbitaVermelha,
    published: true,
    rating_avg: 4.6,
    rating_count: 98,
    views_count: 2640,
    chapters_count: 3,
    created_at: '2026-08-22T15:00:00.000Z',
    updated_at: '2026-12-15T11:45:00.000Z',
  },
  {
    id: 'demo_coroa_estilhacos',
    title: 'Coroa de Estilhaços',
    format: 'MANHWA',
    author: 'Jiwon Park',
    synopsis:
      'Em uma corte imperial governada por promessas e reflexos partidos, Seohyun precisa reunir os fragmentos do selo de jade antes que o conselho reescreva o passado da própria dinastia.',
    genres: ['Fantasia', 'Drama', 'Romance'],
    status: 'EM_LANCAMENTO',
    language: 'pt-BR',
    cover_url: coverCoroaEstilhacos,
    published: true,
    rating_avg: 4.9,
    rating_count: 276,
    views_count: 6840,
    chapters_count: 4,
    created_at: '2026-10-19T08:00:00.000Z',
    updated_at: '2026-12-20T22:00:00.000Z',
  },
  {
    id: 'demo_sinal_zero',
    title: 'SinalZero',
    format: 'MANHWA',
    author: 'Min-Seo Kang',
    synopsis:
      'Numa metrópole futurista totalmente monitorada, uma única fita cassete azul guarda uma frequência pirata capaz de derrubar as travas de memória de toda a cidade.',
    genres: ['Ficção Científica', 'Ação', 'Cyberpunk'],
    status: 'HIATO',
    language: 'pt-BR',
    cover_url: coverSinalZero,
    published: true,
    rating_avg: 4.5,
    rating_count: 119,
    views_count: 3490,
    chapters_count: 3,
    created_at: '2026-09-28T17:00:00.000Z',
    updated_at: '2026-12-11T19:15:00.000Z',
  },
];

function makeChapter(
  seriesId: string,
  number: number,
  title: string,
  pagesCount: number,
  publishedAt: string,
): Chapter {
  return {
    id: `${seriesId}_c${String(number).padStart(2, '0')}`,
    series_id: seriesId,
    number,
    title,
    pages_count: pagesCount,
    published: true,
    access_tier: 'FREE',
    created_at: publishedAt,
  };
}

export const SHOWCASE_CHAPTERS: Chapter[] = [
  // Cinza de Tinta (Mangá · 4 caps × 10 págs = 40)
  makeChapter('demo_cinza_tinta', 1, 'Prova Tipográfica', 10, '2026-10-12T10:30:00.000Z'),
  makeChapter('demo_cinza_tinta', 2, 'O Carimbo Vermelho', 10, '2026-11-01T10:30:00.000Z'),
  makeChapter('demo_cinza_tinta', 3, 'Chuva sobre Quioto', 10, '2026-11-24T10:30:00.000Z'),
  makeChapter('demo_cinza_tinta', 4, 'A Última Matriz', 10, '2026-12-20T18:30:00.000Z'),

  // Vento sobre Kagera (Mangá · 3 caps × 9 págs = 27)
  makeChapter('demo_vento_kagera', 1, 'A Asa de Papel', 9, '2026-09-04T12:30:00.000Z'),
  makeChapter('demo_vento_kagera', 2, 'Pontes de Cedro', 9, '2026-10-15T12:30:00.000Z'),
  makeChapter('demo_vento_kagera', 3, 'O Sino do Leste', 9, '2026-12-18T14:20:00.000Z'),

  // Beco do Eclipse (HQ · 4 caps × 10 págs = 40)
  makeChapter('demo_beco_eclipse', 1, 'O Rolo de Filme', 10, '2026-10-01T09:30:00.000Z'),
  makeChapter('demo_beco_eclipse', 2, 'Sala 402', 10, '2026-10-28T09:30:00.000Z'),
  makeChapter('demo_beco_eclipse', 3, 'Meia-Noite na Lapa', 10, '2026-11-30T09:30:00.000Z'),
  makeChapter('demo_beco_eclipse', 4, 'Eclipse Total', 10, '2026-12-21T00:10:00.000Z'),

  // Órbita Vermelha (HQ · 3 caps × 8 págs = 24)
  makeChapter('demo_orbita_vermelha', 1, 'O Primeiro Eco', 8, '2026-08-22T15:30:00.000Z'),
  makeChapter('demo_orbita_vermelha', 2, 'Poço de Areia', 8, '2026-10-09T15:30:00.000Z'),
  makeChapter('demo_orbita_vermelha', 3, 'Comporta Aberta', 8, '2026-12-15T11:45:00.000Z'),

  // Coroa de Estilhaços (Manhwa · 4 caps × 10 págs = 40)
  makeChapter('demo_coroa_estilhacos', 1, 'Selo de Jade', 10, '2026-10-19T08:30:00.000Z'),
  makeChapter('demo_coroa_estilhacos', 2, 'Galeria dos Espelhos', 10, '2026-11-08T08:30:00.000Z'),
  makeChapter('demo_coroa_estilhacos', 3, 'Voto de Seda', 10, '2026-12-01T08:30:00.000Z'),
  makeChapter('demo_coroa_estilhacos', 4, 'Julgamento da Lua', 10, '2026-12-20T22:00:00.000Z'),

  // SinalZero (Manhwa · 3 caps × 9 págs = 27)
  makeChapter('demo_sinal_zero', 1, 'Fita Azul', 9, '2026-09-28T17:30:00.000Z'),
  makeChapter('demo_sinal_zero', 2, 'Linha Subterrânea', 9, '2026-11-05T17:30:00.000Z'),
  makeChapter('demo_sinal_zero', 3, 'Frequência Aberta', 9, '2026-12-11T19:15:00.000Z'),
];

export function isShowcaseId(id?: string | null): boolean {
  return Boolean(id && id.startsWith('demo_'));
}

export function isShowcaseHidden(): boolean {
  try {
    return window.localStorage.getItem(SHOWCASE_HIDDEN_KEY) === '1';
  } catch {
    return false;
  }
}

export function setShowcaseHidden(hidden: boolean): void {
  try {
    if (hidden) {
      window.localStorage.setItem(SHOWCASE_HIDDEN_KEY, '1');
    } else {
      window.localStorage.removeItem(SHOWCASE_HIDDEN_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

const INTERIOR_LAYOUTS: ShowcasePageSpec['variant'][] = [
  'WIDE_SPLIT',
  'DIAGONAL_SLASH',
  'THREE_TIER',
  'HERO_BLEED',
  'STAGGERED_GRID',
  'CLOSE_UP_STACK',
];

export function getShowcaseChapterPages(chapterId: string): ChapterPage[] {
  const chapter = SHOWCASE_CHAPTERS.find((c) => c.id === chapterId);
  if (!chapter) return [];
  const series = SHOWCASE_SERIES.find((s) => s.id === chapter.series_id);
  const meta = SHOWCASE_META[chapter.series_id];
  if (!series || !meta) return [];

  const siblings = SHOWCASE_CHAPTERS.filter((c) => c.series_id === series.id).sort(
    (a, b) => a.number - b.number,
  );
  const nextChapter = siblings.find((c) => c.number > chapter.number);
  const mood = meta.chapterMoods[(chapter.number - 1) % meta.chapterMoods.length];
  const pages: ChapterPage[] = [];

  for (let i = 1; i <= chapter.pages_count; i++) {
    let imageUrl: string;

    if (chapter.number === 1 && i === 1) {
      // Series cover artwork appears ONCE (Chapter 1, page 1 only)
      imageUrl = meta.coverUrl;
    } else if (chapter.number === 1 && i === 3) {
      // Bespoke interior sequential artwork appears ONCE (Chapter 1, page 3 only)
      imageUrl = meta.interiorArtUrl;
    } else {
      const isOpeningTitle = i === 1;
      const isEnding = i === chapter.pages_count;
      const beatIdx = (i + chapter.number * 3) % meta.storyBeats.length;
      const dlgIdx = (i * 2 + chapter.number) % meta.dialogues.length;
      const sfxIdx = (i + chapter.number * 2) % meta.sfxPool.length;
      const [dialogueLeft, dialogueRight] = meta.dialogues[dlgIdx];
      const layoutIdx = (i + chapter.number * 2 + meta.seriesIndex) % INTERIOR_LAYOUTS.length;
      const seed = meta.seriesIndex * 10000 + chapter.number * 500 + i * 29;

      imageUrl = buildShowcasePageDataUrl({
        format: meta.format,
        seriesTitle: series.title,
        chapterNumber: chapter.number,
        chapterTitle: chapter.title,
        pageNumber: i,
        totalPages: chapter.pages_count,
        variant: isOpeningTitle ? 'TITLE' : isEnding ? 'ENDING' : INTERIOR_LAYOUTS[layoutIdx],
        accentColor: mood.accent,
        secondaryColor: mood.secondary,
        bgTone: mood.bgTone,
        inkTone: meta.inkTone,
        panelTone: mood.panelTone,
        sceneMotif: meta.sceneMotif,
        seed,
        caption: isOpeningTitle
          ? `${chapter.title} — ${meta.storyBeats[(chapter.number - 1) % meta.storyBeats.length]}`
          : isEnding
            ? nextChapter
              ? `O próximo capítulo continua a partir deste gancho. Use os controles do leitor ou deslize para avançar.`
              : `Você concluiu todos os capítulos disponíveis desta obra de demonstração no NANQUIM.`
            : meta.storyBeats[beatIdx],
        dialogueLeft: isOpeningTitle || isEnding ? undefined : dialogueLeft,
        dialogueRight: isOpeningTitle || isEnding ? undefined : dialogueRight,
        sfx: isOpeningTitle || isEnding ? undefined : meta.sfxPool[sfxIdx],
        nextChapterHint: nextChapter
          ? `A seguir: Cap. ${String(nextChapter.number).padStart(2, '0')} — ${nextChapter.title}`
          : 'Fim dos capítulos de exemplo',
        speaker: `CAP. ${String(chapter.number).padStart(2, '0')} · CENA ${i}/${chapter.pages_count}`,
      });
    }

    pages.push({
      page_number: i,
      image_url: imageUrl,
      width: meta.width,
      height: meta.height,
    });
  }

  return pages;
}
