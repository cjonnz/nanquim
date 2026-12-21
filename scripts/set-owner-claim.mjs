/**
 * YOMI — Script local confiável (Firebase Admin SDK) para atribuir a Custom Claim `owner: true`
 * EXCLUSIVAMENTE ao proprietário autorizado: jonjoaoneves@gmail.com
 *
 * SEGURANÇA:
 * - NÃO execute no browser e NÃO importe no bundle Vite.
 * - NÃO comite credenciais de service account no repositório.
 * - Executa em modo DRY-RUN por padrão. Para aplicar de fato, passe --apply.
 * - Exige GOOGLE_APPLICATION_CREDENTIALS (ou Application Default Credentials via gcloud auth).
 *
 * Uso (fora da AI Studio, em ambiente confiável com firebase-admin instalado):
 *   npm install --no-save firebase-admin
 *   export GOOGLE_APPLICATION_CREDENTIALS="/caminho/seguro/service-account.json"
 *   node scripts/set-owner-claim.mjs           # dry-run (apenas valida)
 *   node scripts/set-owner-claim.mjs --apply   # aplica { owner: true } após checagens
 */

const ALLOWED_OWNER_EMAIL = 'jonjoaoneves@gmail.com';
const EXPECTED_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'yomi-comics';
const shouldApply = process.argv.includes('--apply');
const shouldRevoke = process.argv.includes('--revoke');

async function main() {
  if (shouldApply && shouldRevoke) {
    console.error('Erro: use apenas --apply ou --revoke, nunca ambos.');
    process.exit(1);
  }

  let initializeApp;
  let getAuth;
  try {
    ({ initializeApp } = await import('firebase-admin/app'));
    ({ getAuth } = await import('firebase-admin/auth'));
  } catch {
    console.error(
      'Pacote "firebase-admin" não encontrado. Instale temporariamente em ambiente confiável com: npm install --no-save firebase-admin',
    );
    process.exit(1);
  }

  if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    console.warn(
      'Aviso: GOOGLE_APPLICATION_CREDENTIALS não definido; tentando Application Default Credentials (ADC).',
    );
  }

  const app = initializeApp({ projectId: EXPECTED_PROJECT_ID });
  const auth = getAuth(app);

  const user = await auth.getUserByEmail(ALLOWED_OWNER_EMAIL);
  if (user.email?.toLowerCase() !== ALLOWED_OWNER_EMAIL) {
    console.error('Abortado: e-mail retornado não corresponde exatamente ao OWNER autorizado.');
    process.exit(1);
  }
  if (!user.emailVerified) {
    console.error('Abortado: a conta do OWNER precisa estar com emailVerified === true.');
    process.exit(1);
  }

  const currentClaims = user.customClaims || {};
  console.log('Conta encontrada:');
  console.log(`  UID: ${user.uid}`);
  console.log(`  Email: ${user.email}`);
  console.log(`  emailVerified: ${user.emailVerified}`);
  console.log(`  Claims atuais: ${JSON.stringify(currentClaims)}`);

  if (!shouldApply && !shouldRevoke) {
    console.log('\n[DRY-RUN] Nenhuma alteração realizada. Execute com --apply para gravar { owner: true }.');
    return;
  }

  const nextClaims = shouldRevoke
    ? Object.fromEntries(Object.entries(currentClaims).filter(([k]) => k !== 'owner'))
    : { ...currentClaims, owner: true };

  await auth.setCustomUserClaims(user.uid, nextClaims);
  console.log(`\nSucesso: claims atualizadas para ${JSON.stringify(nextClaims)}`);
  console.log('O usuário deve renovar a sessão (logout/login ou getIdToken(true)) para receber a nova claim.');
}

main().catch((err) => {
  console.error('Falha ao processar Custom Claim do OWNER:', err instanceof Error ? err.message : err);
  process.exit(1);
});
