import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking } from 'react-native';
import { pick } from '@react-native-documents/picker';
import { getSessionVersion } from '../../../utils/api/session';
import { ApiError } from '../../../utils/api/request';
import { pickWasCancelled } from '../../../utils/documents/pickDocument';
import { mimeFromName } from '../../../utils/documents/fileUtils';
import {
  degreeFormErrors,
  degreeInput,
  DegreeForm,
  emptyDegreeForm,
  validateDegreeConsent,
} from '../../../utils/documents/degreeForm';
import { useForegroundRefresh } from '../../dashboard/shared/hooks/useForegroundRefresh';
import {
  DegreeInstitutions,
  DegreeStatus,
  getDegreeInstitutions,
  getDegreeStatus,
  submitDegreeCheck,
} from '../apis/degreeVerificationApi';

function message(error: unknown) {
  return error instanceof Error
    ? error.message
    : 'Unable to check degree verification. Please retry.';
}

export function useDegreeVerification() {
  const [status, setStatus] = useState<DegreeStatus>();
  const [institutions, setInstitutions] = useState<DegreeInstitutions>();
  const [form, setForm] = useState(emptyDegreeForm);
  const [file, setFile] = useState<{
    file: Blob;
    name: string;
    mime: string;
  }>();
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<keyof DegreeForm, string>>
  >({});
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const mounted = useRef(true);
  const version = useRef(getSessionVersion()).current;
  const active = useCallback(
    () => mounted.current && version === getSessionVersion(),
    [version],
  );
  const working = useRef(false);
  const refreshing = useRef<Promise<boolean> | undefined>(undefined);

  const refresh = useCallback((): Promise<boolean> => {
    if (!active()) return Promise.resolve(false);
    if (refreshing.current) return refreshing.current;
    const request = (async () => {
      setLoading(true);
      try {
        const latest = await getDegreeStatus();
        if (!active()) return false;
        setStatus(latest);
        if (latest.available && latest.canStart) {
          const list = await getDegreeInstitutions();
          if (!active()) return false;
          setInstitutions(list);
        }
        setNeedsRefresh(false);
        return true;
      } catch (problem) {
        if (active()) {
          setNeedsRefresh(true);
          setError(message(problem));
        }
        return false;
      } finally {
        refreshing.current = undefined;
        if (active()) setLoading(false);
      }
    })();
    refreshing.current = request;
    return request;
  }, [active]);

  useEffect(() => {
    mounted.current = true;
    refresh();
    return () => {
      mounted.current = false;
    };
  }, [refresh]);
  useForegroundRefresh(
    () => {
      if (!working.current) refresh();
    },
    true,
    0,
  );

  function change(field: keyof DegreeForm, value: string) {
    setForm(current => ({ ...current, [field]: value }));
    setFieldErrors(current => ({ ...current, [field]: undefined }));
    setError('');
    if (field === 'institutionId') {
      setFile(undefined);
      setConsent(false);
    }
  }

  async function openConsentForm() {
    const university = institutions?.institutions.find(
      item => item.id === Number(form.institutionId),
    );
    const url =
      university?.consentFormUrl || institutions?.standardConsentFormUrl;
    try {
      if (!university || !url || new URL(url).protocol !== 'https:')
        throw new Error('Choose a university with an available consent form.');
      await Linking.openURL(url);
    } catch (problem) {
      if (active()) setError(message(problem));
    }
  }

  async function chooseFile() {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    setError('');
    try {
      const [picked] = await pick();
      if (!active()) return;
      if (picked.error) throw new Error(picked.error);
      const name = picked.name || 'Signed consent form';
      const mime =
        !picked.type || picked.type === 'application/octet-stream'
          ? mimeFromName(name)
          : picked.type;
      if (picked.size !== null) validateDegreeConsent(mime, picked.size);
      const response = await fetch(picked.uri);
      if (!response.ok)
        throw new Error('Unable to read the selected consent form.');
      const blob = await response.blob();
      validateDegreeConsent(mime, blob.size);
      if (active()) {
        setFile({ file: blob, name, mime });
        setConsent(false);
      }
    } catch (problem) {
      if (active() && !pickWasCancelled(problem)) setError(message(problem));
    } finally {
      working.current = false;
      if (active()) setBusy(false);
    }
  }

  async function submit() {
    if (working.current || loading || needsRefresh || !status?.canStart) return;
    const errors = degreeFormErrors(
      form,
      institutions?.institutions.map(item => item.id) || [],
      !status.identity,
    );
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;
    if (!file || !consent) {
      setError(
        'Upload your signed consent form and confirm your permission first.',
      );
      return;
    }
    working.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    // A lost response might still have created a paid provider enquiry.
    setNeedsRefresh(true);
    try {
      const check = await submitDegreeCheck(
        degreeInput(form, !status.identity),
        file.file,
        file.mime,
      );
      if (!active()) return;
      setStatus({ ...status, canStart: false, degreeCheck: check });
      setNotice(
        'Your degree check was submitted. The university result will appear here.',
      );
      setFile(undefined);
      setConsent(false);
    } catch (problem) {
      if (active()) {
        setError(message(problem));
        if (problem instanceof ApiError && problem.fieldErrors) {
          const serverErrors: Partial<Record<keyof DegreeForm, string>> = {};
          for (const field of Object.keys(
            emptyDegreeForm,
          ) as (keyof DegreeForm)[]) {
            if (problem.fieldErrors[field])
              serverErrors[field] = problem.fieldErrors[field].join('\n');
          }
          setFieldErrors(serverErrors);
        }
      }
    } finally {
      // Read after every attempt; never automatically repeat the submission.
      if (active()) await refresh();
      working.current = false;
      if (active()) setBusy(false);
    }
  }

  return {
    status,
    institutions,
    form,
    file,
    consent,
    setConsent,
    loading,
    busy,
    error,
    notice,
    fieldErrors,
    needsRefresh,
    change,
    openConsentForm,
    chooseFile,
    submit,
    refresh: () => {
      setError('');
      return refresh();
    },
  };
}
