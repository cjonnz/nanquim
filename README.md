# NANQUIM — Biblioteca Digital de Mangás, HQs e Manhwas

> **TINTA · QUADRO · HISTÓRIA**

Aplicação web progressiva (PWA) em pt-BR para ler, colecionar e descobrir **Mangás, HQs e Manhwas**, construída com **React 19 + TypeScript + Vite 6 + Tailwind CSS v4 + Motion v12**, integrada ao **Firebase** (`Authentication`, `Cloud Firestore`, `Firebase Storage` e `Analytics`) do projeto **`yomi-comics`**.

---

## 1. Identidade Visual Atual (Rebranding NANQUIM)

- **Marca**: **NANQUIM** (anteriormente YOMI) — inspirada na tinta clássica de quadrinhos no Brasil, Japão e EUA.
- **Tema Duplo (Claro / Escuro)**: **Papel Washi** (claro) e **Nanquim** (escuro), com alternador salvo em `localStorage` (`nanquim_theme`), respeito a `prefers-color-scheme`, script inline anti-flash no `index.html` e transição circular via **View Transitions API**.
- **Logotipo & Símbolo**: Pena **G-Pen Nib** chanfrada com gota de tinta vermelhão e cantoneira dourada, disponível em SVG (`NanquimBrandLogo`) e em variantes clara/escura:
  - `public/assets/brand/favicon/favicon.svg` (e `favicon.ico`, `16x16`, `32x32`, `apple-touch-icon.png`)
  - `public/assets/brand/symbol/nanquim-symbol.svg`
  - `public/assets/brand/logo/nanquim-logo-horizontal-dark.svg` / `nanquim-logo-horizontal-light.svg`
  - `public/assets/brand/logo/nanquim-wordmark-dark.svg` / `nanquim-wordmark-light.svg`
- **Artes de Destaque (Hero)**: Composições próprias para desktop/mobile nos temas escuro e claro (`src/assets/images/nanquim_hero_*.jpg`), com textura de retícula (`nanquim-halftone`) e marcas de corte editoriais no modo claro.
- **Compatibilidade de nomes legados**: Para evitar quebrar integrações já publicadas, alguns identificadores internos e arquivos mantêm o prefixo histórico `yomi` (ID do projeto Firebase `yomi-comics`, `src/services/yomiFirestore.ts`, chaves `yomi_*` no `localStorage`/IndexedDB e arquivos PNG `public/assets/brand/icons/yomi-icon-*.png`, cujo **conteúdo visual** já é o ícone atual do NANQUIM). O `package.json` já utiliza `"name": "nanquim-biblioteca-digital"`.

---

## 2. O que já está implementado hoje

- **Catálogo por Formato (`MANGA` | `HQ` | `MANHWA`)**: Filtros, abas dedicadas, selos discretos nas capas (`EditorialCard` com moldura 3D de lombada) e modo de leitura automático por formato (`MANGA → RTL`, `HQ → LTR`, `MANHWA → WEBTOON`, além de `DOUBLE_PAGE`).
- **Continuar Lendo & Página da Obra**: Botão **Continuar Lendo** na capa e na página da obra, filtros e ordenação de capítulos (mais recentes / primeiros), marcação manual de capítulos lidos e barra de progresso da série.
- **Leitor Imersivo (`src/components/reader/ReaderEngine.tsx`)**:
  - Superfície alternável **Noite / Grafite / Papel** (persistida localmente).
  - Auto-ocultar barras durante a leitura, zonas de toque laterais, barra de progresso e pré-carregamento (`PRELOAD_AHEAD = 3`).
  - Menu rápido de capítulos, slider de página, marcadores, anotações privadas por página e tela de fim de capítulo com próximo capítulo e comentários.
- **Pipeline de Upload & Gestão de Capítulos no Admin**:
  - Upload de **PDF** (`src/services/pdfProcessor.ts` com `pdfjs-dist`, até 150 MB / 300 páginas).
  - Upload de **ZIP/CBZ** ou **lote de imagens** (`src/services/chapterUploadPipeline.ts` com `jszip`, ordenação natural e conversão para WebP no navegador, até 180 MB / 300 páginas).
  - Edição, publicação e remoção de capítulos no painel administrativo.
