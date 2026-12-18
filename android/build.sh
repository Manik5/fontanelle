#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
sdk="${ANDROID_HOME:?Set ANDROID_HOME to the Android SDK directory}"
android="$sdk/platforms/android-34/android.jar"
export PATH="$sdk/build-tools/34.0.0:$PATH"
key="${1:?Usage: android/build.sh signing-key.pk8 signing-cert.pem}"
cert="${2:?Missing signing certificate}"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

npm run build -- --mode android --outDir "$work/assets"
rm "$work/assets/sw.js"
mkdir -p "$work/res/drawable-xxxhdpi" "$work/classes"
cp public/icon-192.png "$work/res/drawable-xxxhdpi/icon.png"
aapt2 compile --dir "$work/res" -o "$work/res.zip"
aapt2 link -I "$android" --manifest android/AndroidManifest.xml -A "$work/assets" \
    -o "$work/app.apk" "$work/res.zip"
javac --release 8 -classpath "$android" -d "$work/classes" android/MainActivity.java
d8 --min-api 26 --lib "$android" --output "$work" "$work"/classes/io/github/manik5/fontanelle/*.class
zip -qj "$work/app.apk" "$work/classes.dex"
zipalign 4 "$work/app.apk" "$work/aligned.apk"
apksigner sign --key "$key" --cert "$cert" --v4-signing-enabled false --out "$work/signed.apk" "$work/aligned.apk"
apksigner verify --verbose "$work/signed.apk"
cp "$work/signed.apk" Fontanelle.apk
