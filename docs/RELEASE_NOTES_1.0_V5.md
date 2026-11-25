# SupplyEd 1.0 (version code 5)

## What's new

- Improved Android release optimization with R8 shrinking, optimization and obfuscation.
- Reduced the Android release DEX footprint from approximately 49.8 MB to 10.4 MB.
- Updated Android 15 edge-to-edge window handling.
- Updated Material dialog window handling for Android 15 and newer.
- Improved release diagnostics by preserving the matching R8 mapping file.

## Fixes

- Guarded legacy system-bar color APIs on Android 15 and newer.
- Kept compatibility with older Android versions and existing payment flows.

## Google Play release notes

Improved Android app optimization and reduced bundled code size.
Updated status-bar, navigation-bar and dialog handling for newer Android versions.

## Upload status

This release uses the original Google Play upload key. The original signing
configuration was recovered from Git history and verified against the keystore.
No upload-key reset is required for this bundle. The displayed version remains
1.0; the version code is 5 because the previous local release bundle used 4.
