# Fontanelle

## Android APK

The app uses Android 8 or later and an up-to-date Android System WebView. The APK includes the places and towns in `public/data`. Map tiles, photos and street searches need internet access.

### GitHub test build

Push the Android changes to the `android-apk` branch. In [Actions](https://github.com/Manik5/fontanelle/actions), open the **Android APK** run and download **Fontanelle-Test** under **Artifacts**. Extract the ZIP and open `Fontanelle.apk` on your Android device.

**Fontanelle Test** installs separately from **Fontanelle**. Each run creates a temporary signing key. Installing another test build requires removing the previous test app, which clears its saved places.

### Local build

Use Node 22, JDK 17, zip and the Android SDK with platform 34 and Build Tools 34.0.0. Set `ANDROID_HOME` to the SDK directory. From the repository root, run

```sh
npm ci
npm test
android/build.sh ../.fontanelle-signing/fontanelle.pk8 ../.fontanelle-signing/fontanelle.pem
```

The script verifies the signature and writes `Fontanelle.apk`. Back up the private PKCS#8 key and matching certificate outside the repository. Keep the same signing key and increment `android:versionCode` in `android/AndroidManifest.xml` for updates.
