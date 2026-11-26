module.exports = {
  dependencies: {
    // Android payments use hosted Stripe pages through StripeCheckoutModal.
    // Keep the unused native PaymentSheet and Financial Connections out of Android builds.
    '@stripe/stripe-react-native': {
      platforms: { android: null },
    },
  },
};
