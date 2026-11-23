import { store } from '../../../../store';
import { ApiError, protectedRequest } from '../../../../utils/api/request';
import { getSessionVersion } from '../../../../utils/api/session';
import { getPayoutAccount, getSchoolBilling } from './paymentsApi';
import { PaymentRole, setPaymentReadiness } from '../store/paymentSetupSlice';

export function paymentSetupRole(error: unknown): PaymentRole | undefined {
  if (!(error instanceof ApiError)) return;
  if (error.code === 'SCHOOL_CARD_REQUIRED') return 'school';
  if (error.code === 'TEACHER_PAYOUT_SETUP_REQUIRED') return 'teacher';
}

export async function loadPaymentReadiness(role: PaymentRole) {
  const result =
    role === 'school' ? await getSchoolBilling() : await getPayoutAccount();
  return 'canEnableAutomaticPayments' in result
    ? result.canEnableAutomaticPayments === true
    : result.ready === true;
}

export async function requirePaymentSetup(role: PaymentRole) {
  const version = getSessionVersion();
  let ready: boolean;
  try {
    ready = await loadPaymentReadiness(role);
  } catch {
    // This read failed before any business action was sent.
    throw new Error(
      'Unable to check payment setup. Please retry. Your form has been kept.',
    );
  }
  if (version !== getSessionVersion()) throw new Error('Your session changed.');
  if (ready) return;
  throw new ApiError(
    role === 'school'
      ? 'Connect a card with Stripe before posting jobs or inviting teachers.'
      : 'Finish your bank payout setup with Stripe before applying or accepting a job.',
    403,
    role === 'school'
      ? 'SCHOOL_CARD_REQUIRED'
      : 'TEACHER_PAYOUT_SETUP_REQUIRED',
  );
}

// Check only protected hiring actions. Browsing, chat and settings stay available.
export async function paymentProtectedRequest<T>(
  role: PaymentRole,
  path: string,
  method: string,
  body?: object,
) {
  const version = getSessionVersion();
  await requirePaymentSetup(role);
  if (version !== getSessionVersion()) throw new Error('Your session changed.');
  try {
    return await protectedRequest<T>(path, method, body);
  } catch (error) {
    const blockedRole = paymentSetupRole(error);
    if (blockedRole && version === getSessionVersion()) {
      store.dispatch(
        setPaymentReadiness({ role: blockedRole, status: 'required' }),
      );
    }
    throw error;
  }
}
