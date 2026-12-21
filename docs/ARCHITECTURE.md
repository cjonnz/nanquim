# YOMI — Arquitetura Técnica

## Visão Geral
Plataforma digital de leitura de quadrinhos, webtoons e mangás em pt-BR (`LEIA · DESCUBRA · EXPLORE`), construída em React 19 + TypeScript + Vite 6 + Tailwind CSS v4 sobre Firebase (`Auth`, `Cloud Firestore`, `Firebase Storage`) e PWA offline-first com `vite-plugin-pwa` + IndexedDB.

## Camadas
- **Autenticação & RBAC (`src/hooks/useAuth.tsx`)**: Google Sign-In via `signInWithPopup` com verificação obrigatória de `emailVerified` e cadastro único em `/users/{uid}` + `/usernames/{username}`. O proprietário exclusivo é `jonjoaoneves@gmail.com` mediante Custom Claim `owner: true` (atribuída via `scripts/set-owner-claim.mjs` com Firebase Admin SDK), com papéis delegados em `staffRoles/{uid}` e convites com expiração em `staffInvites/{email}`.
- **Persistência (`src/services/firebase.ts`, `src/services/yomiFirestore.ts`, `src/services/storage.ts`)**:
  - `firebase.ts` inicializa `Auth`, `Firestore` (`(default)` em `yomi-comics`), `Storage` e `Analytics` seguro (`isSupported()`) diretamente a partir de `firebase-applet-config.json`, com `testConnection()` e `handleFirestoreError`.
  - `yomiFirestore.ts` centraliza operações CRUD tipadas no Firestore e uploads no Storage, incluindo auditoria estruturada, contagens agregadas, checagem de saúde e proteção de exclusões.
  - `storage.ts` (`sogaStorage`) mantém estado reativo em memória/cache local e IndexedDB (`yomi_offline_db`) sincronizado com a nuvem.
- **Processamento Real de PDF (`src/services/pdfProcessor.ts`)**: Usa `pdfjs-dist` no navegador para validar PDFs (até 150 MB / 300 págs), renderizar cada página em `<canvas>`, converter em WebP/JPEG e enviar ao Firebase Storage, impedindo publicação parcial caso nem todas as páginas sejam enviadas.
- **Leitor (`src/components/reader/ReaderEngine.tsx`)**: Modos `LTR`, `RTL`, `WEBTOON` e `DOUBLE_PAGE`, fila de pré-carregamento (`PRELOAD_AHEAD = 3`), anotações privadas por página, marcadores, rastreamento de tempo com selo de marcos e rodapé de progresso restante.
- **Painel Administrativo OWNER (`/admin` / `#/admin`, `src/components/views/AdminView.tsx`)**: 10 módulos isolados por permissão (`Visão geral`, `Catálogo`, `Capítulos e uploads`, `Moderação`, `Usuários`, `Equipe e permissões`, `Comunidade`, `Configurações`, `Auditoria`, `Saúde do sistema`).
