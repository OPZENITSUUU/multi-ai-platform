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

// Spec design tokens — warm editorial palette, terracotta primary.
val PrimaryLight = Color(0xFFC96442)
val PrimaryDark = Color(0xFFD97757)
val BgLight = Color(0xFFFAF9F5)
val CardLight = Color(0xFFF5F4EF)
val SidebarLight = Color(0xFFF5F4EE)
val BorderLight = Color(0xFFDAD9D4)
val FgLight = Color(0xFF3D3929)
val MutedLight = Color(0xFF6E6D68)

val BgDark = Color(0xFF262624)
val CardDark = Color(0xFF2C2C2B)
val SidebarDark = Color(0xFF1F1E1D)
val BorderDark = Color(0xFF3E3E38)
val FgDark = Color(0xFFF1F1EF)
val MutedDark = Color(0xFF9A9A93)

val Success = Color(0xFF3E8E5A)
val Warning = Color(0xFFB7791F)
val ErrorRed = Color(0xFFC0392B)
val InfoBlue = Color(0xFF3B6EA5)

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
    primaryContainer = Color(0xFFF3DDD2), onPrimaryContainer = Color(0xFF4A2113),
    secondary = Color(0xFF7A6A5F), onSecondary = Color.White,
    secondaryContainer = CardLight, onSecondaryContainer = FgLight,
    tertiary = InfoBlue, onTertiary = Color.White,
    tertiaryContainer = Color(0xFFE1ECF5), onTertiaryContainer = Color(0xFF1E3A56),
    background = BgLight, onBackground = FgLight,
    surface = BgLight, onSurface = FgLight,
    surfaceVariant = CardLight, onSurfaceVariant = MutedLight,
    surfaceContainer = CardLight, surfaceContainerHigh = SidebarLight,
    surfaceContainerHighest = SidebarLight, surfaceContainerLow = Color.White,
    surfaceContainerLowest = Color.White,
    outline = BorderLight, outlineVariant = BorderLight,
    error = ErrorRed, onError = Color.White,
    errorContainer = Color(0xFFF9E3DE), onErrorContainer = Color(0xFF5C130B)
)

private val DarkColors = darkColorScheme(
    primary = PrimaryDark, onPrimary = Color(0xFF2B150B),
    primaryContainer = Color(0xFF5A2E1C), onPrimaryContainer = Color(0xFFF6D9C8),
    secondary = Color(0xFFB8A89A), onSecondary = Color(0xFF2B2118),
    secondaryContainer = CardDark, onSecondaryContainer = FgDark,
    tertiary = Color(0xFF8FB4D9), onTertiary = Color(0xFF12293F),
    tertiaryContainer = Color(0xFF2C3E50), onTertiaryContainer = Color(0xFFD6E6F5),
    background = BgDark, onBackground = FgDark,
    surface = BgDark, onSurface = FgDark,
    surfaceVariant = CardDark, onSurfaceVariant = MutedDark,
    surfaceContainer = CardDark, surfaceContainerHigh = SidebarDark,
    surfaceContainerHighest = SidebarDark, surfaceContainerLow = Color(0xFF30302E),
    surfaceContainerLowest = SidebarDark,
    outline = BorderDark, outlineVariant = BorderDark,
    error = Color(0xFFE08A7B), onError = Color(0xFF3A0E06),
    errorContainer = Color(0xFF5A2118), onErrorContainer = Color(0xFFF6D9D2)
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
