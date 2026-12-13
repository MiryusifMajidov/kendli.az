package az.kendli.core.designsystem

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Density
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

/** Tokens from the kəndli.az canvas (component library board). */
object KendliColors {
    val Field = Color(0xFF146B3A)
    val FieldDark = Color(0xFF0F5A30)
    val FieldSoft = Color(0xFFE4F0E7)
    val Wheat = Color(0xFFF0B23B)
    val Verify = Color(0xFF2E7CF6)
    val Ink = Color(0xFF161A16)
    val Ink2 = Color(0xFF3E443C)
    val Muted = Color(0xFF5A6158)
    val Ground = Color(0xFFF7F5F0)
    val Line = Color(0xFFE6E2D8)
    val Danger = Color(0xFFB42318)
}

private fun onest(weight: FontWeight) = Font(
    resId = R.font.onest_variable,
    weight = weight,
    variationSettings = FontVariation.Settings(FontVariation.weight(weight.weight)),
)

val Onest = FontFamily(
    onest(FontWeight.Normal), onest(FontWeight.Medium), onest(FontWeight.SemiBold),
    onest(FontWeight.Bold), onest(FontWeight.ExtraBold),
)

/** Body text never goes under 16 sp: most users read without glasses on an old phone. */
private val KendliTypography = Typography(
    displaySmall = TextStyle(fontFamily = Onest, fontWeight = FontWeight.ExtraBold, fontSize = 30.sp, lineHeight = 34.sp),
    headlineMedium = TextStyle(fontFamily = Onest, fontWeight = FontWeight.ExtraBold, fontSize = 26.sp, lineHeight = 31.sp),
    titleLarge = TextStyle(fontFamily = Onest, fontWeight = FontWeight.Bold, fontSize = 19.sp, lineHeight = 24.sp),
    titleMedium = TextStyle(fontFamily = Onest, fontWeight = FontWeight.ExtraBold, fontSize = 18.sp, lineHeight = 22.sp),
    bodyLarge = TextStyle(fontFamily = Onest, fontWeight = FontWeight.Normal, fontSize = 16.sp, lineHeight = 24.sp),
    bodyMedium = TextStyle(fontFamily = Onest, fontWeight = FontWeight.SemiBold, fontSize = 15.sp, lineHeight = 20.sp),
    labelLarge = TextStyle(fontFamily = Onest, fontWeight = FontWeight.Bold, fontSize = 16.sp),
    labelMedium = TextStyle(fontFamily = Onest, fontWeight = FontWeight.SemiBold, fontSize = 13.sp),
    labelSmall = TextStyle(fontFamily = Onest, fontWeight = FontWeight.SemiBold, fontSize = 12.sp),
)

private val KendliColorScheme = lightColorScheme(
    primary = KendliColors.Field,
    onPrimary = Color.White,
    primaryContainer = KendliColors.FieldSoft,
    onPrimaryContainer = KendliColors.FieldDark,
    secondary = KendliColors.Wheat,
    onSecondary = KendliColors.Ink,
    background = KendliColors.Ground,
    onBackground = KendliColors.Ink,
    surface = Color.White,
    onSurface = KendliColors.Ink,
    onSurfaceVariant = KendliColors.Muted,
    outline = KendliColors.Line,
    error = KendliColors.Danger,
)

/** [fontScale] is the in-app text size (Ayarlar → Yazı ölçüsü), multiplied with the system font scale. */
@Composable
fun KendliTheme(fontScale: Float = 1f, content: @Composable () -> Unit) {
    val density = LocalDensity.current
    CompositionLocalProvider(LocalDensity provides Density(density.density, density.fontScale * fontScale)) {
        MaterialTheme(colorScheme = KendliColorScheme, typography = KendliTypography, content = content)
    }
}
