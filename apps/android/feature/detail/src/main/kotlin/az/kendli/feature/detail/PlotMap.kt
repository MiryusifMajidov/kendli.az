package az.kendli.feature.detail

import az.kendli.core.ui.LatLng
import java.math.BigDecimal
import java.math.RoundingMode
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.ln
import kotlin.math.log2
import kotlin.math.min
import kotlin.math.tan

/** 1 hektar = 100 sot. */
const val SOT_PER_HECTARE = 100.0

/** The drawn plot's area as shown under the map: in sot below 100 sot, in hectares from there on. */
data class PlotArea(
    /** One decimal at most, with a decimal comma: "19,8", "20", "2,8". */
    val amount: String,
    val hectares: Boolean,
)

/** [sot] → what to print; null when there is no sensible area. */
fun plotArea(sot: Double?): PlotArea? {
    if (sot == null || sot.isNaN() || sot.isInfinite() || sot <= 0.0) return null
    val roundedSot = roundOneDecimal(sot)
    return if (roundedSot >= BigDecimal(SOT_PER_HECTARE)) {
        PlotArea(decimalComma(sot / SOT_PER_HECTARE), hectares = true)
    } else {
        PlotArea(decimalComma(sot), hectares = false)
    }
}

/** 19.75 → "19,8", 20.0 → "20", 0.01 → "0,1" (a drawn plot is never shown as zero). */
fun decimalComma(value: Double): String {
    var rounded = roundOneDecimal(value)
    if (rounded.signum() == 0 && value > 0.0) rounded = BigDecimal("0.1")
    return rounded.stripTrailingZeros().toPlainString().replace('.', ',')
}

private fun roundOneDecimal(value: Double): BigDecimal = BigDecimal(value.toString()).setScale(1, RoundingMode.HALF_UP)

/** The API's [lng, lat] corners as map points; empty unless there are at least 3 usable corners. */
fun boundaryPoints(boundary: List<List<Double>>?): List<LatLng> {
    val points = boundary.orEmpty().mapNotNull { c -> if (c.size >= 2) LatLng(lat = c[1], lng = c[0]) else null }
    return if (points.size >= 3) points else emptyList()
}

/** Where to center the map and how far to zoom in so the whole plot fits. */
data class PlotView(val center: LatLng, val zoom: Double)

/**
 * Centers on the plot's bounding box and picks the largest zoom at which the box (plus a margin) fits a
 * map of [widthPx] × [heightPx] (web-mercator tiles of [tilePx] pixels). Null for an empty plot.
 */
fun plotView(points: List<LatLng>, widthPx: Int, heightPx: Int, tilePx: Double = 256.0): PlotView? {
    if (points.isEmpty() || widthPx <= 0 || heightPx <= 0) return null
    val south = points.minOf { it.lat }
    val north = points.maxOf { it.lat }
    val west = points.minOf { it.lng }
    val east = points.maxOf { it.lng }
    val center = LatLng(lat = (south + north) / 2, lng = (west + east) / 2)
    // Fractions of the whole world the plot covers, widened so it does not touch the edges.
    val lngFraction = abs(east - west) / 360.0 * FIT_MARGIN
    val latFraction = abs(mercatorY(north) - mercatorY(south)) / (2 * PI) * FIT_MARGIN
    val zoomX = if (lngFraction > 0) log2(widthPx / (tilePx * lngFraction)) else MAX_ZOOM
    val zoomY = if (latFraction > 0) log2(heightPx / (tilePx * latFraction)) else MAX_ZOOM
    return PlotView(center, min(zoomX, zoomY).coerceIn(MIN_ZOOM, MAX_ZOOM))
}

private fun mercatorY(latDeg: Double): Double = ln(tan(PI / 4 + Math.toRadians(latDeg) / 2))

private const val FIT_MARGIN = 1.4
private const val MIN_ZOOM = 5.0
private const val MAX_ZOOM = 19.0
