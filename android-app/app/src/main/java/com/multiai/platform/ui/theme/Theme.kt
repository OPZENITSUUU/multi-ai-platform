package com.multiai.platform.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import com.multiai.platform.R

// Orange Gradient Liquid Glass design tokens — matched to web Sunset Glass & Ember Glass themes.
val PrimaryLight = Color(0xFFFF6600)
val PrimaryDark = Color(0xFFFF8C3A)
val PrimaryDeep = Color(0xFFFF3B24)
val PrimaryAmber = Color(0xFFFFA73B)

val BgLight = Color(0xFFFFEEDF)
val CardLight = Color(0xCCFFF8F1)
val SidebarLight = Color(0xE6FFF4E9)
val BorderLight = Color(0x99FFFFFF)
val FgLight = Color(0xFF221107)
val MutedLight = Color(0xFF6B3E22)

val BgDark = Color(0xFF140A05)
val CardDark = Color(0xCC26140B)
val SidebarDark = Color(0xE61D0F08)
val BorderDark = Color(0x38FFC89C)
val FgDark = Color(0xFFFFF5EC)
val MutedDark = Color(0xFFD6AD91)

val Success = Color(0xFF0A8751)
val Warning = Color(0xFFD97706)
val ErrorRed = Color(0xFFC81E3F)
val InfoBlue = Color(0xFFFF7A18)

val Outfit = FontFamily(
    Font(R.font.outfit, FontWeight.Normal),
    Font(R.font.outfit, FontWeight.Medium),
    Font(R.font.outfit, FontWeight.SemiBold),
    Font(R.font.outfit, FontWeight.Bold)
)
val GeistMono = FontFamily(
    Font(R.font.geist_mono, FontWeight.Normal),
    Font(R.font.geist_mono, FontWeight.Medium),
    Font(R.font.geist_mono, FontWeight.Bold)
)

private val LightColors = lightColorScheme(
    primary = PrimaryLight, onPrimary = Color.White,
    primaryContainer = Color(0xFFFFDCC4), onPrimaryContainer = Color(0xFF4A1900),
    secondary = Color(0xFFD95B00), onSecondary = Color.White,
    secondaryContainer = Color(0xFFFFE7D4), onSecondaryContainer = FgLight,
    tertiary = PrimaryDeep, onTertiary = Color.White,
    tertiaryContainer = Color(0xFFFFDFD8), onTertiaryContainer = Color(0xFF5A1106),
    background = BgLight, onBackground = FgLight,
    surface = BgLight, onSurface = FgLight,
    surfaceVariant = CardLight, onSurfaceVariant = MutedLight,
    surfaceContainer = CardLight, surfaceContainerHigh = SidebarLight,
    surfaceContainerHighest = SidebarLight, surfaceContainerLow = Color(0xD9FFFBF6),
    surfaceContainerLowest = Color(0xFFFFFFFF),
    outline = Color(0x40C6520C), outlineVariant = BorderLight,
    error = ErrorRed, onError = Color.White,
    errorContainer = Color(0xFFFDE2E6), onErrorContainer = Color(0xFF5C101E)
)

private val DarkColors = darkColorScheme(
    primary = PrimaryDark, onPrimary = Color(0xFF2B1000),
    primaryContainer = Color(0xFF5E2506), onPrimaryContainer = Color(0xFFFFDDC2),
    secondary = PrimaryAmber, onSecondary = Color(0xFF2B1600),
    secondaryContainer = CardDark, onSecondaryContainer = FgDark,
    tertiary = Color(0xFFFF7B63), onTertiary = Color(0xFF3A0A04),
    tertiaryContainer = Color(0xFF5A1B12), onTertiaryContainer = Color(0xFFFFDCD5),
    background = BgDark, onBackground = FgDark,
    surface = BgDark, onSurface = FgDark,
    surfaceVariant = CardDark, onSurfaceVariant = MutedDark,
    surfaceContainer = CardDark, surfaceContainerHigh = SidebarDark,
    surfaceContainerHighest = SidebarDark, surfaceContainerLow = Color(0xCC22120A),
    surfaceContainerLowest = SidebarDark,
    outline = Color(0x45FF9A52), outlineVariant = BorderDark,
    error = Color(0xFFFB7185), onError = Color(0xFF3A0610),
    errorContainer = Color(0xFF5C1724), onErrorContainer = Color(0xFFFFD8DE)
)

private val AppTypography = Typography(
    displaySmall = TextStyle(fontFamily = Outfit, fontWeight = FontWeight.Bold, fontSize = 34.sp, lineHeight = 40.sp),
    headlineLarge = TextStyle(fontFamily = Outfit, fontWeight = FontWeight.Bold, fontSize = 28.sp, lineHeight = 34.sp),
    headlineMedium = TextStyle(fontFamily = Outfit, fontWeight = FontWeight.Bold, fontSize = 24.sp, lineHeight = 30.sp),
    headlineSmall = TextStyle(fontFamily = Outfit, fontWeight = FontWeight.SemiBold, fontSize = 20.sp, lineHeight = 26.sp),
    titleLarge = TextStyle(fontFamily = Outfit, fontWeight = FontWeight.SemiBold, fontSize = 18.sp, lineHeight = 24.sp),
    titleMedium = TextStyle(fontFamily = Outfit, fontWeight = FontWeight.SemiBold, fontSize = 16.sp, lineHeight = 22.sp),
    titleSmall = TextStyle(fontFamily = Outfit, fontWeight = FontWeight.Medium, fontSize = 14.sp, lineHeight = 20.sp),
    bodyLarge = TextStyle(fontFamily = Outfit, fontWeight = FontWeight.Normal, fontSize = 16.sp, lineHeight = 24.sp),
    bodyMedium = TextStyle(fontFamily = Outfit, fontWeight = FontWeight.Normal, fontSize = 14.sp, lineHeight = 21.sp),
    bodySmall = TextStyle(fontFamily = Outfit, fontWeight = FontWeight.Normal, fontSize = 12.sp, lineHeight = 18.sp),
    labelLarge = TextStyle(fontFamily = Outfit, fontWeight = FontWeight.SemiBold, fontSize = 14.sp, lineHeight = 20.sp),
    labelMedium = TextStyle(fontFamily = Outfit, fontWeight = FontWeight.Medium, fontSize = 12.sp, lineHeight = 16.sp),
    labelSmall = TextStyle(fontFamily = Outfit, fontWeight = FontWeight.Medium, fontSize = 11.sp, lineHeight = 14.sp)
)

enum class ThemeMode { SYSTEM, LIGHT, DARK }

@Composable
fun MultiAITheme(mode: ThemeMode = ThemeMode.SYSTEM, content: @Composable () -> Unit) {
    val dark = when (mode) {
        ThemeMode.SYSTEM -> isSystemInDarkTheme()
        ThemeMode.LIGHT -> false
        ThemeMode.DARK -> true
    }
    MaterialTheme(
        colorScheme = if (dark) DarkColors else LightColors,
        typography = AppTypography,
        content = content
    )
}
