# How to make a release

A release has two ZIP files, one APK and a SHA-256 file for each. GitHub builds the ZIP files. The owner of the key builds and signs the APK on their own computer, so the key never goes to GitHub.

## 1. Prepare

1. Raise the version: `npm version <version> --no-git-tag-version`. The app for Android takes its number from there. Use numbers below 100 for each of the three parts.
2. Write what changed into [CHANGELOG.md](../CHANGELOG.md), and new limits into [FEATURES.md](FEATURES.md).
3. Run the checks:

```sh
npm run lint
npm test
npm run licenses -- --check
npm run build
npm run e2e
```

4. When the app for Android changed, run its tests too. [CONTRIBUTING.md](../CONTRIBUTING.md#the-android-app) has the commands.
5. Commit, push to `main`, and wait until the CI jobs have passed. GitHub often has no free Mac, so the job `launcher (macos-latest)` can end without a run. Then start only this job again later.

## 2. Sign the app for Android

You need JDK 21 and the Android SDK with build tools 36.0.0.

```sh
npm run android:release -- <key file>
```

The command builds the page and the app, runs the tests, signs the APK, and checks the signature. It writes `release/OwnPDF-<version>.apk` and its `.sha256` file. It stops when the key is not the one in `android/release-key.sha256`, because no phone would take the update.

Install the APK on a phone, over the version before. Open a PDF, change it and save it.

## 3. Publish

1. Set the tag on the commit that CI has tested, and push it:

```sh
git tag -a v<version> -m "OwnPDF <version>"
git push origin v<version>
```

2. The workflow `release.yml` tests again, builds both ZIP files and makes the release. This takes about 11 minutes.
3. Add the APK and the notes:

```sh
gh release upload v<version> release/OwnPDF-<version>.apk release/OwnPDF-<version>.apk.sha256
gh release edit v<version> --notes-file <notes>
```

4. Download the files from the release page, and compare them with their SHA-256 values.

## The key

Android takes an update only when the same key signed it. **Without the key, no installed app can ever be updated.** People would have to remove the app, with their settings and workflows, and install a new one.

- Keep the key outside this repository, and keep a copy in a second safe place.
- Give it to nobody. Whoever has it can sign apps that phones accept as OwnPDF.
- `android/release-key.sha256` is only the fingerprint of the certificate. It is public, so that everybody can check an APK.

The command takes two kinds of keys:

- **A key without a password:** a `.pk8` file with its certificate beside it. `ownpdf.pk8` needs `ownpdf.x509.pem`. Only the rights of the folder protect it.
- **A key store with a password.** Android's own tool asks for the password, and our script never sees it. This command makes a new key store:

```sh
keytool -genkeypair -keystore <key file> -alias ownpdf -keyalg RSA -keysize 4096 -validity 10000 -dname "CN=OwnWare Labs"
```

To put an existing `.pk8` key into a key store with a password, use OpenSSL. The second command asks for the new password. The key stays the same, so updates still work:

```sh
openssl pkcs8 -inform DER -nocrypt -in ownpdf.pk8 -out key.pem
openssl pkcs12 -export -inkey key.pem -in ownpdf.x509.pem -name ownpdf -out ownpdf.p12
```

Then sign once with `ownpdf.p12`. When the command accepts it, delete `key.pem` and `ownpdf.pk8`, because they still have no password.

## Google's rules for apps outside its store

From 2027, Android asks for more steps before it installs an app whose developer is not registered with Google. The plan for the app has [the rules as they were on 2026-12-27](plans/2026-12-27-android-app-plan.md). Check them before each release.
