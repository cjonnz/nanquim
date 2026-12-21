# NANQUIM — Segurança e Regras

## Controles Implementados Hoje
1. **Default Deny (`firestore.rules` & `storage.rules`)**: Todas as rotas não explicitamente correspondidas são negadas.
2. **E-mail Verificado Obrigatório**: Escritas autenticadas e leitura de `chapterPages` / páginas no Storage exigem `request.auth != null && request.auth.token.email_verified == true`.
3. **Proprietário Exclusivo via Custom Claim**: Apenas `jonjoaoneves@gmail.com` (`email_verified == true`) **com Custom Claim `owner == true`** (atribuída via Firebase Admin SDK em ambiente confiável usando `scripts/set-owner-claim.mjs`) detém privilégios de `OWNER`.
4. **Isolamento de PII**: Documentos `/users/{userId}` e `/ratings/{ratingId}` individuais não são expostos a terceiros não administradores.
5. **Unicidade de `@username` e Imutabilidade**: Transação atômica reserva `/usernames/{username}` (`!exists(...)`) e mantém `username` e `email` imutáveis após criação.
6. **Prevenção de Auto-Escalação**: Clientes não podem definir ou editar `role` além de `'READER'` nem `status` além de `'ACTIVE'`. Convites em `staffInvites` exigem expiração válida e não revogação.
7. **Rascunhos e Páginas Protegidos**: Obras, capítulos e `chapterPages` não publicados são restritos a `EDITOR`, `ADMIN` ou `OWNER`. Capítulos não podem ser publicados com zero páginas.
8. **Configurações Críticas Restritas**: `maintenance_mode` e `allow_new_registrations` em `appSettings/platform` exigem `OWNER`.
9. **Logs de Auditoria Imutáveis**: `/auditLogs/{logId}` é *append-only* (`update, delete: if false`) com schema validado e campo `result`.
10. **Storage Rules e Banco `(default)`**: `storage.rules` referencia `/databases/(default)/documents/...` do projeto `yomi-comics` e deve ser publicado via `firebase deploy --only storage`.

## Proteção de Assinaturas (Fase 2 — Implementada nas Regras)
- **Padrão seguro e compatível**: capítulos sem `access_tier` continuam `'FREE'`. Capítulos marcados como `access_tier: 'SUBSCRIBER'` exigem documento ativo e não expirado em `/userEntitlements/{uid}` (`has_active_subscription == true`, `status in ['ACTIVE', 'TRIALING']`, `valid_until_ms > request.time.toMillis()`) ou papel de catálogo (`OWNER`/`ADMIN`/`EDITOR`).
- **Bloqueio em dupla camada**: validação aplicada em `firestore.rules` (`chapterPages/{chapterId}` checando o próprio doc e o capítulo pai, mais a nova subcoleção normalizada `chapters/{chapterId}/pages/{pageId}`) e em `storage.rules` (`series/{seriesId}/chapters/{chapterId}/pages/{fileName}`).
- **Escrita 100% restrita ao servidor**: `/subscriptions/{subscriptionId}`, `/userEntitlements/{uid}` e `/paymentEvents/{eventId}` possuem `allow create, update, delete: if false;` no cliente. `/subscriptionPlans/{planId}` aceita leitura pública apenas para planos `active == true` e escrita exclusiva de `OWNER`.
- **Limite de upload alinhado**: `isValidUploadJob` atualizado para `188743680` bytes (180 MB), compatível com o pipeline ZIP/CBZ.

## Pendências Externas (Fase 3+)
- **Sem backend para webhooks e validação de pagamento**: integrações com **Mercado Pago**, idempotência em `paymentEvents`, concessão/revogação de `userEntitlements` e geração de URLs assinadas temporárias exigem backend confiável (Firebase Blaze / Cloud Functions ou Cloud Run/Node) — **nunca** confie no cliente para liberar acesso pago.
- **Offline atual sem proteção DRM**: `yomiStorage.downloadChapterOffline` ainda armazena apenas metadados/URLs no IndexedDB.
- **Deploy pendente**: publique regras e índices com `firebase deploy --only firestore:rules,firestore:indexes,storage` e revise as regras no console antes de abrir acesso amplo.
- **Segredos**: nunca commite service accounts (`*firebase-adminsdk*.json`), `.env` ou chaves privadas.
