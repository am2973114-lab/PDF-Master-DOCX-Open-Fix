# PDF Master

هذا الأرشيف يحتوي على نسختين من المشروع، وتم الإبقاء عليهما معاً:

- **تطبيق Android الأصلي** في المجلد `app/`، مكتوب بـ Kotlin وJetpack Compose، وهو الهدف الذي تفتحه وتبنيه بواسطة Code Assist.
- **نسخة الويب الأصلية** في `src/` مع ملفات React وVite وخادم OCR في `server.ts`؛ لم يتم حذفها أو نقلها.

## فتح تطبيق Android في Code Assist

1. فك ضغط الأرشيف كاملاً في مجلد على الهاتف.
2. من Code Assist اختر فتح/استيراد مشروع موجود، ثم اختر **مجلد المشروع الرئيسي** الذي يحتوي مباشرة على `settings.gradle` و`build.gradle`. لا تختر مجلد `app` وحده.
3. وافق على استيراد المشروع كمشروع Android/Gradle، وانتظر فهرسة ملفات Kotlin وتنزيل الاعتماديات المطلوبة.
4. تأكد من ظهور الوحدة `app`، ثم أنشئ نسخة Debug APK للتجربة أو Release APK/AAB للنشر.
5. عند إنشاء إصدار Release، استخدم مفتاح توقيعك الخاص.

### إعدادات Android

- Application ID: `com.pdfmaster.app`
- Namespace: `com.pdfmaster.app`
- Minimum SDK: Android 8.0 (API 26)
- Compile SDK / Target SDK: API 34
- Java / Kotlin target: 17
- واجهة المستخدم: Jetpack Compose + Material 3

ملفات Gradle مكتوبة بصيغة تعريفية مباشرة لتسهيل قراءتها عند استيراد المشروع. Code Assist يستورد إعدادات Gradle ولا يشغّل Gradle نفسه؛ بعد الاستيراد يستخدم نظام البناء المدمج لديه.

## ميزات تطبيق Android الموجودة

الرئيسية، مدير الملفات، الاستيراد والمشاركة وإعادة التسمية والمفضلة، قارئ PDF، محرر PDF والتعليقات والتوقيع، إنشاء PDF، دمج وتقسيم وضغط وتدوير واستخراج وحذف وإعادة ترتيب الصفحات، تحويل PDF إلى Word وصور وExcel، استخراج الجداول الحقيقية، محرر جداول Excel، وتحويل Excel إلى PDF، مع العربية والإنجليزية والوضعين الفاتح والداكن. يتيح PDF إلى Word اختيار نطاق صفحات ويضع فاصل صفحة بين صفحات المصدر.

## نسخة الويب وخدمة Gemini OCR

ملفات نسخة الويب وخادم OCR بقيت كما هي في الأرشيف. لتشغيل نسخة الويب تحتاج Node.js، ثم إعداد `GEMINI_API_KEY` في ملف `.env` داخل مجلد المشروع وتشغيل `npm install` ثم `npm run dev`. خدمة Gemini السحابية تعمل من خلال `server.ts`؛ Code Assist يبني وحدة Android ولا يشغّل خادم Node.js. أضيفت إلى Android مكتبة PDFBox لاستخراج نصوص PDF بما فيها الخطوط ذات خرائط Unicode. استخراج PDF إلى Excel لا ينشئ جداول افتراضية إذا لم يعثر على جدول فعلي. الصفحات المصورة التي لا تحتوي على طبقة نص تحتاج خدمة OCR حقيقية؛ خادم Gemini الموجود في نسخة الويب لم يتم ربطه تلقائياً بتطبيق Android.

## البناء خارج Code Assist

ملفات Gradle مهيأة أيضاً لمشروع Android تقليدي باستخدام Android Gradle Plugin `8.2.2` وGradle `8.2` وKotlin `1.9.22`، مع تثبيت JDK 17 أو أحدث وAndroid SDK المناسب.

### Opening exported Word documents on Android
PDF Master opens exported `.docx` files with Android's `ACTION_VIEW` document intent and grants the selected office app read access through FileProvider. To edit the exported document, install a compatible office app such as Microsoft Word or WPS Office. The Share action remains available separately for sending files to messaging and storage apps.
