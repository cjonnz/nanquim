# NANQUIM — Arquitetura Técnica

## Visão Geral
Biblioteca digital editorial (PWA) para leitura de **Mangás, HQs e Manhwas** em pt-BR (`TINTA · QUADRO · HISTÓRIA`), construída em **React 19 + TypeScript + Vite 6 + Tailwind CSS v4 + Motion v12** sobre **Firebase** (`Authentication`, `Cloud Firestore`, `Firebase Storage`, `Analytics`) do projeto `yomi-comics` (banco `(default)`).

## Camadas
- **Identidade & Tema Duplo (`src/hooks/useTheme.tsx`, `src/index.css`, `src/components/ui/NanquimBrandLogo.tsx`)**:
  - Tema **Papel Washi** (claro) e **Nanquim** (escuro) com `@custom-variant dark (&:where(.dark, .dark *));`, preferência persistida em `localStorage` (`nanquim_theme`), script inline anti-flash no `index.html` e transição circular via **View Transitions API**.
  - Símbolo **G-Pen Nib** em SVG (`public/assets/brand/`), retícula `nanquim-halftone` e artes de destaque responsivas em `src/assets/images/nanquim_hero_*.jpg` (cacheadas sob demanda via Workbox `runtimeCaching`).
- **Autenticação & RBAC (`src/hooks/useAuth.tsx`)**:
  - Google Sign-In via `signInWithPopup` com exigência de `emailVerified` e cadastro único em `/users/{uid}` + `/usernames/{username}`.
  - Proprietário exclusivo: Custom Claim `owner: true` (atribuída via `scripts/set-owner-claim.mjs --apply` usando Firebase Admin SDK em ambiente confiável; o e-mail administrativo **não** existe no código frontend `src/`/`dist/`).
  - Papéis delegados em `staffRoles/{uid}` (atualizações via `writeBatch` atômico com `/users/{uid}`) e convites com expiração em `staffInvites/{email}`.
- **Configurações Globais (`src/hooks/useAppSettings.tsx`)**:
  - `AppSettingsProvider` faz uma leitura compartilhada de `appSettings/platform` para governar `maintenance_mode`, `institutional_notice`, `comments_enabled`, `allow_new_registrations` e `adSenseReady` em toda a aplicação.
- **Persistência (`src/services/firebase.ts`, `src/services/yomiFirestore.ts`, `src/services/storage.ts`)**:
  - `firebase.ts` inicializa Auth, Firestore `(default)`, Storage e Analytics (`isSupported()`) a partir de `firebase-applet-config.json`, com `testConnection()` e `handleFirestoreError`.
  - `yomiFirestore.ts` centraliza CRUD tipado, uploads e limpeza de órfãos no Storage (`deleteStoragePath`/`deleteStorageByUrl`), auditoria estruturada, contagens agregadas (`getCountFromServer`), limpeza auditada de abusos em perfil (`clearUserProfileAbuse`), exclusão de sugestões spam (`deleteSuggestion`) e helpers de **paginação determinística por cursor** (`FirestorePage<T>`, `startAfter` + desempate por `documentId()` em `listAccountsPage`, `listSeriesPage`, `listChaptersBySeriesPage`, `listCommentsPage` e `listAuditLogsPage`), mantendo os métodos `list*` legados compatíveis.
  - `storage.ts` (`yomiStorage`) mantém cache local em memória/`localStorage` para progresso, favoritos, anotações, marcadores e preferências; executa uma limpeza única dos stores legados de capítulos offline sem remover dados válidos do usuário.
- **Pipeline de Upload de Capítulos**:
  - **PDF (`src/services/pdfProcessor.ts`)**: `pdfjs-dist` no navegador (até 150 MB / 300 páginas), renderização em `<canvas>`, conversão WebP/JPEG, suporte a `volume`, envio ao Storage e limpeza automática em erro/cancelamento.
  - **ZIP/CBZ e lote de imagens (`src/services/chapterUploadPipeline.ts`)**: `jszip`, ordenação natural (`Intl.Collator`), conversão para WebP no navegador (até 180 MB / 300 páginas), suporte a `volume`, envio ao Storage e limpeza automática em erro/cancelamento.
- **Leitor (`src/components/reader/ReaderEngine.tsx`)**:
  - Modo automático por formato (`MANGA → RTL`, `HQ → LTR`, `MANHWA → WEBTOON`) + `DOUBLE_PAGE`.
  - Superfície alternável **Noite / Grafite / Papel**, auto-ocultar barras, zonas de toque laterais, slider de página, menu rápido de capítulos, tela de fim de capítulo (próximo capítulo + comentários respeitando `comments_enabled`), marcadores, anotações privadas e pré-carregamento (`PRELOAD_AHEAD = 3`).
- **Painel Administrativo (`#/admin`, `src/components/views/AdminView.tsx`)**:
  - 10 módulos isolados por permissão (`Visão geral`, `Catálogo`, `Capítulos e uploads`, `Moderação`, `Usuários`, `Equipe e permissões`, `Comunidade`, `Configurações`, `Auditoria`, `Saúde do sistema`), com paginação por cursor em Catálogo, Usuários e Auditoria, exportação CSV/JSON da Auditoria, campos `slug`/`artist`/`banner_url`/`volume`, modal de detalhes/limpeza de perfil, presets de suspensão e exclusão de sugestões spam.
- **Roteamento & PWA**:
  - Navegação atual via hash (`window.location.hash`, `#/...`), compatível com Firebase Hosting (`firebase.json` já inclui rewrite `** → /index.html`).
  - `vite-plugin-pwa` gera `manifest.webmanifest` e Service Worker com cache de app shell, fontes e imagens `.jpg` locais sob demanda.

## Limitações Atuais & Plano de Normalização
1. **Sem leitura offline de capítulos**: o aplicativo não oferece download, cache binário de páginas ou leitura offline. O PWA limita o cache ao app shell e assets editoriais locais.
2. **Normalização futura de `chapterPages/{chapterId}`**: atualmente todas as páginas (até 300) ficam em um único documento. Para evitar o limite de 1 MiB em capítulos densos e preparar controle granular de acesso/assinatura, o schema alvo (Fases 2–4) deve migrar para subcoleção `chapters/{chapterId}/pages/{pageNumber}` com leitura em lote paginada e flag `access_tier` (`FREE` | `SUBSCRIBER`) no capítulo.
3. **Backend server-side ausente**: `firebase.json` configura apenas `firestore`, `storage` e `hosting`. Integrações de pagamento (Mercado Pago), webhooks idempotentes, concessão segura de entitlements e URLs assinadas exigirão Cloud Functions (plano Blaze) ou runtime próprio (Cloud Run/Node).
4. **Compatibilidade de nomes legados**: `yomi-comics` (Firebase), `yomiFirestore.ts`, chaves `yomi_*` no navegador e PNGs `public/assets/brand/icons/yomi-icon-*.png` mantêm os nomes históricos por compatibilidade; o conteúdo visual e a interface exibem apenas **NANQUIM**.
