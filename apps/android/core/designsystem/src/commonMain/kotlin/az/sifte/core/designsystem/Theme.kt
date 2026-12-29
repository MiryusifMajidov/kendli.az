package az.sifte.core.designsystem

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Density
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import az.sifte.core.designsystem.res.Res
import az.sifte.core.designsystem.res.onest_variable
import org.jetbrains.compose.resources.Font

/**
 * siftə.az tokens, in step with apps/web/src/app/globals.css. Bottle green carries text and main actions; sunflower
 * yellow (Wheat) belongs to the brand and to one action only: posting a listing. Never put white text on it.
 */
object SifteColors {
    val Field = Color(0xFF0F4A35)
    val FieldDark = Color(0xFF0A3526)
    val FieldSoft = Color(0xFFE3EFE6)
    val Wheat = Color(0xFFFFC52E)
    val Verify = Color(0xFF1D6FE0)
    val Ink = Color(0xFF0E1F17)
    val Ink2 = Color(0xFF35463D)
    val Muted = Color(0xFF53635A)
    val Ground = Color(0xFFF4F6F1)
    val Line = Color(0xFFDDE3DA)
    val Danger = Color(0xFFB42318)
}

@Composable
private fun onest(weight: FontWeight) = Font(
    Res.font.onest_variable,
    weight = weight,
    variationSettings = FontVariation.Settings(FontVariation.weight(weight.weight)),
)

@Composable
private fun onestFamily() = FontFamily(
    onest(FontWeight.Normal), onest(FontWeight.Medium), onest(FontWeight.SemiBold),
    onest(FontWeight.Bold), onest(FontWeight.ExtraBold),
)

/** Body text never goes under 16 sp: most users read without glasses on an old phone. */
private fun typography(onest: FontFamily) = Typography(
    displaySmall = TextStyle(fontFamily = onest, fontWeight = FontWeight.ExtraBold, fontSize = 30.sp, lineHeight = 34.sp),
    headlineMedium = TextStyle(fontFamily = onest, fontWeight = FontWeight.ExtraBold, fontSize = 26.sp, lineHeight = 31.sp),
    titleLarge = TextStyle(fontFamily = onest, fontWeight = FontWeight.Bold, fontSize = 19.sp, lineHeight = 24.sp),
    titleMedium = TextStyle(fontFamily = onest, fontWeight = FontWeight.ExtraBold, fontSize = 18.sp, lineHeight = 22.sp),
    bodyLarge = TextStyle(fontFamily = onest, fontWeight = FontWeight.Normal, fontSize = 16.sp, lineHeight = 24.sp),
    bodyMedium = TextStyle(fontFamily = onest, fontWeight = FontWeight.SemiBold, fontSize = 15.sp, lineHeight = 20.sp),
    labelLarge = TextStyle(fontFamily = onest, fontWeight = FontWeight.Bold, fontSize = 16.sp),
    labelMedium = TextStyle(fontFamily = onest, fontWeight = FontWeight.SemiBold, fontSize = 13.sp),
    labelSmall = TextStyle(fontFamily = onest, fontWeight = FontWeight.SemiBold, fontSize = 12.sp),
)

private val SifteColorScheme = lightColorScheme(
    primary = SifteColors.Field,
    onPrimary = Color.White,
    primaryContainer = SifteColors.FieldSoft,
    onPrimaryContainer = SifteColors.FieldDark,
    secondary = SifteColors.Wheat,
    onSecondary = SifteColors.Ink,
    background = SifteColors.Ground,
    onBackground = SifteColors.Ink,
    surface = Color.White,
    onSurface = SifteColors.Ink,
    onSurfaceVariant = SifteColors.Muted,
    outline = SifteColors.Line,
    error = SifteColors.Danger,
)

/** [fontScale] is the in-app text size (Ayarlar → Yazı ölçüsü), multiplied with the system font scale. */
@Composable
fun SifteTheme(fontScale: Float = 1f, content: @Composable () -> Unit) {
    val density = LocalDensity.current
    val onest = onestFamily()
    val typography = remember(onest) { typography(onest) }
    CompositionLocalProvider(
        LocalDensity provides Density(density.density, density.fontScale * fontScale),
        LocalAppFontScale provides if (fontScale == 1f) null else density.fontScale * fontScale,
    ) {
        MaterialTheme(colorScheme = SifteColorScheme, typography = typography, content = content)
    }
}
