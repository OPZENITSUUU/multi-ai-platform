# Multi-AI Platform release rules (minify disabled by default; keep serialization safe if enabled)
-keepattributes Signature, InnerClasses, EnclosingMethod
-keepclassmembers class com.multiai.platform.data.** { *; }
