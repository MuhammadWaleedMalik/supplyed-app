import type { DegreeInput } from '../../feature/degreeVerification/apis/degreeVerificationApi';

export const degreeConsentTypes = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/tiff',
];
export const degreeConsentMaxBytes = 5 * 1024 * 1024;

export const emptyDegreeForm = {
  institutionId: '',
  courseName: '',
  qualificationType: '',
  classification: '',
  yearOfAward: '',
  lastNameAtStudy: '',
  firstNames: '',
  lastName: '',
  dateOfBirth: '',
};
export type DegreeForm = typeof emptyDegreeForm;

export function degreeFormErrors(
  form: DegreeForm,
  institutions: number[],
  needsIdentity: boolean,
  currentYear = new Date().getFullYear(),
) {
  const errors: Partial<Record<keyof DegreeForm, string>> = {};
  if (!institutions.includes(Number(form.institutionId)))
    errors.institutionId = 'Choose a university from the list.';
  for (const [field, limit] of [
    ['courseName', 120],
    ['qualificationType', 60],
    ['classification', 60],
  ] as const) {
    if (!form[field].trim() || form[field].trim().length > limit)
      errors[field] = `Enter between 1 and ${limit} characters.`;
  }
  if (form.lastNameAtStudy.trim().length > 60)
    errors.lastNameAtStudy = 'Use 60 characters or fewer.';
  const year = Number(form.yearOfAward);
  if (!/^\d{4}$/.test(form.yearOfAward) || year < 1940 || year > currentYear)
    errors.yearOfAward = `Enter a year from 1940 to ${currentYear}.`;
  if (needsIdentity) {
    if (!form.firstNames.trim() || form.firstNames.trim().length > 120)
      errors.firstNames = 'Enter your first names, up to 120 characters.';
    if (!form.lastName.trim() || form.lastName.trim().length > 60)
      errors.lastName = 'Enter your surname, up to 60 characters.';
    const date = new Date(form.dateOfBirth + 'T00:00:00Z');
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(form.dateOfBirth) ||
      !Number.isFinite(date.getTime()) ||
      date.toISOString().slice(0, 10) !== form.dateOfBirth ||
      date.getTime() >= Date.now()
    ) {
      errors.dateOfBirth = 'Enter a valid past date as YYYY-MM-DD.';
    }
  }
  return errors;
}

export function degreeInput(
  form: DegreeForm,
  needsIdentity: boolean,
): DegreeInput {
  return {
    institutionId: Number(form.institutionId),
    courseName: form.courseName.trim(),
    qualificationType: form.qualificationType.trim(),
    classification: form.classification.trim(),
    yearOfAward: Number(form.yearOfAward),
    ...(form.lastNameAtStudy.trim()
      ? { lastNameAtStudy: form.lastNameAtStudy.trim() }
      : {}),
    ...(needsIdentity
      ? {
          firstNames: form.firstNames.trim(),
          lastName: form.lastName.trim(),
          dateOfBirth: form.dateOfBirth,
        }
      : {}),
  };
}

export function validateDegreeConsent(mime: string, size: number) {
  if (!degreeConsentTypes.includes(mime))
    throw new Error('Choose a PDF, JPEG, PNG or TIFF consent form.');
  if (!Number.isInteger(size) || size < 1 || size > degreeConsentMaxBytes)
    throw new Error('Choose a non-empty consent form no larger than 5 MB.');
}
