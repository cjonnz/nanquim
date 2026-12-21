# NANQUIM — Segurança, Regras e Proteção de Conteúdo

## Controles Implementados Hoje
1. **Default Deny (`firestore.rules` & `storage.rules`)**: Todas as rotas não explicitamente correspondidas são negadas.
2. **E-mail Verificado Obrigatório**: Escritas autenticadas e leitura de `chapterPages` / páginas no Storage exigem `request.auth != null && request.auth.token.email_verified == true`.
3. **Proprietário Exclusivo via Custom Claim**: Apenas `jonjoaoneves@gmail.com` (`email_verified == true`) **com Custom Claim `owner == true`** (atribuída via Firebase Admin SDK em ambiente confiável usando `scripts/set-owner-claim.mjs`) detém privilégios de `OWNER`.
4. **Isolamento de PII e Posse Imutável**: Documentos `/users/{userId}` e `/ratings/{ratingId}` individuais não são expostos a terceiros não administradores. `readingProgress`, `bookmarks`, `pageNotes` e `collections` exigem `existing().user_id == request.auth.uid` e `incoming().user_id == existing().user_id` em toda atualização (impedindo sobrescrita/sequestro de documento alheio), além de validação de limites de `scroll_position` (`0..1`) e `reading_mode`.
5. **Unicidade de `@username` e Imutabilidade**: Transação atômica reserva `/usernames/{username}` (`!exists(...)`) e mantém `username` e `email` imutáveis após criação.
6. **Prevenção de Auto-Escalação**: Clientes não podem definir ou editar `role` além de `'READER'` nem `status` além de `'ACTIVE'`. Convites em `staffInvites` exigem expiração válida e não revogação.
7. **Rascunhos e Páginas Protegidos**: Obras, capítulos e `chapterPages` não publicados são restritos a `EDITOR`, `ADMIN` ou `OWNER`. Capítulos não podem ser publicados com zero páginas.
8. **Comentários, Respostas e Curtidas Seguras**:
   - Separação estrita entre discussão geral (`chapter_id == null`) e discussão de capítulo (`chapter_id == <id>`).
   - Profundidade máxima de 1 nível de resposta, vínculo `incoming().id == commentId` e compatibilidade obrigatória de `series_id` e `chapter_id` com o comentário pai validadas tanto no cliente quanto em `firestore.rules`.
   - Anti-duplicação de curtidas via `/commentLikes/{commentId}_{uid}` com transação atômica (`exists`/`existsAfter`) e verificação de que o comentário alvo existe e está `VISIBLE` (o mesmo `exists` se aplica a `suggestionVotes`).
   - Exclusão de comentário pai com respostas usa **soft delete** (`status: 'DELETED'`, `content: '[Comentário removido]'`) para preservar a thread sem deixar respostas órfãs; exclusão de resposta checa `commentSnap.exists()` antes de decrementar `reply_count` (idempotente).
   - *Limitação documentada*: o ajuste de `reply_count` (`±1`) em comentários visíveis ainda depende de confiança parcial porque o ID aleatório da resposta criada/excluída não é vinculado por `existsAfter` no documento pai; garantia absoluta exige backend confiável (ex.: Cloud Functions). Além disso, no Firestore, comentários pai soft-deleted só aparecem para moderadores após recarregar a página até que haja ajuste opcional de consulta/índice para tombstones públicos.
9. **Sem Downloads / Sem Cache Offline de Capítulos**:
   - Toda interface de download (`Baixar`, `Offline`, `OfflineManagerModal`) e toda persistência offline de páginas (`yomi_offline_db`, `nanquim-offline-pages-v1`) foram removidas.
   - Migração segura e única (`nanquim_legacy_offline_cleaned_v1`) remove apenas os stores legados de capítulos offline sem afetar progresso, favoritos, notas, marcadores, coleções ou preferências. Só grava a flag de conclusão após confirmar que todas as remoções disponíveis foram concluídas sem erro ou bloqueio.
   - Workbox (`vite.config.ts`) mantém cache apenas do app shell e assets editoriais de mesma origem — **nunca** armazena páginas remotas de capítulos.
10. **Configurações Críticas Restritas**: `maintenance_mode` e `allow_new_registrations` em `appSettings/platform` exigem `OWNER`. O campo legado `offline_downloads_enabled` permanece aceito no schema apenas para compatibilidade com documentos antigos, com valor padrão `false` e sem botão na UI.
11. **Logs de Auditoria Imutáveis**: `/auditLogs/{logId}` é *append-only* (`update, delete: if false`) com schema validado e campo `result`.
12. **Storage Rules e Banco `(default)`**: `storage.rules` referencia `/databases/(default)/documents/...` do projeto `yomi-comics`, valida `isChapterInSeries(seriesId, chapterId)` além de `isChapterPublished` e `isChapterAccessAllowed`, e deve ser publicado via `firebase deploy --only storage`.

