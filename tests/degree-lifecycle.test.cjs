require('./register.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
let harness;
const load = Module._load;
Module._load = function(request, parent, isMain) {
  if (parent?.filename.endsWith('useDegreeVerification.ts')) {
    if (request === 'react') return {
      useState: value => harness.useState(value), useRef: value => harness.useRef(value),
      useEffect: (fn, deps) => harness.useEffect(fn, deps),
      useCallback: fn => { harness.cursor++; return fn; },
    };
    if (request === 'react-native') return { Linking: { openURL: async url => harness.urls.push(url) } };
    if (request === '@react-native-documents/picker') return { pick: async () => [{ name: 'signed.pdf', type: 'application/pdf', size: 10, uri: 'file://consent' }] };
    if (request.endsWith('/pickDocument')) return { pickWasCancelled: () => false };
    if (request.endsWith('/request')) return { ApiError: Error };
    if (request.endsWith('/session')) return { getSessionVersion: () => harness.version };
    if (request.endsWith('/useForegroundRefresh')) return { useForegroundRefresh: fn => { harness.foreground = fn; } };
    if (request.endsWith('/degreeVerificationApi')) return {
      getDegreeStatus: () => harness.readStatus(),
      getDegreeInstitutions: async () => { harness.institutionReads++; return { institutions: [{ id: 4, name: 'University', consentFormUrl: null }], standardConsentFormUrl: 'https://university.example/consent.pdf' }; },
      submitDegreeCheck: (...args) => { harness.submissions.push(args); return harness.submit(); },
    };
  }
  return load.call(this, request, parent, isMain);
};
const { useDegreeVerification } = require('../feature/degreeVerification/hooks/useDegreeVerification');
Module._load = load;
const ready = { available: true, canStart: true, identity: { firstNames: 'Alex', lastName: 'Teacher', dateOfBirth: '1990-04-21' }, degreeCheck: null };
const originalFetch = global.fetch;
function mount(overrides = {}) {
  const h = {
    slots: [], effects: [], cleanups: [], cursor: 0, dirty: false, version: 1,
    institutionReads: 0, submissions: [], urls: [], status: ready,
    async readStatus() { return this.status; },
    async submit() { this.status = { ...ready, canStart: false, degreeCheck: { state: 'IN_PROGRESS' } }; return this.status.degreeCheck; },
    ...overrides,
    useState(value) {
      const index = this.cursor++;
      if (!this.slots[index]) this.slots[index] = { value };
      return [this.slots[index].value, next => { this.slots[index].value = typeof next === 'function' ? next(this.slots[index].value) : next; this.dirty = true; }];
    },
    useRef(value) { const index = this.cursor++; return this.slots[index] ||= { current: value }; },
    useEffect(fn, deps) {
      const index = this.cursor++;
      // This hook's only effect depends on its stable session callback.
      if (!this.slots[index]) { this.slots[index] = deps; this.effects.push(() => { this.cleanups.push(fn()); }); }
    },
    render() { harness = this; this.cursor = 0; this.dirty = false; this.value = useDegreeVerification(); this.effects.splice(0).forEach(fn => fn()); },
    async flush() { for (let i = 0; i < 15; i++) { await Promise.resolve(); if (this.dirty) this.render(); } },
    async fill() {
      for (const [key, value] of Object.entries({ institutionId: '4', courseName: 'Maths', qualificationType: 'BSc', classification: '2:1', yearOfAward: '2020' })) this.value.change(key, value);
      await this.flush();
      global.fetch = async () => ({ ok: true, blob: async () => new Blob(['signed pdf']) });
      await this.value.chooseFile();
      await this.flush();
      this.value.setConsent(true);
      await this.flush();
    },
    unmount() { this.cleanups.forEach(fn => fn?.()); },
  };
  h.render();
  return h;
}
test.afterEach(() => { harness?.unmount(); global.fetch = originalFetch; });

test('disabled degree verification never loads universities or starts an enquiry', async () => {
  const h = mount({ status: { ...ready, available: false, canStart: false } });
  await h.flush();
  await h.value.submit();
  assert.equal(h.value.status.available, false);
  assert.equal(h.institutionReads, 0);
  assert.equal(h.submissions.length, 0);
});

test('consent and a signed file are required, then double taps submit only one enquiry', async () => {
  const h = mount();
  await h.flush();
  await h.value.submit();
  assert.equal(h.submissions.length, 0);
  await h.fill();
  await Promise.all([h.value.submit(), h.value.submit()]);
  await h.flush();
  assert.equal(h.submissions.length, 1);
  assert.equal(h.submissions[0][0].firstNames, undefined);
  assert.equal(h.value.status.degreeCheck.state, 'IN_PROGRESS');
  assert.equal(h.value.file, undefined);
  assert.equal(h.value.status.canStart, false);
});

test('a lost submission response reconciles in-progress state and cannot be replayed', async () => {
  const h = mount({ async submit() { this.status = { ...ready, canStart: false, degreeCheck: { state: 'IN_PROGRESS' } }; throw new Error('Timed out'); } });
  await h.flush();
  await h.fill();
  await h.value.submit();
  await h.flush();
  assert.equal(h.value.status.degreeCheck.state, 'IN_PROGRESS');
  await h.value.submit();
  assert.equal(h.submissions.length, 1);
  assert.equal(h.value.form.courseName, 'Maths');
});

test('failed reconciliation blocks repeat submission until a successful status read', async () => {
  const h = mount({ async submit() { this.readStatus = async () => { throw new Error('Offline'); }; throw new Error('Timed out'); } });
  await h.flush();
  await h.fill();
  await h.value.submit();
  await h.flush();
  assert.equal(h.value.needsRefresh, true);
  await h.value.submit();
  assert.equal(h.submissions.length, 1);
  h.readStatus = async () => ({ ...ready, canStart: false, degreeCheck: { state: 'IN_PROGRESS' } });
  await h.value.refresh();
  await h.flush();
  assert.equal(h.value.needsRefresh, false);
  assert.equal(h.value.status.degreeCheck.state, 'IN_PROGRESS');
});
