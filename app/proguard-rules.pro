# ProGuard / R8 Rules for PDF Master
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile

# Kotlin Coroutines
-keepnames class kotlinx.coroutines.internal.MainDispatcherFactory {}
-keepnames class kotlinx.coroutines.CoroutineExceptionHandler {}
-dontwarn kotlinx.coroutines.flow.**

# Keep domain models
-keep class com.pdfmaster.app.model.** { *; }

# Keep XML Pull Parser & Zip classes
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# PDFBox Android text extraction
-keep class com.tom_roush.pdfbox.** { *; }
-dontwarn org.bouncycastle.**
