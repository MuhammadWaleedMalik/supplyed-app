# Stripe's React Native bridge references the optional private push-provisioning
# SDK behind Class.forName checks. SupplyEd does not issue cards or use
# AddToWalletButton, so that SDK is intentionally absent. These rules only
# suppress missing-class diagnostics for those optional types; payment code
# still uses Stripe's consumer keep rules and remains optimized by R8.
-dontwarn com.stripe.android.pushProvisioning.PushProvisioningActivity$f
-dontwarn com.stripe.android.pushProvisioning.PushProvisioningActivityStarter$Args
-dontwarn com.stripe.android.pushProvisioning.PushProvisioningActivityStarter$Error
-dontwarn com.stripe.android.pushProvisioning.PushProvisioningActivityStarter
-dontwarn com.stripe.android.pushProvisioning.PushProvisioningEphemeralKeyProvider
