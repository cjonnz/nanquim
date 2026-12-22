/**
 * NANQUIM — Auditoria Somente-Leitura de Compatibilidade dos Documentos do Firestore
 *
 * Objetivo:
 *   Identificar documentos existentes que seriam rejeitados pelas regras atuais
 *   de `firestore.rules` (users, readingProgress, bookmarks, pageNotes,
 *   collections e comments) SEM modificar, migrar ou excluir nenhum dado.
 *
 * Segurança:
 *   - 100% SOMENTE LEITURA (executa apenas `get()` em lotes limitados).
 *   - NÃO executa no navegador e NÃO é importado pelo bundle Vite.
 *   - Aceita exclusivamente o projeto `yomi-comics`.
 *   - Nunca commite credenciais de service account no repositório.
 *
 * Uso local em ambiente confiável:
 *   export GOOGLE_APPLICATION_CREDENTIALS="/caminho/seguro/service-account.json"
 *   node scripts/audit-firestore-compatibility.mjs
 *
 * Para apontar contra o emulador local:
 *   export FIRESTORE_EMULATOR_HOST="127.0.0.1:8080"
 *   node scripts/audit-firestore-compatibility.mjs --emulator
 */

const EXPECTED_PROJECT_ID = 'yomi-comics';
const ALLOWED_ROLES = new Set(['OWNER', 'ADMIN', 'MODERATOR', 'EDITOR', 'READER']);
const ALLOWED_USER_STATUS = new Set(['ACTIVE', 'SUSPENDED', 'BANNED']);
const ALLOWED_READING_MODES = new Set(['LTR', 'RTL', 'DOUBLE_PAGE', 'WEBTOON']);
const ALLOWED_COMMENT_STATUS = new Set(['VISIBLE', 'HIDDEN', 'DELETED']);

const isEmulator = process.argv.includes('--emulator');
const limitArg = process.argv.find((arg) => arg.startsWith('--limit='));
const MAX_DOCS_PER_COLLECTION = limitArg
  ? Math.max(1, Math.min(5000, Number(limitArg.split('=')[1]) || 500))
  : 500;

if (process.env.FIREBASE_PROJECT_ID && process.env.FIREBASE_PROJECT_ID !== EXPECTED_PROJECT_ID) {
  console.error(`Erro: projeto inesperado "${process.env.FIREBASE_PROJECT_ID}". Esperado: "${EXPECTED_PROJECT_ID}".`);
  process.exit(1);
}

if (isEmulator && !process.env.FIRESTORE_EMULATOR_HOST) {
  console.error('Erro: --emulator exige FIRESTORE_EMULATOR_HOST definido (ex.: 127.0.0.1:8080).');
  process.exit(1);
}

if (!isEmulator && process.env.FIRESTORE_EMULATOR_HOST) {
  console.error('Erro: FIRESTORE_EMULATOR_HOST está ativo. Passe --emulator explicitamente para auditar o emulador.');
  process.exit(1);
}

const isNonEmptyStr = (v, max = 128) => typeof v === 'string' && v.length >= 1 && v.length <= max;
const isStr = (v, max = 500) => typeof v === 'string' && v.length <= max;
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

function checkUser(docId, data) {
  const issues = [];
  const required = [
    'uid', 'username', 'first_name', 'last_name', 'full_name',
    'email', 'phone', 'role', 'status', 'created_at',
  ];
  for (const field of required) {
    if (!(field in data)) issues.push(`missing:${field}`);
  }
  if (!('id' in data)) issues.push('legacy_missing:id (compatível com update, recomendado preencher)');
  else if (data.id !== data.uid) issues.push('mismatch:id!=uid');
  if (data.uid !== docId) issues.push('mismatch:uid!=docId');
  if (typeof data.username !== 'string' || !/^[a-z0-9_]{3,24}$/.test(data.username)) {
    issues.push('invalid:username');
  }
  if (!ALLOWED_ROLES.has(data.role)) issues.push('invalid:role');
  if (!ALLOWED_USER_STATUS.has(data.status)) issues.push('invalid:status');
  if (!isStr(data.created_at, 40)) issues.push('invalid:created_at');
  if (typeof data.phone !== 'string' || (data.phone.length > 0 && (data.phone.length < 10 || data.phone.length > 20))) {
    issues.push('invalid:phone');
  }
  return issues;
}

function checkReadingProgress(_docId, data) {
  const issues = [];
  const required = [
    'id', 'user_id', 'series_id', 'chapter_id', 'page',
    'total_pages', 'percentage', 'completed', 'last_read_at',
  ];
  for (const field of required) {
    if (!(field in data)) issues.push(`missing:${field}`);
  }
  if (!isNonEmptyStr(data.id, 128)) issues.push('invalid:id');
  if (!isNonEmptyStr(data.user_id, 128)) issues.push('invalid:user_id');
  if (!isNonEmptyStr(data.series_id, 128)) issues.push('invalid:series_id');
  if (!isNonEmptyStr(data.chapter_id, 128)) issues.push('invalid:chapter_id');
  if (!isNum(data.page) || data.page < 1) issues.push('invalid:page');
  if (!isNum(data.total_pages) || data.total_pages < 0) issues.push('invalid:total_pages');
  if (!isNum(data.percentage) || data.percentage < 0 || data.percentage > 100) issues.push('invalid:percentage');
  if ('scroll_position' in data && data.scroll_position !== null) {
    if (!isNum(data.scroll_position) || data.scroll_position < 0 || data.scroll_position > 1) {
      issues.push('invalid:scroll_position');
    }
  }
  if ('reading_mode' in data && data.reading_mode !== null && !ALLOWED_READING_MODES.has(data.reading_mode)) {
    issues.push('invalid:reading_mode');
  }
  if (typeof data.completed !== 'boolean') issues.push('invalid:completed');
  if (!isStr(data.last_read_at, 40)) issues.push('invalid:last_read_at');
  return issues;
}

