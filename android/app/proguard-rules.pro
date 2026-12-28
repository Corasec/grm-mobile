# Add project specific ProGuard rules here.
# By default, the flags in this file are appended to flags specified
# in /usr/local/Cellar/android-sdk/24.3.3/tools/proguard/proguard-android.txt
# You can edit the include path and order by changing the proguardFiles
# directive in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# react-native-reanimated
-keep class com.swmansion.reanimated.** { *; }
-keep class com.facebook.react.turbomodule.** { *; }

# Add any project specific keep options here:

# @generated begin expo-build-properties - expo prebuild (DO NOT MODIFY)
# React Native libraries without rules of their own: kept whole (reflection, JNI)
-keep class com.nozbe.watermelondb.** { *; }
-keep class com.reactnativecommunity.asyncstorage.** { *; }
-keep class com.reactcommunity.rndatetimepicker.** { *; }
-keep class com.reactnativecommunity.netinfo.** { *; }
-keep class com.swmansion.gesturehandler.** { *; }
-keep class org.linusu.** { *; }
-keep class com.reactnativepagerview.** { *; }
-keep class com.th3rdwave.safeareacontext.** { *; }
# Readable stack traces in the crash screen and the activity log
-keepattributes SourceFile,LineNumberTable
# @generated end expo-build-properties