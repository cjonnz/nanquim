# YOMI — Segurança e Regras

## Controles Implementados
1. **Default Deny (`firestore.rules` & `storage.rules`)**: Todas as rotas não explicitamente correspondidas são negadas.
2. **E-mail Verificado Obrigatório**: Todas as escritas autenticadas exigem `request.auth != null && request.auth.token.email_verified == true`.
3. **Proprietário Exclusivo via Custom Claim**: Apenas `jonjoaoneves@gmail.com` (`email_verified == true`) **com Custom Claim `owner == true`** (atribuída via Firebase Admin SDK em ambiente confiável usando `scripts/set-owner-claim.mjs`) detém privilégios de `OWNER`.
4. **Isolamento de PII**: Documentos `/users/{userId}` e `/ratings/{ratingId}` individuais não são expostos a terceiros não administradores.
5. **Unicidade de `@username` e Imutabilidade**: Transação atômica reserva `/usernames/{username}` (`!exists(...)`) e torna `username` e `email` imutáveis após criação.
6. **Prevenção de Auto-Escalação**: Clientes não podem definir ou editar `role` além de `'READER'` nem `status` além de `'ACTIVE'`. Convites em `staffInvites` exigem expiração válida e não revogação.
7. **Rascunhos e Páginas Protegidos**: Obras, capítulos e `chapterPages` não publicados são restritos a `EDITOR`, `ADMIN` ou `OWNER`. Capítulos não podem ser publicados com zero páginas.
8. **Configurações Críticas Restritas**: `maintenance_mode` e `allow_new_registrations` em `appSettings/platform` exigem `OWNER`.
9. **Logs de Auditoria Imutáveis**: `/auditLogs/{logId}` é *append-only* (`update, delete: if false`) com schema validado e campo `result`.
10. **Storage Rules e Banco `(default)`**: `storage.rules` referencia o banco `(default)` do projeto `yomi-comics` e deve ser publicado via Firebase CLI (`firebase deploy --only storage`) ou Console.
