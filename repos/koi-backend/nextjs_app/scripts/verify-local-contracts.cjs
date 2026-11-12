const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const scripts = [
  'test-avatar-controller.cjs', 'test-avatar-emotion-matrix.cjs', 'test-avatar-session.cjs', 'test-avatar-host.cjs',
  'test-chat-contract.cjs', 'test-conversation-recovery.cjs', 'test-crypto-roundtrip.cjs',
  'test-exercise-director.cjs', 'test-flow4.cjs', 'test-microphone.cjs', 'test-speech.cjs', 'test-speech-turn.cjs', 'test-v11-fixture.cjs',
  'validate-web05-contract.cjs', 'validate-web2-contract.cjs', 'validate-web3-contract.cjs',
];
const results = scripts.map(script => {
  const guard = script === 'test-chat-contract.cjs' ? './test/local-network-only.cjs' : './test/no-network.cjs';
  const result = spawnSync(process.execPath, ['--require', guard, `scripts/${script}`], { encoding: 'utf8', timeout: 60000 });
  return { script, exitCode: result.status, passed: result.status === 0, output: `${result.stdout ?? ''}${result.stderr ?? ''}`, ...(result.error ? { error: result.error.message } : {}) };
});
const report = { scope: 'Deterministic local scripts. Chat HTTP fixture permits loopback only; other scripts disable every socket. No deployed inference.', passed: results.every(result => result.passed), results };
fs.mkdirSync('artifacts/zero-credit', { recursive: true });
fs.writeFileSync(path.resolve('artifacts/zero-credit/contracts.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify({ passed: report.passed, results: results.map(({ script, passed }) => ({ script, passed })) }, null, 2));
if (!report.passed) process.exitCode = 1;
