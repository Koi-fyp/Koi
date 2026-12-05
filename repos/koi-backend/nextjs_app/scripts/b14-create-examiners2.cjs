// B14 Part 15: restricted LOCAL operator CLI. Creates two more FICTIONAL examiner accounts on koi-companion-fyp:
//   psychologist2  koi-exam-psychologist2-examiner_2026@example.invalid  "Fictional Examiner Psychologist 2"
//                  (verified psychologist, own fictional practice + discoverable profile)
//   general2       koi-exam-general2-examiner_2026@example.invalid       "Fictional Examiner General 2" (registered general user)
// Passwords are generated here and only APPENDED to the private logins file. They are never printed, logged, put in argv/env,
// and the logins file is never read. Credentials (service account, cursor key) are loaded from files and never printed.
// Usage: node scripts/b14-create-examiners2.cjs            plan only, no cloud access
//        node scripts/b14-create-examiners2.cjs --apply    create (refuses if either Auth identity already exists)
// Inputs: KOI_SA_FILE (default E:\Koi\private\koi-service-account.json), KOI_CURSOR_KEY_FILE (default E:\Koi\private\cursor_key.txt),
//         KOI_DEMO_LOGINS_FILE (default E:\Koi\private\demo_logins.txt).
const fs = require('node:fs'), path = require('node:path'), { randomBytes } = require('node:crypto');
const { PROJECT } = require('./web5-provision-core.cjs');
const { seedVerification } = require('./platform-verify-psychologist.cjs');
const RUN = 'examiner_2026', TEST = process.argv.includes('--test-pair');
// --test-pair: the separate throwaway TEST-B14-* pair for the automated live e2e (same creation method).
const TAG = TEST ? 'b14_testpair' : 'b14_examiners2';
const IDS = TEST ? {
  psychologist2: { uid: 'koi_test_b14_psychologist', email: 'test-b14-psychologist@example.invalid', displayName: 'TEST-B14 Psychologist' },
  general2: { uid: 'koi_test_b14_general', email: 'test-b14-general@example.invalid', displayName: 'TEST-B14 General' },
} : {
  psychologist2: { uid: `koi_exam_${RUN}_psychologist2`, email: `koi-exam-psychologist2-${RUN}@example.invalid`, displayName: 'Fictional Examiner Psychologist 2' },
  general2: { uid: `koi_exam_${RUN}_general2`, email: `koi-exam-general2-${RUN}@example.invalid`, displayName: 'Fictional Examiner General 2' },
};
const password = () => randomBytes(18).toString('base64url'); // 24 chars

async function main() {
  const apply = process.argv.includes('--apply');
  if (!apply) { console.log(JSON.stringify({ plan_only: true, project: PROJECT, identities: IDS, cloud_writes: 0 }, null, 2)); return; }
  const saFile = process.env.KOI_SA_FILE || 'E:\\Koi\\private\\koi-service-account.json';
  const keyFile = process.env.KOI_CURSOR_KEY_FILE || 'E:\\Koi\\private\\cursor_key.txt';
  const loginsFile = process.env.KOI_DEMO_LOGINS_FILE || 'E:\\Koi\\private\\demo_logins.txt';
  const sa = JSON.parse(fs.readFileSync(saFile, 'utf8'));
  if (sa.project_id !== PROJECT) throw new Error('Service account is not for ' + PROJECT);
  const admin = require(require.resolve('firebase-admin', { paths: [path.resolve(__dirname, '..')] }));
  const app = admin.initializeApp({ credential: admin.credential.cert(sa), projectId: PROJECT }, 'koi-b14-examiners2');
  const auth = app.auth(), db = app.firestore();
  const { loadPlatform } = require('./web5-load-platform.cjs');
  const { CommunityService, firestoreStore } = loadPlatform();
  const store = firestoreStore(db), service = new CommunityService(store, fs.readFileSync(keyFile, 'utf8').trim());
  const serviceIdentity = sa.client_email;
  // Operator identity = the one recorded for the original fictional examiner run (not a secret).
  const run = (await db.collection('demo_provision_runs').doc(RUN).get()).data();
  if (!run || run.project !== PROJECT || !run.fictional || !run.actor_uid) throw new Error('Original fictional run manifest missing');
  const actorUid = run.actor_uid;
  for (const identity of Object.values(IDS)) for (const lookup of [() => auth.getUser(identity.uid), () => auth.getUserByEmail(identity.email)]) {
    try { await lookup(); throw new Error('Existing Auth identity refused: ' + identity.email); } catch (e) { if (e.code !== 'auth/user-not-found') throw e; }
  }
  const at = new Date().toISOString(), secrets = {};
  for (const [role, identity] of Object.entries(IDS)) {
    secrets[role] = password();
    await auth.createUser({ ...identity, password: secrets[role], emailVerified: false });
    // Append immediately so a later failure never loses a created account's password.
    // Label is deliberately NOT matched by care_role_probe.cjs (/psych|patient|general/), so the probe keeps using examiner_2026.
    const label = TEST ? (role === 'psychologist2' ? 'test-b14-pro' : 'test-b14-gen') : (role === 'psychologist2' ? 'examiner2-pro' : 'examiner2-gen');
    fs.appendFileSync(loginsFile, `\n${label}|${identity.email}|${secrets[role]}\n`, { encoding: 'utf8', mode: 0o600 });
  }
  // general2: registered general account (same shape as web5 provisioning).
  const g = IDS.general2.uid;
  await db.runTransaction(async tx => {
    const ref = db.collection('accounts').doc(g);
    if ((await tx.get(ref)).exists) throw new Error('Registration conflict');
    tx.create(ref, { uid: g, state: 'registered', general_access: true, registration_method: 'restricted_seeded_verification', registration_evidence_id: `fictional_${TAG}`, registered_at: at, authorization_revision: 1 });
    tx.create(db.collection('audit_events').doc(`exam_${TAG}_general2`), { actor_uid: actorUid, service_identity: serviceIdentity, subject_uid: g, operation: 'restricted_fictional_demo_registration', occurred_at: at });
  });
  // psychologist2: verified, own fictional practice and discoverable profile.
  const p = IDS.psychologist2.uid;
  for (const state of ['pending', 'verified']) await seedVerification({ store, uid: p, state, evidenceId: `fictional_${TAG}`, requestId: `${TAG}_${state}`, actorUid, serviceIdentity });
  const pro = { uid: p, authTime: Date.now() / 1000 };
  const org = await service.createOrganization(pro, { name: TEST ? 'TEST-B14 practice' : 'Fictional examiner practice 2' }, `${TAG}_org`);
  await service.profile(pro, org.id, { organization_id: org.id, display_name: IDS.psychologist2.displayName, bio: TEST ? 'TEST-B14 automated test account. Fictional; not for demos.' : 'Fictional examiner demonstration only. No real patient or clinical advice.', discoverable: true, accepting_new_patients: true, expected_revision: 0 }, `${TAG}_profile`);
  console.log(JSON.stringify({ project: PROJECT, created: Object.fromEntries(Object.entries(IDS).map(([r, i]) => [r, i.email])), organization_id: org.id, passwords: 'appended to the private logins file (not printed)' }, null, 2));
  await app.delete();
}
if (require.main === module) main().catch(e => { console.error('B14 examiner provisioning stopped:', String(e && e.message || e).replace(/[A-Za-z0-9_-]{30,}/g, '[omitted]')); process.exitCode = 1; });
