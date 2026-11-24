const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

function syncConfig(t, apiUrl, args) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'supplyed-release-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const folder of ['scripts', 'constants', 'ios/supplyed']) {
    fs.mkdirSync(path.join(root, folder), { recursive: true });
  }
  fs.copyFileSync(
    path.join(__dirname, '../scripts/syncEnv.js'),
    path.join(root, 'scripts/syncEnv.js'),
  );
  fs.writeFileSync(
    path.join(root, '.env'),
    `API_BASE_URL_ANDROID=${apiUrl}\nAPI_BASE_URL_IOS=${apiUrl}\n`,
  );
  fs.writeFileSync(path.join(root, 'constants/env.ts'), 'original settings');
  fs.writeFileSync(
    path.join(root, 'ios/supplyed/Info.plist'),
    '<!-- GOOGLE_URL_SCHEME_START --><!-- GOOGLE_URL_SCHEME_END -->',
  );
  const result = spawnSync(
    process.execPath,
    [path.join(root, 'scripts/syncEnv.js'), ...args],
    { env: {}, encoding: 'utf8' },
  );
  return {
    ...result,
    settings: fs.readFileSync(path.join(root, 'constants/env.ts'), 'utf8'),
  };
}

test('production builds reject the current development API without changing settings', t => {
  const result = syncConfig(t, 'https://api.dev.supplyed.co.uk/api', ['--release']);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /points to a development server/);
  assert.equal(result.settings, 'original settings');
});

test('production builds also reject staging and test hosts', t => {
  for (const host of ['staging.supplyed.example', 'api-test.supplyed.example']) {
    const result = syncConfig(t, `https://${host}/api`, ['--release']);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /points to a development server/);
  }
});

test('internal test builds explicitly allow the development HTTPS API', t => {
  const result = syncConfig(t, 'https://api.dev.supplyed.co.uk/api', [
    '--release',
    '--internal-test',
  ]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.settings, /https:\/\/api\.dev\.supplyed\.co\.uk\/api/);
});

test('internal test builds still reject unencrypted API traffic', t => {
  const result = syncConfig(t, 'http://api.dev.supplyed.co.uk/api', [
    '--release',
    '--internal-test',
  ]);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /must use HTTPS/);
  assert.equal(result.settings, 'original settings');
});

test('a production HTTPS API replaces the previous generated configuration', t => {
  const result = syncConfig(t, 'https://api.supplyed.example/api', ['--release']);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.settings, /https:\/\/api\.supplyed\.example\/api/);
  assert.doesNotMatch(result.settings, /original settings/);
});

test('local development can still use the emulator HTTP API', t => {
  const result = syncConfig(t, 'http://10.0.2.2:3003/api', []);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.settings, /http:\/\/10\.0\.2\.2:3003\/api/);
});
