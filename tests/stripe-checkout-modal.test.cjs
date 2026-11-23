require('./register.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

let ui;
const originalLoad = Module._load;
Module._load = function mockedLoad(request, parent, isMain) {
  if (parent?.filename.endsWith('StripeCheckoutModal.tsx')) {
    if (request === 'react')
      return {
        useEffect: effect => { if (ui) ui.cleanup = effect(); },
        useRef: value => ({ current: value }),
        useState: value => [value, next => { if (ui) ui.error = next; }],
      };
    if (request === 'react-native')
      return {
        Linking: {
          openURL: async url => { ui.opened.push(url); },
          addEventListener: (_event, callback) => { ui.link = callback; return { remove: () => { ui.link = null; } }; },
        },
        AppState: { addEventListener: (_event, callback) => { ui.appState = callback; return { remove: () => { ui.appState = null; } }; } },
        Modal: 'Modal',
        Pressable: 'Pressable',
        Text: 'Text',
        View: 'View',
      };
    if (request === 'react-native-safe-area-context')
      return { SafeAreaView: 'SafeAreaView' };
    if (request === 'lucide-react-native') return { X: 'X' };
    if (request === '../Ui/Button') return 'Button';
    if (request === 'react-native-webview') return { WebView: 'WebView' };
    if (request.endsWith('/constants/env'))
      return { PAYMENT_WEB_ORIGIN: 'https://supplyed.vercel.app' };
    if (request.endsWith('/Ui/theme'))
      return {
        createThemedStyles: () => () => ({}),
        useTheme: () => ({ colors: {} }),
      };
  }
  return originalLoad.call(this, request, parent, isMain);
};
const { checkoutReturn, default: StripeCheckoutModal } = require('../components/payments/StripeCheckoutModal');
Module._load = originalLoad;

test('Stripe callbacks close before an unreachable local return page loads', () => {
  assert.equal(
    checkoutReturn('http://localhost:3000/settings?setup=success', ['/settings']),
    'success',
  );
  assert.equal(
    checkoutReturn('http://192.168.18.147:3000/settings?setup=cancelled', [
      '/settings',
    ]),
    'cancelled',
  );
  assert.equal(
    checkoutReturn('http://127.0.0.1:3000/payouts/return', [
      '/payouts/return',
      '/payouts/refresh',
    ]),
    'success',
  );
  assert.equal(
    checkoutReturn('http://10.0.2.2:3000/payouts/refresh/', [
      '/payouts/return',
      '/payouts/refresh',
    ]),
    'cancelled',
  );
});

test('unrelated and incomplete URLs are not accepted as Stripe callbacks', () => {
  assert.equal(
    checkoutReturn('https://checkout.stripe.com/settings', ['/settings']),
    null,
  );
  assert.equal(
    checkoutReturn('https://example.com/unrelated?setup=success', ['/settings']),
    null,
  );
  assert.equal(
    checkoutReturn('https://example.com/settings?setup=success', ['/settings']),
    null,
  );
});


test('hosted Stripe setup opens externally and checks status once when the app resumes', async () => {
  ui = { opened: [], results: [] };
  StripeCheckoutModal({ url: 'https://connect.stripe.com/setup', visible: true, returnPaths: ['/payouts/return'], onClose: result => ui.results.push(result) });
  await Promise.resolve();
  assert.deepEqual(ui.opened, ['https://connect.stripe.com/setup']);
  ui.appState('active');
  assert.deepEqual(ui.results, []);
  ui.appState('background');
  ui.appState('active');
  ui.appState('active');
  assert.deepEqual(ui.results, ['closed']); // Resume triggers a read, not a success assumption.
  ui.cleanup();
  assert.equal(ui.appState, null);
  assert.equal(ui.link, null);
  ui = undefined;
});
