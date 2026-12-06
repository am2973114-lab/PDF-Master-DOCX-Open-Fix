# استيراد PDF Master في Code Assist

## المجلد الذي يجب اختياره

اختر جذر الأرشيف بعد فك الضغط. علامة الجذر الصحيحة هي وجود هذه العناصر في المستوى نفسه:

- `settings.gradle`
- `build.gradle`
- `gradle.properties`
- `app/build.gradle`
- `app/src/main/AndroidManifest.xml`

لا تستورد `app/` كمشروع مستقل؛ فهي وحدة التطبيق وليست جذر المشروع.

## ما الذي يقرأه Code Assist؟

هذا مشروع Android أحادي الوحدة. تعريف الوحدة في `settings.gradle` هو `:app`. يحتوي `app/build.gradle` على تعريف Android وCompose واعتماديات AndroidX/Material 3 وCoroutines. جميع ملفات Kotlin والموارد الأصلية موجودة في مسارات Android القياسية، لذلك لا يلزم نقلها أو إعادة تسميتها.

Code Assist يقرأ ملفات Gradle التعريفية ويحوّلها إلى نموذج مشروعه الداخلي، ولا ينفذ أوامر Gradle أو خادم Node. احتفظ بملفات `build.gradle` و`settings.gradle` في أماكنها حتى يستطيع إعادة مزامنة تعريف المشروع.

## إذا لم تظهر الوحدة أو الاعتماديات

1. افتح جذر المشروع مرة أخرى، وليس مجلد `app`.
2. تحقق من اتصال الإنترنت حتى يتمكن Code Assist من تنزيل الاعتماديات من Google Maven وMaven Central.
3. افتح تقرير الاستيراد/التوافق داخل Code Assist واقرأ أي اعتماد لم يتم حله؛ لا تحذف ملفات Kotlin لمعالجة تحذير الاستيراد.
4. تأكد أن دعم Android وKotlin وJetpack Compose مفعّل في إصدار Code Assist لديك.

## ملاحظة حول نسختي التطبيق

لا تحذف `src/` أو `server.ts` أو `public/` أو `package.json`: هذه ملفات نسخة الويب وخدمة Gemini OCR الأصلية. وحدة Android التي ينشئ منها Code Assist التطبيق هي `app/`.
## PDF text extraction and book editing

The Android app uses `com.tom-roush:pdfbox-android:2.0.27.0` for PDF text extraction.
Allow Code Assist to resolve this Maven Central dependency during Gradle sync/build.
PDF-to-Word exports selected pages as editable paragraphs and adds page breaks between source pages.
It is text-first; complex page design, images, and exact typography may need manual adjustment in Word.
PDF-to-Excel is for actual tables only. The Android build does not fabricate sample rows when a table/OCR result is missing.
Scanned image-only pages still require a real OCR provider; they are not silently converted to fake spreadsheet data.
