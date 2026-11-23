import { createSlice, PayloadAction } from '@reduxjs/toolkit';

export type PaymentRole = 'school' | 'teacher';
export type PaymentReadiness =
  | 'unknown'
  | 'loading'
  | 'ready'
  | 'required'
  | 'error';

const paymentSetupSlice = createSlice({
  name: 'paymentSetup',
  initialState: {
    school: 'unknown' as PaymentReadiness,
    teacher: 'unknown' as PaymentReadiness,
    open: false,
  },
  reducers: {
    setPaymentReadiness(
      state,
      action: PayloadAction<{ role: PaymentRole; status: PaymentReadiness }>,
    ) {
      state[action.payload.role] = action.payload.status;
    },
    showPaymentSetup(state, action: PayloadAction<boolean>) {
      state.open = action.payload;
    },
  },
});

export const { setPaymentReadiness, showPaymentSetup } =
  paymentSetupSlice.actions;
export default paymentSetupSlice.reducer;
