require('./register.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const { userFacingError } = require('../utils/api/userFacingError');
const slice = require('../feature/dashboard/shared/store/paymentSetupSlice');

let version = 1;
let state = slice.default(undefined, { type: 'init' });
let calls = [];
let reply;
class ApiError extends Error {
  constructor(message, status, code = '') {
    super(userFacingError(message, status, code));
    this.status = status;
    this.code = code;
  }
}
const load = Module._load;
Module._load = function(request, parent, isMain) {
  if (parent?.filename.endsWith('/paymentsApi.ts') || parent?.filename.endsWith('/paymentReadinessApi.ts')) {
    if (request.endsWith('/store')) return { store: { dispatch(action) { state = slice.default(state, action); } } };
    if (request.endsWith('/session')) return { getSessionVersion: () => version };
    if (request.endsWith('/request')) return { ApiError, protectedRequest: async (path, method = 'GET', body) => {
      calls.push({ path, method, body });
      return reply(path, method, body);
    } };
  }
  return load.call(this, request, parent, isMain);
};
const payments = require('../feature/dashboard/shared/apis/paymentsApi');
const gate = require('../feature/dashboard/shared/apis/paymentReadinessApi');
Module._load = load;

function reset(fn) {
  version++;
  state = slice.default(undefined, { type: 'init' });
  calls = [];
  reply = fn;
}
function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

test('a school card allows posting even when automatic payments are off', async () => {
  reset((_path, method) => method === 'GET' ? { canEnableAutomaticPayments: true, automaticPaymentsEnabled: false } : { id: 'job' });
  assert.deepEqual(await gate.paymentProtectedRequest('school', '/jobs', 'POST', { title: 'Cover' }), { id: 'job' });
  assert.equal(state.school, 'ready');
  assert.equal(calls[1].method, 'POST');
  assert.deepEqual(calls[1].body, { title: 'Cover' });
  assert.equal(state.open, false);
});

test('unready school and connected-but-unready teacher cannot submit any mutation', async () => {
  for (const role of ['school', 'teacher']) {
    reset(() => role === 'school' ? { canEnableAutomaticPayments: false } : { connected: true, ready: false, chargesEnabled: true, payoutsEnabled: false });
    await assert.rejects(gate.paymentProtectedRequest(role, '/protected-action', 'POST'), error => {
      assert.equal(gate.paymentSetupRole(error), role);
      assert.match(error.message, /Stripe/);
      return true;
    });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].method, 'GET');
    assert.equal(state[role], 'required');
    assert.equal(state.open, false); // The form offers setup in place; it is never navigated away.
  }
});

test('an offline readiness check keeps the result unknown and does not send the business request', async () => {
  reset(() => { throw new ApiError('offline', 0); });
  await assert.rejects(gate.paymentProtectedRequest('teacher', '/applications', 'POST'), /Unable to check payment setup/);
  assert.equal(state.teacher, 'error');
  assert.equal(state.open, false);
  assert.equal(calls.length, 1);
});

test('both exact server payment errors invalidate previously ready status without replaying the action', async () => {
  for (const [role, code] of [['school', 'SCHOOL_CARD_REQUIRED'], ['teacher', 'TEACHER_PAYOUT_SETUP_REQUIRED']]) {
    reset((_path, method) => {
      if (method === 'GET') return role === 'school' ? { canEnableAutomaticPayments: true } : { ready: true };
      throw new ApiError('Payment setup required', 403, code);
    });
    await assert.rejects(gate.paymentProtectedRequest(role, '/protected-action', 'POST'), error => error.code === code);
    assert.equal(state[role], 'required');
    assert.equal(state.open, false); // The form offers setup in place; it is never navigated away.
    assert.equal(calls.length, 2);
  }
});

test('unrelated permission errors do not open payment setup', async () => {
  reset((_path, method) => {
    if (method === 'GET') return { ready: true };
    throw new ApiError('Documents missing', 403, 'INSTRUCTOR_DOCUMENTS_NOT_VERIFIED');
  });
  await assert.rejects(gate.paymentProtectedRequest('teacher', '/applications', 'POST'));
  assert.equal(state.open, false);
  assert.equal(gate.paymentSetupRole(new ApiError('x', 409, 'JOB_FILLED')), undefined);
});

test('simultaneous readiness loads share one request and do not reuse the prior account request', async () => {
  const old = deferred();
  reset(() => old.promise);
  const first = payments.getSchoolBilling();
  const second = payments.getSchoolBilling();
  assert.equal(first, second);
  assert.equal(calls.length, 1);
  version++;
  state = slice.default(undefined, { type: 'init' });
  reply = () => ({ canEnableAutomaticPayments: false });
  await payments.getSchoolBilling();
  old.resolve({ canEnableAutomaticPayments: true });
  await first;
  assert.equal(state.school, 'required');
});

test('a late billing read cannot undo a confirmed card removal', async () => {
  const old = deferred();
  reset((_path, method) => method === 'GET' ? old.promise : { canEnableAutomaticPayments: false });
  const read = payments.getSchoolBilling();
  await payments.removeSchoolPaymentMethod();
  old.resolve({ canEnableAutomaticPayments: true });
  await read;
  assert.equal(state.school, 'required');
});

test('account changes during preflight stop the mutation and setup prompt', async () => {
  const old = deferred();
  reset(() => old.promise);
  const attempt = gate.paymentProtectedRequest('teacher', '/applications', 'POST');
  version++;
  state = slice.default(undefined, { type: 'init' });
  old.resolve({ ready: false });
  await assert.rejects(attempt, /session changed/);
  assert.equal(calls.length, 1);
  assert.equal(state.open, false);
  assert.equal(state.teacher, 'unknown');
});
