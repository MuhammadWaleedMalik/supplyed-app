import { store } from '../../../../store';
import { getSessionVersion } from '../../../../utils/api/session';
import { PaymentRole, setPaymentReadiness } from '../store/paymentSetupSlice';
import { endpoints } from '../../../../constants/endpoints';
import { protectedRequest } from '../../../../utils/api/request';

export type PayoutAccount = {
  connected: boolean;
  ready: boolean;
  detailsSubmitted: boolean;
  chargesEnabled: boolean;
  payoutsEnabled: boolean;
  requirementsDue: string[];
  disabledReason: string | null;
};

export type StripeLink = {
  url: string;
  expiresAt: string | null;
};

export type PayoutSummary = {
  id: string;
  amountPence: number;
  method: string;
  status: string;
  arrivalDate: string | null;
};

export type PayoutBalance = {
  pendingPence: number;
  availablePence: number;
  instantAvailablePence: number;
  instantDestination: { id: string; label: string } | null;
  recentPayouts: PayoutSummary[];
};

export type SchoolBilling = {
  automaticPaymentsEnabled: boolean;
  canEnableAutomaticPayments: boolean;
  consentedAt: string | null;
  consentTermsVersion: string | null;
  currentPayment: {
    bookingId: string;
    jobTitle: string;
    failureCode: string | null;
    failureMessage: string | null;
    id: string;
    nextAttemptAt: string | null;
    paymentAttemptCount: number;
    status: string;
    totalAmountPence: number;
  } | null;
  lastSetupError: string | null;
  nextScheduledCollectionAt: string | null;
  paymentMethod: {
    label: string;
    last4: string;
    mandateStatus: string | null;
    type: string;
  } | null;
  setupStatus: 'NOT_STARTED' | 'PENDING' | 'READY' | 'FAILED';
  stripeSyncError: string | null;
  stripeSyncStatus: string;
};

export type SchoolBillingSession = {
  sessionId: string;
  url: string;
  expiresAt: number | string | null;
};

export type BookingTipCheckout = {
  tipId: string;
  sessionId: string;
  url: string;
  tipAmountPence: number;
  feeAmountPence: number;
  totalAmountPence: number;
};

export type BookingTipResult = {
  id: string;
  status:
    | 'PENDING'
    | 'PROCESSING'
    | 'PAID'
    | 'FAILED'
    | 'CANCELLED'
    | 'REFUNDED';
  tipAmountPence: number;
  totalAmountPence: number;
};

// Share status reads between the dashboard, setup card and action checks.
const statusAttempts = { school: 0, teacher: 0 };
const statusReads = new Map<
  PaymentRole,
  { version: number; request: Promise<SchoolBilling | PayoutAccount> }
>();

function readStatus<T extends SchoolBilling | PayoutAccount>(
  role: PaymentRole,
  path: string,
): Promise<T> {
  const version = getSessionVersion();
  const pending = statusReads.get(role);
  if (pending?.version === version) return pending.request as Promise<T>;
  store.dispatch(setPaymentReadiness({ role, status: 'loading' }));
  const request = saveStatus<T>(role, path).finally(() => {
    if (statusReads.get(role)?.request === request) statusReads.delete(role);
  });
  statusReads.set(role, { version, request });
  return request;
}

async function saveStatus<T extends SchoolBilling | PayoutAccount>(
  role: PaymentRole,
  path: string,
  method = 'GET',
  body?: object,
): Promise<T> {
  const version = getSessionVersion();
  const attempt = ++statusAttempts[role];
  try {
    const result = await protectedRequest<T>(path, method, body);
    if (version === getSessionVersion() && attempt === statusAttempts[role]) {
      const ready =
        'canEnableAutomaticPayments' in result
          ? result.canEnableAutomaticPayments === true
          : result.ready === true;
      store.dispatch(
        setPaymentReadiness({ role, status: ready ? 'ready' : 'required' }),
      );
    }
    return result;
  } catch (error) {
    if (version === getSessionVersion() && attempt === statusAttempts[role])
      store.dispatch(setPaymentReadiness({ role, status: 'error' }));
    throw error;
  }
}

export function getPayoutAccount() {
  return readStatus<PayoutAccount>('teacher', endpoints.payoutAccount);
}

export function createPayoutOnboardingLink() {
  return protectedRequest<StripeLink>(endpoints.payoutOnboardingLink, 'POST');
}

export function createPayoutDashboardLink() {
  return protectedRequest<StripeLink>(endpoints.payoutDashboardLink, 'POST');
}

export function getPayoutBalance() {
  return protectedRequest<PayoutBalance>(endpoints.payoutBalance);
}

export function createInstantPayout(amountPence?: number) {
  // An empty body asks the backend to withdraw the full instant balance.
  const body = amountPence === undefined ? {} : { amountPence };
  return protectedRequest<PayoutSummary>(endpoints.instantPayout, 'POST', body);
}

export function getInstructorPayoutAccount(instructorId: string) {
  return protectedRequest<PayoutAccount>(
    endpoints.instructorPayoutAccounts +
      '/' +
      encodeURIComponent(instructorId.trim()),
  );
}

export function getSchoolBilling() {
  return readStatus<SchoolBilling>('school', endpoints.schoolBilling);
}

export function createSchoolBillingSetup() {
  return protectedRequest<SchoolBillingSession>(
    endpoints.schoolBillingSetup,
    'POST',
    { consentToTerms: true },
  );
}

export function syncSchoolBilling(sessionId: string) {
  return saveStatus<SchoolBilling>(
    'school',
    endpoints.schoolBillingSync,
    'POST',
    {
      sessionId,
    },
  );
}

export function updateAutomaticPayments(enabled: boolean) {
  return saveStatus<SchoolBilling>('school', endpoints.schoolBilling, 'PATCH', {
    automaticPaymentsEnabled: enabled,
    ...(enabled ? { consentToTerms: true } : {}),
  });
}

export function removeSchoolPaymentMethod() {
  return saveStatus<SchoolBilling>(
    'school',
    endpoints.schoolBillingPaymentMethod,
    'DELETE',
  );
}

export function createBookingTip(bookingId: string, amountPence: number) {
  return protectedRequest<BookingTipCheckout>(
    endpoints.bookingTipCheckout,
    'POST',
    { bookingId, amountPence },
  );
}

export function syncBookingTip(tipId: string, sessionId: string) {
  return protectedRequest<BookingTipResult>(
    endpoints.bookingTipSync(tipId),
    'POST',
    { sessionId },
  );
}
