// Prepare replacement signing material locally. This never changes a Play account
// or overwrites an existing key. Google Play must approve the public reset
// certificate before it can accept bundles signed with this replacement key.
const fs = require('node:fs');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const config = path.join(root, 'android/upload-signing.properties');
const relativeKey = 'signing/supplyed-upload-reset-2026.keystore';
const key = path.join(root, 'android', relativeKey);
const certificate = path.join(root, 'android/signing/supplyed-upload-reset-certificate.pem');
const backup = path.join(root, 'releases/PRIVATE-supplyed-upload-reset-backup.zip');
for (const file of [config, key, certificate, backup]) {
  if (fs.existsSync(file)) throw new Error(`Signing material already exists; refusing to overwrite ${file}`);
}

fs.mkdirSync(path.dirname(key), { recursive: true, mode: 0o700 });
fs.mkdirSync(path.dirname(backup), { recursive: true });
const password = randomBytes(32).toString('base64url');
const alias = 'supplyed-upload-reset-2026';
const env = { ...process.env, SUPPLYED_UPLOAD_SETUP_PASSWORD: password };

function run(command, args) {
  const result = spawnSync(command, args, { cwd: root, env, encoding: 'utf8' });
  if (result.error || result.status !== 0) {
    // Never include command arguments, environment variables or credentials.
    throw new Error(`${command} failed while preparing signing material: ${result.error?.message || result.stderr}`);
  }
}

run('keytool', [
  '-genkeypair', '-keystore', key, '-storetype', 'JKS',
  '-storepass:env', 'SUPPLYED_UPLOAD_SETUP_PASSWORD',
  '-keypass:env', 'SUPPLYED_UPLOAD_SETUP_PASSWORD',
  '-alias', alias, '-keyalg', 'RSA', '-keysize', '3072', '-validity', '10000',
  '-dname', 'CN=SupplyEd Upload Replacement, O=SupplyEd', '-noprompt',
]);
fs.chmodSync(key, 0o600);
run('keytool', [
  '-exportcert', '-rfc', '-keystore', key,
  '-storepass:env', 'SUPPLYED_UPLOAD_SETUP_PASSWORD',
  '-alias', alias, '-file', certificate,
]);
fs.writeFileSync(config, [
  `storeFile=${relativeKey}`,
  `storePassword=${password}`,
  `keyAlias=${alias}`,
  `keyPassword=${password}`,
  '',
].join('\n'), { flag: 'wx', mode: 0o600 });

// The backup is private; only the separate PEM certificate is for Play Console.
run('zip', ['-q', backup,
  path.relative(root, config), path.relative(root, key), path.relative(root, certificate),
]);
fs.chmodSync(backup, 0o600);
console.log('Replacement upload signing configuration prepared locally.');
console.log(`Public upload-key reset certificate: ${certificate}`);
console.log(`Private signing backup: ${backup}`);
console.log('Google Play must approve the upload-key reset before accepting the new AAB.');