- **Painel Administrativo (`#/admin`)**: 10 módulos separados por permissão (`Visão geral`, `Catálogo`, `Capítulos e uploads`, `Moderação`, `Usuários`, `Equipe e permissões`, `Comunidade`, `Configurações`, `Auditoria`, `Saúde do sistema`).
  - Visibilidade e autoridade `OWNER` dependem **exclusivamente** da Custom Claim `owner: true` (sem exposição do e-mail do proprietário no código cliente `src/`/`dist/`) e de `staffRoles/{uid}`.
  - Campos extras no catálogo (`slug`, `artist`, `banner_url` com upload e `volume` no capítulo), exclusão segura de arquivos órfãos no Storage (ao deletar capítulo/obra, substituir capa/banner, limpar rascunho ou abortar upload), detalhe completo de conta com limpeza auditada de `avatar`/`banner`/`bio`, presets de suspensão (`24h`, `7 dias`, `30 dias`, `Permanente`), links diretos e filtros/exclusão de sugestões na moderação, paginação por cursor (`Carregar mais`) em Catálogo, Usuários e Auditoria, e exportação CSV/JSON da Auditoria.
- **Flags Globais de Plataforma (`appSettings/platform`)**: Conectadas via `AppSettingsProvider` (`src/hooks/useAppSettings.tsx`, 1 leitura compartilhada): `maintenance_mode` (bloqueia leitores/leitor preservando login da equipe e `#/admin`), `institutional_notice` (banner global dispensável), `comments_enabled` (pausa novos comentários/respostas mantendo threads visíveis) e `allow_new_registrations` (pausa novos cadastros exceto proprietário/convidados).
- **Autenticação & RBAC**: Login com Google via Firebase Auth, verificação obrigatória de `emailVerified`, reserva atômica de `@username`, papéis `OWNER`, `ADMIN`, `MODERATOR`, `EDITOR` e `READER`, e convites de equipe com expiração.
- **PWA (`vite-plugin-pwa`)**: Manifesto atualizado para **NANQUIM — Mangás, HQs e Manhwas** (`manifest.webmanifest`) com cache do app shell e fontes Google.

---

## 3. Configuração Firebase já aplicada no código

O aplicativo está apontado para o projeto:

- **Project ID:** `yomi-comics`
- **Auth Domain:** `yomi-comics.firebaseapp.com`
- **Storage Bucket:** `yomi-comics.firebasestorage.app`
- **Firestore Database:** `(default)`
- **App ID:** `1:615413428443:web:6058fb9d1e645fa52ddcfe`
- **Measurement ID (Analytics):** `G-R8QX8S2YDW`
- **E-mail exclusivo do Proprietário (OWNER):** `jonjoaoneves@gmail.com` — **removido totalmente do código frontend (`src/` e `dist/`)**; o acesso ao painel e à autoridade `OWNER` depende obrigatoriamente da Custom Claim `owner: true` aplicada via `scripts/set-owner-claim.mjs --apply`.

Arquivos principais de configuração:
- `firebase-applet-config.json` (configuração pública da aplicação)
- `src/services/firebase.ts` (Auth, Firestore `(default)`, Storage e Analytics via `isSupported()`)
- `firestore.rules`, `firestore.indexes.json` e `storage.rules`
- `firebase.json` e `.firebaserc` (atualmente configurados para `firestore`, `storage` e `hosting`)
- `scripts/set-owner-claim.mjs` (atribuição/revogação segura da claim `owner: true` via Firebase Admin SDK, travado para `yomi-comics` e bloqueando emulador)
- `scripts/audit-firestore-compatibility.mjs` (auditoria 100% somente-leitura de documentos legados contra as regras atuais)
- `firestore.rules.test.ts` (invariantes estáticas) e `firestore.rules.behavior.test.ts` (testes comportamentais no Firebase Emulator)
- `.env.example` (apenas informativo; nenhuma variável `.env` é exigida para rodar o app atual)

---

## 4. Como configurar no Firebase Console (`yomi-comics`)

