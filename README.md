# YOMI — Plataforma Digital de Leitura de Mangás & Webtoons

> **LEIA · DESCUBRA · EXPLORE**

Plataforma web (PWA) construída com **React 19 + TypeScript + Vite 6 + Tailwind CSS v4**, integrada ao **Firebase** (`Authentication`, `Cloud Firestore`, `Firebase Storage` e `Analytics`) do projeto **`yomi-comics`**.

---

## 1. Configuração Firebase já aplicada no código

O aplicativo está configurado para o projeto:

- **Project ID:** `yomi-comics`
- **Auth Domain:** `yomi-comics.firebaseapp.com`
- **Storage Bucket:** `yomi-comics.firebasestorage.app`
- **Firestore Database:** `(default)`
- **App ID:** `1:615413428443:web:6058fb9d1e645fa52ddcfe`
- **Measurement ID (Analytics):** `G-R8QX8S2YDW`
- **E-mail exclusivo do Proprietário (OWNER):** `jonjoaoneves@gmail.com`

Arquivos atualizados:
- `firebase-applet-config.json` (configuração padrão da aplicação)
- `src/services/firebase.ts` (inicialização de Auth, Firestore `(default)`, Storage e Analytics seguro via `isSupported()`)
- `firestore.rules` e `firestore.indexes.json`
- `storage.rules` (apontando para `/databases/(default)/documents/...`)
- `firebase.json` e `.firebaserc` (prontos para `firebase deploy`)
- `scripts/set-owner-claim.mjs` (configurado para `yomi-comics`)
- `.env.example` (apenas informativo; nenhuma variável `.env` é necessária para rodar o app)

---

## 2. O que configurar no Firebase Console (`yomi-comics`)

Acesse [https://console.firebase.google.com/project/yomi-comics](https://console.firebase.google.com/project/yomi-comics) e ative:

### 2.1 Authentication (Login com Google)
1. Vá em **Build → Authentication → Get started**.
2. Na aba **Sign-in method**, ative o provedor **Google**, informe um e-mail de suporte e salve.
3. Na aba **Settings → Authorized domains**, adicione os domínios onde o app será aberto:
   - `localhost` (já vem por padrão)
   - O domínio do seu **GitHub Codespaces** (ex.: `seu-codespace-3000.app.github.dev`)
   - O domínio de preview/produção (ex.: `ais-dev-...run.app`, `yomi-comics.web.app`, etc.)

### 2.2 Cloud Firestore
1. Vá em **Build → Firestore Database → Create database**.
2. Mantenha o ID do banco como **`(default)`** (modo **Production**).
3. Escolha a região mais próxima (ex.: `southamerica-east1` para São Paulo).
4. Publique as regras de `firestore.rules` (via Firebase CLI abaixo ou colando o conteúdo na aba **Rules**).

### 2.3 Firebase Storage
1. Vá em **Build → Storage → Get started**.
2. Escolha a mesma região do Firestore e finalize a criação do bucket `yomi-comics.firebasestorage.app`.
3. Publique as regras de `storage.rules` (via Firebase CLI abaixo ou colando na aba **Rules**).
   > As regras de Storage habilitam upload de **foto de perfil** (`users/{uid}/avatar/*`, até 5 MB), **foto de capa** (`users/{uid}/banner/*`, até 8 MB), **capas de obras** (`series/{seriesId}/covers/*`) e **páginas de capítulos** (`series/{seriesId}/chapters/{chapterId}/pages/*`).

### 2.4 Google Analytics (opcional)
- O Measurement ID `G-R8QX8S2YDW` já é inicializado de forma segura somente no navegador quando suportado (bloqueadores de anúncio não quebram o app).

### 2.5 App Check (recomendado para produção)
1. Vá em **Build → App Check**, registre seu Web App com **reCAPTCHA v3 / Enterprise**.
2. Se ativar App Check no futuro, adicione a chave pública diretamente em `recaptchaSiteKey` no `firebase-applet-config.json` (sem chaves privadas).

---

## 3. Como trabalhar e publicar via GitHub Codespaces

### 3.1 Rodar o projeto localmente no Codespaces
```bash
bun install        # ou: npm install
bun run dev        # sobe em http://localhost:3000 (porta encaminhada pelo Codespaces)
```
> Não é necessário criar arquivo `.env`: toda a configuração pública do Firebase já está pronta em `firebase-applet-config.json`.

### 3.2 Validar build, tipos e regras antes de publicar
```bash
bun run lint        # tsc --noEmit
bun run build       # vite build (gera dist/)
bun run lint:rules  # eslint firestore.rules
npx tsx firestore.rules.test.ts
```

### 3.3 Publicar regras e índices do Firebase (`firestore.rules`, `firestore.indexes.json`, `storage.rules`)
```bash
npm install -g firebase-tools
firebase login --no-localhost     # no Codespaces, use --no-localhost
firebase use yomi-comics
firebase deploy --only firestore:rules,firestore:indexes,storage
```

### 3.4 Ativar a permissão exclusiva `owner: true` para `jonjoaoneves@gmail.com`
1. **Primeiro**, faça login uma vez no app com a conta Google `jonjoaoneves@gmail.com` para criar o usuário no Firebase Auth.
2. No Firebase Console → **Project settings → Service accounts → Generate new private key**, baixe o JSON **fora do repositório** (nunca faça commit nem suba para o GitHub!).
   - No Codespaces, você pode guardar o arquivo em `/tmp/yomi-sa.json` (temporário) e apagá-lo depois com `rm /tmp/yomi-sa.json`.
3. Execute o script de verificação e aplicação:
```bash
npm install --no-save firebase-admin
export GOOGLE_APPLICATION_CREDENTIALS="/tmp/yomi-sa.json"

# 1. Simulação segura (dry-run)
node scripts/set-owner-claim.mjs

# 2. Aplicar a claim { owner: true }
node scripts/set-owner-claim.mjs --apply

# 3. Apague a chave temporária
rm /tmp/yomi-sa.json
```
4. Volte ao app, abra `/admin` e clique em **Revalidar claims** (ou saia e entre novamente com Google). Todas as coleções restritas (`users`, `staffRoles`, `staffInvites`, `auditLogs`, `uploads`, `reports`, rascunhos de `series`) serão liberadas no servidor.

### 3.5 (Opcional) Publicar o site no Firebase Hosting
```bash
bun run build
firebase deploy --only hosting
```
O site ficará disponível em `https://yomi-comics.web.app`.

---

## 4. Segurança e Regras Principais
- **Default Deny** em `firestore.rules` e `storage.rules`.
- **Proprietário (OWNER)** protegido no servidor por e-mail verificado `jonjoaoneves@gmail.com` **+** Custom Claim `owner: true`.
- **Telefone e sobrenome opcionais** para todos os usuários no cadastro, edição de perfil e validação do Firestore.
- **Foto de perfil e foto de capa** com upload direto no perfil (`users/{uid}/avatar/*` e `users/{uid}/banner/*`). Caso o Storage ainda não esteja com regras publicadas, o app aplica uma prévia compactada apenas no dispositivo atual até que o `firebase deploy --only storage` seja concluído.
- **Nunca commite** arquivos de service account (`*firebase-adminsdk*.json`, `.env`, tokens privados) no repositório.

Consulte também:
- `docs/ARCHITECTURE.md`
- `docs/SECURITY.md`
- `security_spec.md`
