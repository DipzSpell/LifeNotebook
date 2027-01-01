# LNbook ko Play Store par daalna

Website wali APK (`public/LNbook.apk`) ke liye iski zaroorat **nahi** hai. Ye sirf Play Store ke liye hai.

## 1. Apni key banao (sirf ek baar)

Android Studio: **Build → Generate Signed App Bundle → Android App Bundle → Create new**.
File ko `android/lnbook-release.jks` naam se save karo aur password khud chuno.

Is file aur password ki copy kisi safe jagah rakho (jaise password manager). Ye khud commit nahi hote.

## 2. `android/keystore.properties` banao

```
storeFile=lnbook-release.jks
storePassword=tumhara password
keyAlias=tumhara alias
```

## 3. Play Store wali file (.aab) banao

```
npm run build
npx cap sync android
cd android
./gradlew :app:bundleFullRelease
```

File yahan milegi: `android/app/build/outputs/bundle/fullRelease/app-full-release.aab`

## Play Console mein kya bharna hoga

- Privacy policy: `https://lnbook.vercel.app/#/privacy`
- Account delete karne ka link: `https://lnbook.vercel.app/delete-account.html`
- Health Connect ka form: steps, heart rate, sleep aur active calories, sirf padhne ke liye

## Pehle ye do cheezein badalni hongi

- **App ka apna update popup.** Play Store wali app website se APK nahi utaar sakti, isliye us build mein popup band karna hoga.
- **Payments.** Play Store ki app mein Pro bechne ke liye aam taur par Google Play Billing chahiye, sirf Razorpay nahi.

## Dhyan rakho

Website wali APK dusri key se sign hai. Play Store wali app uske upar install nahi hogi: pehle purani app hatani padegi.
Data account mein rehta hai, isliye hatane se pehle Profile → Account mein "Everything is saved" dekh lo.