Acesse [https://console.firebase.google.com/project/yomi-comics](https://console.firebase.google.com/project/yomi-comics) e ative:

### 4.1 Authentication (Login com Google)
1. Vá em **Build → Authentication → Get started**.
2. Na aba **Sign-in method**, ative **Google**, informe o e-mail de suporte e salve.
3. Em **Settings → Authorized domains**, adicione:
   - `localhost`
   - O domínio do seu **GitHub Codespaces** (ex.: `seu-codespace-3000.app.github.dev`)
   - Os domínios de preview e produção (`ais-dev-...run.app`, `yomi-comics.web.app`, etc.)

### 4.2 Cloud Firestore
1. Vá em **Build → Firestore Database → Create database**.
2. Mantenha o ID **`(default)`** em modo **Production** na região mais próxima (ex.: `southamerica-east1`).
3. Publique `firestore.rules` e `firestore.indexes.json` via Firebase CLI (seção 5.3).

### 4.3 Firebase Storage
1. Vá em **Build → Storage → Get started** na mesma região do Firestore (`yomi-comics.firebasestorage.app`).
2. Publique `storage.rules` via Firebase CLI.
   > Caminhos atuais: `users/{uid}/avatar/*` (até 5 MB), `users/{uid}/banner/*` (até 8 MB), `series/{seriesId}/covers/*` (até 8 MB) e `series/{seriesId}/chapters/{chapterId}/pages/*` (até 10 MB).

### 4.4 Google Analytics & App Check (opcional / produção)
- O Analytics (`G-R8QX8S2YDW`) inicializa somente no navegador quando suportado.
- Para produção, recomenda-se ativar **Build → App Check** (reCAPTCHA v3 / Enterprise) e registrar a chave pública em `recaptchaSiteKey` no `firebase-applet-config.json`.

---

## 5. Como rodar e publicar via GitHub Codespaces

### 5.1 Rodar localmente
```bash
npm install        # ou: bun install
npm run dev        # sobe em http://localhost:3000
```

### 5.2 Validar tipos, build e regras
```bash
npm run lint                  # tsc --noEmit
npm run build                 # vite build (gera dist/)
npm run lint:rules            # eslint firestore.rules
npm run test:rules            # invariantes estáticas (Firestore + Storage)
npm run test:rules:emulator   # testes reais nos emuladores Firestore/Storage (exige Java JDK/JRE)
npm run audit:compat          # auditoria somente-leitura de compatibilidade no Firestore
```

### 5.3 Publicar regras e índices do Firebase
```bash
npm install -g firebase-tools
firebase login --no-localhost
firebase use yomi-comics
firebase deploy --only firestore:rules,firestore:indexes,storage
```

### 5.4 Ativar a permissão exclusiva `owner: true` para `jonjoaoneves@gmail.com`
1. Faça login uma vez no app com a conta Google `jonjoaoneves@gmail.com`.
2. No Firebase Console → **Project settings → Service accounts → Generate new private key**, salve o JSON **fora do repositório** (ex.: `/tmp/nanquim-sa.json` — nunca commite!).
3. Execute:
```bash
npm install --no-save firebase-admin
export GOOGLE_APPLICATION_CREDENTIALS="/tmp/nanquim-sa.json"

# Simulação segura (dry-run)
node scripts/set-owner-claim.mjs

# Aplicar a claim { owner: true }
node scripts/set-owner-claim.mjs --apply

# Apague a chave temporária
rm /tmp/nanquim-sa.json
```
4. Saia e entre novamente com Google no app (ou abra `#/admin` quando a claim já estiver ativa e clique em **Revalidar claims**). **Atenção:** como o e-mail foi removido de `src/` e `dist/`, sem executar `scripts/set-owner-claim.mjs --apply` o botão do Painel Administrativo **não aparecerá** na interface.

### 5.5 Publicar no Firebase Hosting
```bash
npm run build
firebase deploy --only hosting
```

---

## 6. Segurança Atual, O Que Mudou e Pendências Conhecidas

O que **já existe** em `firestore.rules`, `storage.rules` e `src/services/yomiFirestore.ts`:
- **Default Deny** em ambos os arquivos de regras.
- Escritas autenticadas exigem `request.auth != null && request.auth.token.email_verified == true` e conta `ACTIVE` (`isActiveAccount()`).
- Privilégios `OWNER` e exibição do painel admin dependem da Custom Claim `owner == true` (sem nenhum e-mail administrativo embutido em `src/` ou `dist/`). No servidor (`firestore.rules` e `storage.rules`), `OWNER` exige `email.lower() == 'jonjoaoneves@gmail.com'` **+** `owner == true` (e conta `ACTIVE` se `/users/{uid}` existir).
- Isolamento de PII em `/users/{userId}` e `/ratings/{ratingId}`, reserva única e imutável de `/usernames/{username}` e `/auditLogs/{logId}` *append-only*.
- Limpeza administrativa de perfil (`avatar_url`, `banner_url`, `bio`) para contas não-`OWNER` é restrita em `firestore.rules` **exclusivamente** para string vazia (`''`), impedindo alteração arbitrária de conteúdo por terceiros.
- Posse imutável (`existing().user_id == request.auth.uid && incoming().user_id == existing().user_id`) em `readingProgress`, `bookmarks`, `pageNotes` e `collections`.
- **Integridade de comentários e respostas**:
  - Escrita de `reply_count` pelo cliente foi **completamente bloqueada** em `firestore.rules`; o frontend calcula a contagem real via `getCountFromServer`.
  - Comentários-pai removidos (*soft delete*) agora continuam listáveis para leitores comuns **apenas quando são comentários-pai (`parent_comment_id == null`)** e a UI só mantém na tela aqueles com respostas visíveis, exibindo `"Comentário removido."` com cabeçalho neutro (sem avatar, sem `@username`, sem tag `DELETED`, sem curtir/editar/responder/denunciar).
  - As regras exigem que qualquer transição para `status == 'DELETED'` (por autor ou moderador) substitua `content` por `'[Comentário removido]'` e defina `is_spoiler: false`.
  - Comentários `HIDDEN` continuam estritamente restritos a moderadores.
- **Compatibilidade com documentos `/users/{uid}` legados**: `isValidUserAccount` passou a aceitar atualização de documentos antigos sem o campo `id`, enquanto novas criações continuam obrigadas a enviar `id == uid` (e `id` não pode ser alterado após existir).
- **Storage**: `storage.rules` valida `isChapterInSeries(seriesId, chapterId)`, `isChapterPublished(chapterId)`, `isChapterAccessAllowed(chapterId)` e `isActiveAccount()`. Exclusão de capas/banners/páginas é restrita a `OWNER` e `ADMIN` (alinhada à UI que oculta exclusão para `EDITOR`).
- Rascunhos restritos a `EDITOR`, `ADMIN` e `OWNER`; capítulos não podem ser publicados com zero páginas.

### O que mudou nesta revisão
1. **Remoção total do e-mail `OWNER` no frontend**: `OWNER_EMAIL`, `isOwnerEmail` e `isOwnerEmailMatch` foram removidos de todos os arquivos em `src/` (garantindo zero exposição no bundle `dist/`). Acesso à UI e às operações `OWNER` vem exclusivamente da Custom Claim `owner: true` e de `staffRoles/{uid}`.
2. **Flags globais conectadas (`AppSettingsProvider`)**: `maintenance_mode`, `institutional_notice`, `comments_enabled` e `allow_new_registrations` passaram a governar efetivamente o app, o modal de cadastro, o leitor e a seção de comentários (além de `adSenseReady`).
3. **RBAC, consistência e limpeza de Storage**: `updateStaffRole` usa `writeBatch` atômico (`staffRoles` + `users`); `UploadsPanel` oculta `DeleteButton` para `EDITOR`; `CatalogPanel` sincroniza `chapterPages.published` e `series.chapters_count`; `deleteChapter`, `deleteSeries`, substituição de capa/banner, reset de rascunho e falhas/cancelamentos de upload PDF/ZIP/imagens removem objetos órfãos no Storage.
4. **Novos campos de catálogo**: `slug`, `artist`, `banner_url` (com upload) na obra e `volume` no capítulo.
5. **Usuários, Moderação e Comunidade**: modal de detalhes da conta com limpeza auditada de `avatar`/`banner`/`bio` (regras permitem limpar **apenas** para `''`), presets de duração de suspensão, correção de `repeatOffenders` (ignora `'DELETED'`), links diretos para o conteúdo denunciado/comentado, contexto de resposta e filtros/exclusão de sugestões.
6. **Paginação por cursor e Exportação de Auditoria**: paginação incremental (`Carregar mais`) em Catálogo, Usuários e Auditoria, mais exportação CSV/JSON em `AuditPanel`.
7. **`firestore.rules.test.ts` e documentação**: adicionada invariante estática da limpeza de perfil para `''` (total de 55 invariantes: 48 Firestore + 7 Storage) e documentação atualizada em `README.md`, `docs/SECURITY.md` e `docs/ARCHITECTURE.md`.

O que **AINDA NÃO está concluído ou depende de ambiente externo**:
- **Testes reais no Firebase Emulator (`npm run test:rules:emulator`)**: prontos no código, mas **não executados** neste ambiente porque **Java JDK/JRE não está instalado**.
- **Testes E2E em navegador (Playwright) e renderização visual das 198 páginas de demo**: **não executados** (sem Chromium/Playwright/Cypress no ambiente; apenas validação estática XML/SVG).
- **Deploy das regras e índices**: ainda **não executado** (`firebase deploy --only firestore:rules,firestore:indexes,storage`).
- **Auditoria de dados em produção (`npm run audit:compat`)**: script pronto, mas precisa ser rodado localmente com credencial administrativa somente-leitura para inspecionar documentos reais.
- **Paywall/entitlements e pagamentos**: regras de `access_tier` (`FREE`/`SUBSCRIBER`) e `userEntitlements` existem localmente, mas **não há backend / Cloud Functions** nem webhooks do **Mercado Pago** (mantidos para a etapa final).
- **Sem download ou leitura offline de capítulos**: o leitor exige conexão para abrir páginas. A limpeza única (`nanquim_legacy_offline_cleaned_v1`) remove apenas os stores legados (`yomi_offline_db` e `nanquim-offline-pages-v1`) sem apagar progresso, favoritos, notas, marcadores ou preferências.
- **Estrutura de páginas em documento único**: `chapterPages/{chapterId}` ainda armazena o array `pages` (até 300 itens) em um único documento Firestore; a subcoleção normalizada `chapters/{chapterId}/pages/{pageId}` já está coberta nas regras.
- **Paginação**: `listAccountsPage`, `listSeriesPage`, `listChaptersBySeriesPage`, `listCommentsPage` e `listAuditLogsPage` usam **paginação determinística por cursor** (`startAfter` + `documentId()`); os métodos `list*` legados permanecem com `limit(...)` fixos para compatibilidade.
- **Dependências (`bun audit`)**: 6 alertas transitivos conhecidos (`@grpc/grpc-js`, `source-map-js`, `glob`, `minimatch` — 2 altos, 3 moderados, 1 baixo).
- **Roteamento via hash (`#/...`)**: ainda não utiliza History API (`pushState`).
- **Nunca commite** arquivos de service account (`*firebase-adminsdk*.json`, `.env`, chaves privadas).

---

## 7. Roadmap de Evolução (Blueprint Master)

| Fase | Foco | Status | Dependências externas |
| --- | --- | --- | --- |
| **Fase 0** | Auditoria técnica completa e inventário do projeto | Concluída | — |
| **Fase 1** | Limpeza de resíduos legados, cache PWA runtime, paginação por cursor + índices, atualização de `package.json` e docs | Concluída (local) | Publicar `firestore.indexes.json` (`firebase deploy --only firestore:indexes`) |
| **Fase 2** | Schema (`firebase-blueprint.json`), `access_tier` (`FREE`/`SUBSCRIBER`), regras Firestore/Storage de assinaturas & entitlements, subcoleção `chapters/{chapterId}/pages`, helper read-only e testes | Concluída (local) | Publicar regras e índices (`firebase deploy --only firestore:rules,firestore:indexes,storage`) |
| **Fase 3** | Backend seguro para pagamentos (Mercado Pago), webhooks idempotentes e liberação de acesso | Planejada | Firebase **Blaze** (Functions) ou Cloud Run + credenciais Mercado Pago |
| **Fase 4** | Remoção da leitura offline e reforço do controle `access_tier` (`FREE`/`SUBSCRIBER`) no Admin, página da obra e leitor | Concluída (local) | Definição de políticas futuras de entrega segura |
| **Fases 5–10** | Polimento de UX, catálogo avançado, comunidade, observabilidade, SEO, testes automatizados e deploy | Planejadas | Conforme escopo de cada fase |

---

## 8. Documentação complementar

- `docs/ARCHITECTURE.md` (atualizado para **NANQUIM**, paginação por cursor e plano de normalização de `chapterPages`).
- `docs/SECURITY.md` (atualizado para **NANQUIM**, controles atuais e lacunas antes da Fase 2).
- `security_spec.md`
