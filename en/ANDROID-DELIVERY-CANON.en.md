# Android Release Candidate and App Links

[안내](../CANONICAL.md#문서-등급) · [PRD](../PRD.md) · English translation · [한국어 원문](../ANDROID-DELIVERY-CANON.md)

[Canonical spec](CANONICAL.en.md#document-tiers) · [PRD LQ-06](PRD.en.md#first-trial-scope)

Follow [LQ-06 in the PRD](PRD.en.md#first-trial-scope). The Android candidate opens the LocationQuest website in a Trusted Web Activity. The server that backs the website manages missions, photos, and rewards. [Chrome TWA guide](https://developer.chrome.com/docs/android/trusted-web-activity/integration-guide/)

## Verify Signing and Domain Settings

1. Build the app with the HTTPS game URL and package name specified in the Android Gradle module. Use the Android debug signature for test builds. Manage release signing in the release environment.
2. Inspect the signed APK and verify that the package name, the app’s HTTPS target and App Links declarations, and the signing fingerprint match the expected values. Use the APK that passes inspection to prepare the site’s `/.well-known/assetlinks.json`. Serve the file as JSON from the same origin over HTTPS with a 200 response. [Verify Android App Links](https://developer.android.com/training/app-links/verify-applinks)
3. If you use Play App Signing, verify the fingerprint against the APK downloaded from Google Play or the app signing certificate shown in Play Console. If the upload key differs from the key used to sign the distributed app, exclude the upload key fingerprint from the site.
4. Install the release build on a Galaxy device and check that the production domain shows as `verified`. Check that the game opens from the app icon and from a web link. Verify acceptance, re-entry, and ending the test session. For signing tests without a public domain, verify through generation of the Digital Asset Links file.

## Build a Local Candidate

Use the installed Gradle 8.13 and Android SDK 36. The app name and the default package follow [App name](AGENTS.en.md#app-name). The default URL is `locationquest-preview.example`, which is not configured for public deployment. Set the actual URL in Gradle’s `locationQuestOrigin` and the package name in `locationQuestApplicationId`.

```sh
gradle -p android :app:assembleDebug
node scripts/prepare-android-app-links.mjs android/app/build/outputs/apk/debug/app-debug.apk \
  studio.sass.argos.seoulbreach https://locationquest-preview.example build/android-app-links/assetlinks.json
```

The script looks for the APK inspection tools in the latest Android Build Tools directory under `ANDROID_HOME`. If needed, use `LOCATIONQUEST_ANDROID_BUILD_TOOLS` to specify the path to a particular version. This command generates a file containing the public signing fingerprint. The inspection results exclude account information, model keys, and private signing keys.

## Verification Record

We built a test-signed APK with Gradle 8.13, Android SDK 36, and Android Browser Helper 2.8.0. We generated a Digital Asset Links file using the app’s registered target and the APK’s signing fingerprint. The script rejected inputs with a different package name or HTTPS domain before generating the file. On a Galaxy SM-S731N, the test app’s launcher handed off to Chrome CustomTabActivity. The reserved domain showed as `none`. App Links verification for a public HTTPS site is a separate test. We removed the test app from the device after inspection.

The test APK’s SHA-256 is `bc107d1d9c46a43a7d2a4c282ada77eb26c20429c097052b012e6539f9c397dd`. When testing with the production domain and release signing, record the release APK’s hash and the on-device verification results again.

In a separate test with a public HTTPS static site, App Links showed as `verified` on the Galaxy device, and the request to open an external link reached the test APK’s launcher. We distinguished the initially listed link handlers from the result of opening the link. The SHA-256 of the APK used to test opening the link is `559df86fe42c5ff8488c88c6df37d0ba1bff5f7aaaaa253c5ab0938daef2fe41`. We removed the test app and the static test site. For release, run the same checks with the production URL and release signing.