## Proteção de Assinaturas (Implementada nas Regras)
- **Padrão seguro e compatível**: capítulos sem `access_tier` continuam `'FREE'`. Capítulos marcados como `access_tier: 'SUBSCRIBER'` exigem documento ativo e não expirado em `/userEntitlements/{uid}` (`has_active_subscription == true`, `status in ['ACTIVE', 'TRIALING']`, `valid_until_ms > request.time.toMillis()`) ou papel de catálogo (`OWNER`/`ADMIN`/`EDITOR`).
- **Bloqueio em dupla camada**: validação aplicada em `firestore.rules` (`chapterPages/{chapterId}` checando o próprio doc e o capítulo pai, mais `chapters/{chapterId}/pages/{pageId}`) e em `storage.rules` (`series/{seriesId}/chapters/{chapterId}/pages/{fileName}`).
- **Escrita 100% restrita ao servidor**: `/subscriptions/{subscriptionId}`, `/userEntitlements/{uid}` e `/paymentEvents/{eventId}` possuem `allow create, update, delete: if false;` no cliente.

## Limitações Atuais da Web e Comparativo de Arquiteturas de Entrega de Imagens
> **Transparência técnica:** No navegador web, **nenhuma** arquitetura impede captura de tela (*screenshot*), gravação de tela ou salvamento dos bytes que já foram renderizados na tela do usuário. Remover botões de download, menus e cache offline reduz cópia acidental e exposição trivial, mas proteção forte contra compartilhamento de links exige entrega controlada no servidor.

### Risco atual
O pipeline de upload atual salva páginas no Firebase Storage usando `getDownloadURL()`. Uma URL gerada por `getDownloadURL()` contém um *token* estático de acesso público enquanto não for revogado — quem obtiver essa URL pode compartilhá-la ou carregá-la fora do leitor autenticado, **contornando `storage.rules`**.

### Comparativo objetivo das 4 opções

| Opção | Segurança | Custo | Complexidade | Escalabilidade | Limitações | Plano Spark | Exige Blaze |
|---|---|---|---|---|---|---|---|
| **1. Firebase Storage + `getDownloadURL()`** (atual) | **Baixa** para controle de acesso real: URL com token estático funciona para qualquer pessoa até revogação manual; contorna `storage.rules`. | **Baixo** (egress padrão do Storage). | **Baixa** (já implementado). | **Alta** (CDN do Google integrada). | Não revoga links por sessão, não expira links, permite hotlinking e compartilhamento direto. | **Sim** (com cotas). | **Não** |
| **2. Cloud Functions autenticadas (v2)** | **Alta**: valida Firebase ID Token (`email_verified`), `access_tier` e `/userEntitlements/{uid}` antes de servir bytes ou redirecionar. | **Médio–Alto** (invocações + egress de função + cold starts). | **Média** (exige endpoint HTTP, auth middleware e rate limit). | **Média–Alta** (limite de concorrência/memória por instância; cold start pode afetar picos). | Cold starts aumentam latência (~150–600 ms); streaming de muitas imagens grandes encarece rapidamente. Não impede screenshots. | **Não** | **Sim** |
| **3. Proxy autenticado em Cloud Run** | **Muito alta**: controle total de sessão/cookie `HttpOnly`, validação de entitlement, headers `Cache-Control: private, no-store`, rate limiting por UID/IP e possível marca d'água dinâmica. | **Médio–Alto** (CPU/memória em execução + egress do Cloud Run + leitura interna). | **Alta** (container, deploy, observabilidade, scaling e CORS/cookies). | **Alta** (escala horizontalmente com menor cold start que Functions v1 e melhor controle de streaming). | Maior custo operacional e de manutenção; latência extra (~40–150 ms). Não impede screenshots. | **Não** | **Sim** |
| **4. Signed URLs curtas (v4) via backend mínimo** | **Alta**: backend (Function ou Cloud Run) autentica o usuário e gera URL assinada com expiração curta (ex.: 60–120 s) somente para a página/capítulo autorizado. | **Baixo–Médio** (apenas chamada leve de assinatura; egress sai direto do Cloud Storage/CDN). | **Média** (exige IAM `signBlob`/service account no backend + renovação de URL no leitor se expirar). | **Muito alta** (bytes não atravessam o backend; tráfego vai direto ao Storage). | Durante os 60–120 s de validade a URL ainda pode ser copiada; expiração curta exige renovar em leitura lenta. Não impede screenshots. | **Não** | **Sim** |

### Recomendação pragmática para a etapa futura (Blaze)
Para o NANQUIM, a combinação mais equilibrada em custo × segurança × escalabilidade é a **Opção 4 (Signed URLs v4 curtas)** para páginas em geral — com opção de migrar capítulos sensíveis/exclusivos para **Opção 3 (Proxy Cloud Run com marca d'água discreta)** caso haja necessidade real de dissuasão contra vazamento.

## Pendências Externas
- **Deploy pendente**: publique regras e índices atualizados **após autorização explícita** com:
  ```bash
  firebase deploy --only firestore:rules,firestore:indexes,storage
  ```
- **Webhooks de pagamento (Mercado Pago)**: permanecem intencionalmente fora do escopo até a etapa final do projeto.
- **Segredos**: nunca commite service accounts (`*firebase-adminsdk*.json`), `.env` ou chaves privadas.
