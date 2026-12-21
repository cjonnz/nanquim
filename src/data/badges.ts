export type BadgeCategory = 'LEITURA' | 'GÊNEROS' | 'ENGAJAMENTO' | 'SOCIAL' | 'FIDELIDADE' | 'SECRETA';
export type BadgeRarity = 'COMUM' | 'RARO' | 'ÉPICO' | 'LENDÁRIO';

export interface Badge {
  id: string;
  title: string;
  description: string;
  category: BadgeCategory;
  rarity: BadgeRarity;
  target: number;
  icon: string;
  unit?: string;
}

export interface UserBadgeProgress {
  badgeId: string;
  current: number;
  unlocked: boolean;
  unlockedAt?: string;
  isPinned: boolean;
}

export const YOMI_BADGES: Badge[] = [
  // Leitura & Capítulos
  { id: 'first_page', title: 'Primeira Página', description: 'Leia seu primeiro capítulo no NANQUIM.', category: 'LEITURA', rarity: 'COMUM', target: 1, icon: 'BookOpen', unit: 'cap.' },
  { id: 'marathon_5', title: 'Maratonista Iniciante', description: 'Conclua 5 capítulos diferentes.', category: 'LEITURA', rarity: 'COMUM', target: 5, icon: 'Zap', unit: 'cap.' },
  { id: 'marathon_25', title: 'Devorador de Quadros', description: 'Conclua 25 capítulos no catálogo.', category: 'LEITURA', rarity: 'RARO', target: 25, icon: 'Flame', unit: 'cap.' },
  { id: 'marathon_100', title: 'Lenda dos Balões', description: 'Conclua 100 capítulos publicados.', category: 'LEITURA', rarity: 'LENDÁRIO', target: 100, icon: 'Crown', unit: 'cap.' },

  // Tempo de Leitura
  { id: 'time_15m', title: 'Imersão Inicial', description: 'Acumule 15 minutos de leitura ativa.', category: 'LEITURA', rarity: 'COMUM', target: 15, icon: 'Timer', unit: 'min' },
  { id: 'time_30m', title: 'Leitura Serena', description: 'Acumule 30 minutos explorando histórias.', category: 'LEITURA', rarity: 'COMUM', target: 30, icon: 'Hourglass', unit: 'min' },
  { id: 'time_2h', title: 'Sessão Noturna', description: 'Acumule 120 minutos lendo obras digitais.', category: 'LEITURA', rarity: 'RARO', target: 120, icon: 'Moon', unit: 'min' },
  { id: 'time_5h', title: 'Vigília Editorial', description: 'Acumule 300 minutos (5 horas) de leitura.', category: 'LEITURA', rarity: 'ÉPICO', target: 300, icon: 'Clock', unit: 'min' },
  { id: 'time_10h', title: 'Sábio do Arquivo', description: 'Acumule 600 minutos (10 horas) na plataforma.', category: 'LEITURA', rarity: 'ÉPICO', target: 600, icon: 'BookMarked', unit: 'min' },
  { id: 'time_24h', title: 'Guardião da Biblioteca', description: 'Acumule 1.440 minutos (24 horas) de leitura.', category: 'LEITURA', rarity: 'LENDÁRIO', target: 1440, icon: 'Crown', unit: 'min' },

  // Gêneros Explorados
  { id: 'genres_2', title: 'Novos Horizontes', description: 'Leia obras de 2 gêneros distintos.', category: 'GÊNEROS', rarity: 'COMUM', target: 2, icon: 'Compass', unit: 'gêneros' },
  { id: 'explorer_genres', title: 'Explorador Multiversal', description: 'Leia obras de 3 gêneros distintos.', category: 'GÊNEROS', rarity: 'RARO', target: 3, icon: 'Compass', unit: 'gêneros' },
  { id: 'genres_5', title: 'Mestre da Curadoria', description: 'Explore 5 gêneros diferentes no catálogo.', category: 'GÊNEROS', rarity: 'ÉPICO', target: 5, icon: 'Layers', unit: 'gêneros' },
  { id: 'genres_8', title: 'Viajante de Todos os Mundos', description: 'Leia histórias de 8 gêneros distintos.', category: 'GÊNEROS', rarity: 'LENDÁRIO', target: 8, icon: 'Globe', unit: 'gêneros' },

  // Engajamento
  { id: 'note_taker', title: 'Anotador Atento', description: 'Registre 3 anotações privadas em páginas.', category: 'ENGAJAMENTO', rarity: 'COMUM', target: 3, icon: 'StickyNote', unit: 'notas' },
  { id: 'archivist', title: 'Arquivista Pessoal', description: 'Salve 5 marcadores de páginas favoritas.', category: 'ENGAJAMENTO', rarity: 'COMUM', target: 5, icon: 'Bookmark', unit: 'marcadores' },
  { id: 'curator', title: 'Curador de Listas', description: 'Crie uma coleção temática no perfil.', category: 'ENGAJAMENTO', rarity: 'RARO', target: 1, icon: 'FolderHeart', unit: 'lista' },
  { id: 'critic', title: 'Crítico da Comunidade', description: 'Avalie obras para ajudar outros leitores.', category: 'ENGAJAMENTO', rarity: 'RARO', target: 3, icon: 'Star', unit: 'avaliações' },

  // Social
  { id: 'voice_reader', title: 'Voz Presente', description: 'Participe das discussões nos capítulos.', category: 'SOCIAL', rarity: 'COMUM', target: 1, icon: 'MessageSquare' },
  { id: 'ambassador', title: 'Embaixador NANQUIM', description: 'Compartilhe seu link de indicação.', category: 'SOCIAL', rarity: 'RARO', target: 1, icon: 'Users' },
  { id: 'guild_leader', title: 'Líder da Guilda', description: 'Convide novos leitores para explorar obras.', category: 'SOCIAL', rarity: 'ÉPICO', target: 5, icon: 'Shield' },

  // Fidelidade & Secretas
  { id: 'offline_traveler', title: 'Leitor Frequente', description: 'Conclua 3 capítulos diferentes na plataforma.', category: 'FIDELIDADE', rarity: 'COMUM', target: 3, icon: 'BookOpen', unit: 'cap.' },
  { id: 'collector_fav', title: 'Coração Fiel', description: 'Favorite 3 séries diferentes no NANQUIM.', category: 'FIDELIDADE', rarity: 'RARO', target: 3, icon: 'Heart' },
  { id: 'night_owl', title: 'Coruja da Madrugada', description: 'Desbloqueada ao ler após a meia-noite.', category: 'SECRETA', rarity: 'ÉPICO', target: 1, icon: 'Sparkles' },
  { id: 'founder_mark', title: 'Marca da Fundação', description: 'Membro verificado com conta ativa no NANQUIM.', category: 'SECRETA', rarity: 'LENDÁRIO', target: 1, icon: 'Award' },
];

