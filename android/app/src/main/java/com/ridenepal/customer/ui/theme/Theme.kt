package com.ridenepal.customer.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import java.text.NumberFormat
import java.util.Locale

val NepalCrimson = Color(0xFFC81E32)
val NepalCrimsonDark = Color(0xFF9F1239)
val KathmanduInk = Color(0xFF0F172A)
val SlateMuted = Color(0xFF475569)
val SnowCanvas = Color(0xFFF8FAFC)
val PureSurface = Color(0xFFFFFFFF)
val HairlineBorder = Color(0xFFE2E8F0)
val ForestSuccess = Color(0xFF0F766E)
val AmberWarning = Color(0xFFB45309)

private val RideNepalColorScheme = lightColorScheme(
    primary = NepalCrimson,
    onPrimary = Color.White,
    primaryContainer = Color(0xFFFFE4E6),
    onPrimaryContainer = NepalCrimsonDark,
    secondary = KathmanduInk,
    onSecondary = Color.White,
    background = SnowCanvas,
    onBackground = KathmanduInk,
    surface = PureSurface,
    onSurface = KathmanduInk,
    surfaceVariant = Color(0xFFF1F5F9),
    onSurfaceVariant = SlateMuted,
    outline = HairlineBorder,
    error = Color(0xFFB91C1C)
)

private val RideNepalTypography = Typography(
    headlineLarge = TextStyle(fontWeight = FontWeight.Bold, fontSize = 28.sp, lineHeight = 34.sp),
    headlineMedium = TextStyle(fontWeight = FontWeight.SemiBold, fontSize = 22.sp, lineHeight = 28.sp),
    titleMedium = TextStyle(fontWeight = FontWeight.SemiBold, fontSize = 16.sp, lineHeight = 22.sp),
    bodyLarge = TextStyle(fontWeight = FontWeight.Normal, fontSize = 15.sp, lineHeight = 22.sp),
    bodyMedium = TextStyle(fontWeight = FontWeight.Normal, fontSize = 14.sp, lineHeight = 20.sp),
    labelLarge = TextStyle(fontWeight = FontWeight.SemiBold, fontSize = 14.sp, lineHeight = 20.sp)
)

@Composable
fun RideNepalTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = RideNepalColorScheme,
        typography = RideNepalTypography,
        content = content
    )
}

fun formatNpr(amount: Double?): String {
    if (amount == null) return "Pending"
    val formatter = NumberFormat.getNumberInstance(Locale("en", "NP")).apply {
        maximumFractionDigits = 0
    }
    return "NPR ${formatter.format(amount)}"
}
