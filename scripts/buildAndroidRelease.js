const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
if (!fs.existsSync(path.join(root, 'android/upload-signing.properties'))) {
  console.error('Missing android/upload-signing.properties. Restore your private upload key and signing configuration before building.');
  process.exit(1);
}

function run(command, args, cwd) {
  const result = spawnSync(command, args, {
    cwd,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (result.error) console.error(result.error.message);
  if (result.status !== 0) process.exit(result.status || 1);
}

run(process.execPath, ['scripts/syncEnv.js', '--release'], root);
run(process.platform === 'win32' ? 'gradlew.bat' : './gradlew', [
  'bundleRelease',
  ...process.argv.slice(2),
], path.join(root, 'android'));

const output = path.join(root, 'releases');
fs.mkdirSync(output, { recursive: true });
const bundle = path.join(output, 'supplyed-play-release.aab');
fs.copyFileSync(path.join(root, 'android/app/build/outputs/bundle/release/app-release.aab'), bundle);
console.log(`\nUpload this signed bundle to Google Play Console: ${bundle}`);