function checkBookmark(_docId, data) {
  const issues = [];
  const required = ['id', 'user_id', 'series_id', 'chapter_id', 'chapter_number', 'page_number', 'created_at'];
  for (const field of required) {
    if (!(field in data)) issues.push(`missing:${field}`);
  }
  if (!isStr(data.id, 128)) issues.push('invalid:id');
  if (!isNonEmptyStr(data.user_id, 128)) issues.push('invalid:user_id');
  if (!isStr(data.series_id, 128)) issues.push('invalid:series_id');
  if (!isStr(data.chapter_id, 128)) issues.push('invalid:chapter_id');
  if (!isNum(data.page_number) || data.page_number < 1) issues.push('invalid:page_number');
  return issues;
}

function checkPageNote(_docId, data) {
  const issues = [];
  const required = ['id', 'user_id', 'series_id', 'chapter_id', 'page_number', 'text', 'created_at', 'updated_at'];
  for (const field of required) {
    if (!(field in data)) issues.push(`missing:${field}`);
  }
  if (!isStr(data.id, 128)) issues.push('invalid:id');
  if (!isNonEmptyStr(data.user_id, 128)) issues.push('invalid:user_id');
  if (!isNum(data.page_number) || data.page_number < 1) issues.push('invalid:page_number');
  if (!isNonEmptyStr(data.text, 1200)) issues.push('invalid:text');
  return issues;
}

function checkCollection(_docId, data) {
  const issues = [];
  const required = ['id', 'user_id', 'name', 'items', 'is_public', 'created_at'];
  for (const field of required) {
    if (!(field in data)) issues.push(`missing:${field}`);
  }
  if (!isStr(data.id, 128)) issues.push('invalid:id');
  if (!isNonEmptyStr(data.user_id, 128)) issues.push('invalid:user_id');
  if (!isNonEmptyStr(data.name, 80)) issues.push('invalid:name');
  if (!Array.isArray(data.items) || data.items.length > 200) issues.push('invalid:items');
  if (typeof data.is_public !== 'boolean') issues.push('invalid:is_public');
  if (!isStr(data.created_at, 40)) issues.push('invalid:created_at');
  return issues;
}

function checkComment(docId, data) {
  const issues = [];
  const required = ['id', 'series_id', 'user_id', 'username', 'content', 'is_spoiler', 'status', 'created_at'];
  for (const field of required) {
    if (!(field in data)) issues.push(`missing:${field}`);
  }
  if (data.id !== docId) issues.push('mismatch:id!=docId');
  if (!('parent_comment_id' in data)) issues.push('legacy_missing:parent_comment_id');
  if (!ALLOWED_COMMENT_STATUS.has(data.status)) issues.push('invalid:status');
  if (data.status === 'DELETED' && data.content !== '[Comentário removido]') {
    issues.push('deleted_retains_original_content');
  }
  if (!isStr(data.created_at, 40)) issues.push('invalid:created_at');
  return issues;
}

const CHECKS = [
  ['users', checkUser],
  ['readingProgress', checkReadingProgress],
  ['bookmarks', checkBookmark],
  ['pageNotes', checkPageNote],
  ['collections', checkCollection],
  ['comments', checkComment],
];

async function main() {
  let initializeApp;
  let getFirestore;
  try {
    ({ initializeApp } = await import('firebase-admin/app'));
    ({ getFirestore } = await import('firebase-admin/firestore'));
  } catch {
    console.error('Pacote "firebase-admin" não encontrado. Execute em ambiente confiável com firebase-admin instalado.');
    process.exit(1);
  }

  const app = initializeApp({ projectId: EXPECTED_PROJECT_ID });
  const db = getFirestore(app);

  const report = {
    projectId: EXPECTED_PROJECT_ID,
    mode: isEmulator ? 'EMULATOR_READ_ONLY' : 'PRODUCTION_READ_ONLY',
    scannedAt: new Date().toISOString(),
    limitPerCollection: MAX_DOCS_PER_COLLECTION,
    collections: {},
    totalIssues: 0,
  };

  for (const [colName, checker] of CHECKS) {
    const snap = await db.collection(colName).limit(MAX_DOCS_PER_COLLECTION).get();
    const findings = [];
    for (const docSnap of snap.docs) {
      const issues = checker(docSnap.id, docSnap.data());
      if (issues.length > 0) {
        findings.push({ docId: docSnap.id, issues });
      }
    }
    report.collections[colName] = {
      scanned: snap.size,
      incompatibleCount: findings.length,
      truncated: snap.size >= MAX_DOCS_PER_COLLECTION,
      findings: findings.slice(0, 50),
    };
    report.totalIssues += findings.length;
  }

  console.log(JSON.stringify(report, null, 2));
  if (report.totalIssues > 0) {
    process.exitCode = 2;
  }
}

main().catch((err) => {
  console.error('Falha na auditoria somente-leitura:', err instanceof Error ? err.message : err);
  process.exit(1);
});
