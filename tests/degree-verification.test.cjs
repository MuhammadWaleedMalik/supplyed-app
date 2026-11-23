require('./register.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const { degreeFormErrors, degreeInput, emptyDegreeForm, validateDegreeConsent } = require('../utils/documents/degreeForm');

const validForm = {
  ...emptyDegreeForm, institutionId: '4', courseName: ' Mathematics ',
  qualificationType: 'BSc Hons', classification: '2:1', yearOfAward: '2020',
  firstNames: 'Unverified override', lastName: 'Override', dateOfBirth: '1990-04-21',
};

test('degree validation accepts listed universities, enforces field lengths and rejects future award years', () => {
  assert.deepEqual(degreeFormErrors(validForm, [4], false, 2026), {});
  const errors = degreeFormErrors({ ...validForm, institutionId: '9', yearOfAward: '2027', courseName: 'x'.repeat(121) }, [4], false, 2026);
  assert.ok(errors.institutionId);
  assert.ok(errors.yearOfAward);
  assert.ok(errors.courseName);
  assert.ok(degreeFormErrors({ ...validForm, yearOfAward: '1939' }, [4], false, 2026).yearOfAward);
});

test('verified identity cannot be overwritten by form fields; test-only identity dates must be real', () => {
  const input = degreeInput(validForm, false);
  assert.equal(input.courseName, 'Mathematics');
  assert.equal(input.institutionId, 4);
  assert.equal('firstNames' in input, false);
  assert.equal('lastName' in input, false);
  assert.equal('dateOfBirth' in input, false);
  assert.equal('lastNameAtStudy' in input, false);
  assert.ok(degreeFormErrors({ ...validForm, dateOfBirth: '2001-02-29' }, [4], true).dateOfBirth);
  assert.equal(degreeFormErrors({ ...validForm, dateOfBirth: '2000-02-29' }, [4], true).dateOfBirth, undefined);
  assert.equal(degreeInput(validForm, true).firstNames, 'Unverified override');
});

test('degree consent permits only PDF/JPEG/PNG/TIFF up to 5 MiB', () => {
  for (const mime of ['application/pdf', 'image/jpeg', 'image/png', 'image/tiff']) {
    assert.doesNotThrow(() => validateDegreeConsent(mime, 5 * 1024 * 1024));
  }
  for (const size of [0, -1, NaN, 0.5, 5 * 1024 * 1024 + 1]) assert.throws(() => validateDegreeConsent('application/pdf', size));
  assert.throws(() => validateDegreeConsent('image/webp', 100));
});

let version = 1;
let calls;
let upload;
let post;
const originalLoad = Module._load;
Module._load = function(request, parent, isMain) {
  if (parent?.filename.endsWith('degreeVerificationApi.ts')) {
    if (request.endsWith('/request')) return { protectedRequest: async (path, method = 'GET', body) => {
      calls.push({ path, method, body });
      if (path.endsWith('consent-upload-url')) return { fileKey: 'fresh-' + calls.length, url: 'https://storage.example/consent', requiredHeaders: { 'Content-Type': 'application/pdf', 'If-None-Match': '*' } };
      return post(body);
    } };
    if (request.endsWith('/session')) return { getSessionVersion: () => version };
    if (request.endsWith('/upload')) return {
      assertUploadSession: expected => { if (expected !== version) throw new Error('session changed'); },
      uploadFile: (...args) => upload(...args),
    };
  }
  return originalLoad.call(this, request, parent, isMain);
};
const { submitDegreeCheck } = require('../feature/degreeVerification/apis/degreeVerificationApi');
Module._load = originalLoad;
const file = new Blob(['signed consent'], { type: 'application/pdf' });

test('degree submission uploads bytes and signed headers before sending only the documented input', async () => {
  calls = [];
  upload = async (url, bytes, headers, session) => {
    assert.equal(url, 'https://storage.example/consent');
    assert.equal(bytes, file);
    assert.deepEqual(headers, { 'Content-Type': 'application/pdf', 'If-None-Match': '*' });
    assert.equal(session, version);
    assert.equal(calls.length, 1);
  };
  post = body => ({ state: 'IN_PROGRESS', consent: body.consentFileKey });
  const input = degreeInput(validForm, false);
  const result = await submitDegreeCheck(input, file, 'application/pdf');
  assert.equal(result.state, 'IN_PROGRESS');
  assert.deepEqual(calls[0].body, { contentType: 'application/pdf', sizeBytes: file.size });
  assert.deepEqual(calls[1].body, { ...input, consentFileKey: 'fresh-1' });
  assert.equal(calls.length, 2);
});

test('failed upload and changed account never submit a degree enquiry', async () => {
  calls = [];
  upload = async () => { throw new Error('upload failed'); };
  await assert.rejects(submitDegreeCheck(degreeInput(validForm, false), file, 'application/pdf'), /upload failed/);
  assert.equal(calls.length, 1);
  calls = [];
  upload = async () => { version++; };
  await assert.rejects(submitDegreeCheck(degreeInput(validForm, false), file, 'application/pdf'), /session changed/);
  assert.equal(calls.length, 1);
});

test('ambiguous provider failures are never automatically resubmitted', async () => {
  calls = [];
  upload = async () => {};
  post = () => { throw new Error('request timed out'); };
  await assert.rejects(submitDegreeCheck(degreeInput(validForm, false), file, 'application/pdf'), /timed out/);
  assert.equal(calls.filter(call => call.path === '/degree-checks/me').length, 1);
  assert.equal(calls.length, 2);
});
