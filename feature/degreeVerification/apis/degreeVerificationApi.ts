import { protectedRequest } from '../../../utils/api/request';
import { getSessionVersion } from '../../../utils/api/session';
import { assertUploadSession, uploadFile } from '../../../utils/api/upload';
import { endpoints } from '../../../constants/endpoints';

export type VerifiedDegree = {
  institutionName: string;
  qualificationType: string | null;
  courseName: string | null;
  classification: string | null;
  yearOfAward: number | null;
};

export type DegreeIdentity = {
  firstNames: string;
  lastName: string;
  birthSurname: string | null;
  dateOfBirth: string;
};

export type DegreeCheck = {
  id: string;
  state: 'IN_PROGRESS' | 'VERIFIED' | 'NOT_VERIFIED';
  institutionName: string;
  qualificationType: string;
  courseName: string;
  classification: string;
  yearOfAward: number;
  dueDate: string | null;
  notes: string | null;
  degree: VerifiedDegree | null;
  createdAt: string;
};

export type DegreeStatus = {
  available: boolean;
  canStart: boolean;
  identity: DegreeIdentity | null;
  degreeCheck: DegreeCheck | null;
};

export type DegreeInstitutions = {
  institutions: { id: number; name: string; consentFormUrl: string | null }[];
  standardConsentFormUrl: string;
};

export type DegreeInput = {
  institutionId: number;
  qualificationType: string;
  courseName: string;
  classification: string;
  yearOfAward: number;
  lastNameAtStudy?: string;
  firstNames?: string;
  lastName?: string;
  dateOfBirth?: string;
};

export const getDegreeStatus = () =>
  protectedRequest<DegreeStatus>(endpoints.degreeCheck);
export const getDegreeInstitutions = () =>
  protectedRequest<DegreeInstitutions>(endpoints.degreeInstitutions);

export async function submitDegreeCheck(
  input: DegreeInput,
  file: Blob,
  contentType: string,
) {
  const version = getSessionVersion();
  // A rejected request can remove the old consent file. Upload afresh each time.
  const upload = await protectedRequest<{
    fileKey: string;
    url: string;
    requiredHeaders: Record<string, string>;
    expiresAt: string;
  }>(endpoints.degreeConsentUpload, 'POST', {
    contentType,
    sizeBytes: file.size,
  });
  assertUploadSession(version);
  await uploadFile(upload.url, file, upload.requiredHeaders, version);
  assertUploadSession(version);
  return protectedRequest<DegreeCheck>(endpoints.degreeCheck, 'POST', {
    ...input,
    consentFileKey: upload.fileKey,
  });
}
