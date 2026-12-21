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
- **Compatibilidade de nomes legados**: Para evitar quebrar integrações já publicadas, alguns identificadores internos e arquivos mantêm o prefixo histórico `yomi` (ID do projeto Firebase `yomi-comics`, `src/services/yomiFirestore.ts`, chaves `yomi_*` no `localStorage`/IndexedDB, `"name": "yomi-leitura-digital"` no `package.json` e arquivos PNG `public/assets/brand/icons/yomi-icon-*.png`, cujo **conteúdo visual** já é o ícone atual do NANQUIM).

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
- **Painel Administrativo OWNER (`#/admin`)**: 10 módulos separados por permissão (`Visão geral`, `Catálogo`, `Capítulos e uploads`, `Moderação`, `Usuários`, `Equipe e permissões`, `Comunidade`, `Configurações`, `Auditoria`, `Saúde do sistema`).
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
- **E-mail exclusivo do Proprietário (OWNER):** `jonjoaoneves@gmail.com` (exige Custom Claim `owner: true`)

Arquivos principais de configuração:
- `firebase-applet-config.json` (configuração pública da aplicação)
- `src/services/firebase.ts` (Auth, Firestore `(default)`, Storage e Analytics via `isSupported()`)
- `firestore.rules`, `firestore.indexes.json` e `storage.rules`
- `firebase.json` e `.firebaserc` (atualmente configurados para `firestore`, `storage` e `hosting`)
- `scripts/set-owner-claim.mjs` (atribuição da claim `owner: true` via Firebase Admin SDK)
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
npm run lint        # tsc --noEmit
npm run build       # vite build (gera dist/)
npm run lint:rules  # eslint firestore.rules
npx tsx firestore.rules.test.ts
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
4. No app, abra `#/admin` e clique em **Revalidar claims** (ou saia e entre novamente com Google).

### 5.5 Publicar no Firebase Hosting
```bash
npm run build
firebase deploy --only hosting
```

---

## 6. Segurança Atual e Limitações Conhecidas

O que **já existe** em `firestore.rules` e `storage.rules`:
- **Default Deny** em ambos os arquivos.
- Escritas autenticadas exigem `request.auth != null && request.auth.token.email_verified == true`.
- Privilégios `OWNER` exigem `email.lower() == 'jonjoaoneves@gmail.com'` **+** Custom Claim `owner == true`.
- Isolamento de PII em `/users/{userId}` e `/ratings/{ratingId}`, reserva única e imutável de `/usernames/{username}` e `/auditLogs/{logId}` *append-only*.
- Rascunhos restritos a `EDITOR`, `ADMIN` e `OWNER`; capítulos não podem ser publicados com zero páginas.

O que **AINDA NÃO está implementado** (documentado honestamente antes da evolução de assinaturas):
- **Paywall/entitlements (regras prontas localmente, deploy pendente)**: as regras de `access_tier` (`FREE`/`SUBSCRIBER`) e `userEntitlements` já existem em `firestore.rules` e `storage.rules`, mas só entram em vigor após `firebase deploy --only firestore:rules,firestore:indexes,storage`. A concessão real de assinaturas ainda depende do backend (Fase 3).
- **Sem backend / Cloud Functions**: `firebase.json` ainda não possui `functions` nem servidor Express/Cloud Run — não há webhook do **Mercado Pago**, validação server-side de pagamento, geração automática de claims nem URLs assinadas temporárias.
- **Offline real sem DRM**: `yomiStorage.downloadChapterOffline` (`src/services/storage.ts`) agora baixa e armazena os blobs de imagem reais na **Cache Storage API** (`nanquim-offline-pages-v1`) com medição exata de bytes, limpeza automática em falhas parciais e resolução via `ObjectURL` no leitor quando offline. Ainda **não** há criptografia/DRM — o conteúdo fica acessível no armazenamento local do navegador.
- **Estrutura de páginas em documento único**: `chapterPages/{chapterId}` armazena o array `pages` (até 300 itens) em um único documento Firestore.
- **Paginação fixa**: consultas em `yomiFirestore.ts` usam `limit(...)` fixos (entre 50 e 200 documentos), sem paginação por cursor.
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
| **Fase 4** | Offline real com Cache Storage (blobs + tamanho real + limpeza) e controle `access_tier` (`FREE`/`SUBSCRIBER`) no Admin, página da obra e leitor | Concluída (local, sem DRM) | Definição de política de DRM / ativação de planos (Fase 3) |
| **Fases 5–10** | Polimento de UX, catálogo avançado, comunidade, observabilidade, SEO, testes automatizados e deploy | Planejadas | Conforme escopo de cada fase |

---

## 8. Documentação complementar

- `docs/ARCHITECTURE.md` (atualizado para **NANQUIM**, paginação por cursor e plano de normalização de `chapterPages`).
- `docs/SECURITY.md` (atualizado para **NANQUIM**, controles atuais e lacunas antes da Fase 2).
- `security_spec.md`
