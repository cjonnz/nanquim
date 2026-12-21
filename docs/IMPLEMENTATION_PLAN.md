# Plano de Implementação YOMI

- [x] Configuração do projeto Vite 6 + React 19 + TypeScript + Tailwind CSS v4 + PWA (`vite-plugin-pwa`).
- [x] Provisionamento Firebase (`yomi-comics`, database `(default)`).
- [x] Blueprint (`firebase-blueprint.json`), especificação TDD (`security_spec.md`), testes (`firestore.rules.test.ts`), `firestore.rules` (implantado via `DeployRules`) e `storage.rules`.
- [x] Autenticação Google (`useAuth.tsx`, `AuthModal.tsx`), validação brasileira (`validation.ts`), `yomiFirestore.ts`, `pdfProcessor.ts`, `storage.ts`.
- [x] Telas Home (Hero YOMI), Explorar (filtros avançados), Detalhes da Obra, Biblioteca, Afinidade, Sugestões, Perfil, Toaster squircle.
- [x] Leitor (`ReaderEngine.tsx`) com pré-carregamento, notas privadas por página, tracker de tempo, modos LTR/RTL/Webtoon/Página Dupla e comentários.
- [x] Painel Editorial (`AdminView.tsx`) com RBAC e pipeline real de PDF.js.
