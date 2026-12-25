# Building the Stiltwood Android APK

Created by **k@ushal**.

Stiltwood is configured for both instant **Android PWA fullscreen installation** and automated **native APK compilation via GitHub Actions** (using Capacitor).

## Option 1: Automatic APK from GitHub Actions (Recommended)

1. Push this project to a GitHub repository.
2. Open your repository's **Actions** tab.
3. Select the **Build Android APK** workflow (it runs automatically on every push to `main`/`master`, or you can click **Run workflow** manually).
4. Once complete (~2 minutes), download the **`Stiltwood-debug-apk`** artifact zip, extract `app-debug.apk`, and install it on your Android device.

## Option 2: Build Locally in Android Studio

Requires Node.js 20+, Java 21, and Android Studio.

```bash
npm install --legacy-peer-deps
npm run build
npm install --no-save --legacy-peer-deps @capacitor/core@7 @capacitor/cli@7 @capacitor/android@7
npx cap add android
node scripts/setup-android.mjs
npx cap sync android
npx cap open android
```

From Android Studio, choose **Build → Build Bundle(s) / APK(s) → Build APK(s)**.

The APK is output to `android/app/build/outputs/apk/debug/app-debug.apk`.
