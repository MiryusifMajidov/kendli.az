package az.kendli.feature.post

import az.kendli.core.ui.LatLng
import java.math.BigDecimal
import java.math.RoundingMode
import kotlin.math.abs
import kotlin.math.cos

/** Why a drawn plot outline cannot be sent; mirrors the `reason` of the API's 400 invalid_boundary. */
enum class BoundaryProblem { TooFewPoints, TooManyPoints, OutsideAzerbaijan, ZeroArea, SelfIntersecting }

/** An area for display: either sot (under 100) or hectares, with its number already formatted ("19,8"). */
data class AreaText(val number: String, val hectares: Boolean)

/**
 * Land plot outline maths, the same rules as apps/api/src/listings/boundary.ts so the seller sees on the
 * phone what the server will accept: 3–200 corners, consecutive duplicate taps dropped, a generous box
 * around Azerbaijan, and the planar area (shoelace on an equirectangular projection at the plot's latitude).
 */
object PlotGeometry {
    const val MIN_POINTS = 3
    const val MAX_POINTS = 200
    /** AZ_BBOX of the API (Naxçıvan included). */
    const val MIN_LAT = 38.3
    const val MAX_LAT = 41.95
    const val MIN_LNG = 44.7
    const val MAX_LNG = 50.6
    /** The drawn area may differ from the typed one by this share before the gentle note appears. */
    const val MISMATCH_SHARE = 0.25
    private const val EARTH_RADIUS_M = 6_371_008.8
    private const val SQ_M_PER_SOT = 100.0
    private const val MIN_AREA_M2 = 1.0

    fun inside(p: LatLng): Boolean =
        p.lat.isFinite() && p.lng.isFinite() && p.lat in MIN_LAT..MAX_LAT && p.lng in MIN_LNG..MAX_LNG

    /** Drops consecutive duplicates and a closing point equal to the first: the open ring the API expects. */
    fun normalize(points: List<LatLng>): List<LatLng> {
        val open = ArrayList<LatLng>(points.size)
        for (p in points) if (open.isEmpty() || open.last() != p) open.add(p)
        if (open.size > 1 && open.first() == open.last()) open.removeAt(open.lastIndex)
        return open
    }

    /** Null when the outline may be sent. */
    fun problem(points: List<LatLng>): BoundaryProblem? {
        val open = normalize(points)
        return when {
            open.size < MIN_POINTS -> BoundaryProblem.TooFewPoints
            open.size > MAX_POINTS -> BoundaryProblem.TooManyPoints
            open.any { !inside(it) } -> BoundaryProblem.OutsideAzerbaijan
            areaSqM(open) < MIN_AREA_M2 -> BoundaryProblem.ZeroArea
            selfIntersecting(open) -> BoundaryProblem.SelfIntersecting
            else -> null
        }
    }

    /** Planar area in m² of an open ring (the closing edge is implied). */
    fun areaSqM(points: List<LatLng>): Double {
        val open = normalize(points)
        if (open.size < MIN_POINTS) return 0.0
        val toRad = Math.PI / 180
        val meanLat = open.sumOf { it.lat } / open.size
        val kx = cos(meanLat * toRad) * EARTH_RADIUS_M * toRad
        val ky = EARTH_RADIUS_M * toRad
        var twice = 0.0
        for (i in open.indices) {
            val a = open[i]
            val b = open[(i + 1) % open.size]
            twice += (a.lng * kx) * (b.lat * ky) - (b.lng * kx) * (a.lat * ky)
        }
        return abs(twice) / 2
    }

    fun areaSot(points: List<LatLng>): Double = areaSqM(points) / SQ_M_PER_SOT

    /** "≈ 19,8 sot" under 100 sot, else hectares ("1,25 ha"). */
    fun areaText(sot: Double): AreaText =
        if (sot >= 100) AreaText(formatNumber(sot / 100, 2), hectares = true)
        else AreaText(formatNumber(sot, 1), hectares = false)

    /** Azerbaijani/Russian style: decimal comma, trailing zeros dropped ("20", "19,8"). */
    fun formatNumber(value: Double, decimals: Int): String {
        if (!value.isFinite()) return "0"
        val rounded = BigDecimal(value).setScale(decimals, RoundingMode.HALF_UP).stripTrailingZeros()
        return rounded.toPlainString().replace('.', ',')
    }

    /** The plot size the seller typed in step 3, in sot (land only); null when nothing usable was typed. */
    fun typedAreaSot(draft: PostDraft): Double? {
        if (draft.category != PostCategory.Land) return null
        val n = parseDecimal(draft.quantityText)?.toDouble() ?: return null
        if (n <= 0) return null
        return if (draft.effectiveUnit == PostUnit.Ha) n * 100 else n
    }

    /** True when the drawn area differs from the typed one by more than [MISMATCH_SHARE] (never blocks). */
    fun mismatch(typedSot: Double?, drawnSot: Double): Boolean {
        if (typedSot == null || typedSot <= 0 || drawnSot <= 0) return false
        return abs(drawnSot - typedSot) / typedSot > MISMATCH_SHARE
    }

    /** Mean of the corners: where the map looks when a plot is drawn. */
    fun center(points: List<LatLng>): LatLng? {
        val open = normalize(points)
        if (open.isEmpty()) return null
        return LatLng(open.sumOf { it.lat } / open.size, open.sumOf { it.lng } / open.size)
    }

    /** A zoom that keeps the whole plot on screen (rough: village plots are a few hundred metres). */
    fun zoomFor(points: List<LatLng>): Double {
        val open = normalize(points)
        if (open.size < 2) return 17.0
        val span = maxOf(open.maxOf { it.lat } - open.minOf { it.lat }, open.maxOf { it.lng } - open.minOf { it.lng })
        return when {
            span > 0.08 -> 12.0
            span > 0.04 -> 13.0
            span > 0.02 -> 14.0
            span > 0.01 -> 15.0
            span > 0.004 -> 16.0
            else -> 17.0
        }
    }

    /** The GeoJSON-order body of POST /listings: [[lng, lat], ...], open ring. */
    fun toLngLat(points: List<LatLng>): List<List<Double>> = normalize(points).map { listOf(it.lng, it.lat) }

    /** Whether two non-adjacent edges of the closed ring cross (PostGIS would reject it). */
    fun selfIntersecting(points: List<LatLng>): Boolean {
        val open = normalize(points)
        val n = open.size
        if (n < 4) return false
        for (i in 0 until n) {
            val a1 = open[i]; val a2 = open[(i + 1) % n]
            for (j in i + 1 until n) {
                // Skip the edge itself and its neighbours (they share a corner).
                if (j == i || (j + 1) % n == i || (i + 1) % n == j) continue
                val b1 = open[j]; val b2 = open[(j + 1) % n]
                if (segmentsCross(a1, a2, b1, b2)) return true
            }
        }
        return false
    }

    private fun cross(o: LatLng, a: LatLng, b: LatLng): Double =
        (a.lng - o.lng) * (b.lat - o.lat) - (a.lat - o.lat) * (b.lng - o.lng)

    private fun onSegment(p: LatLng, q: LatLng, r: LatLng): Boolean =
        q.lng in minOf(p.lng, r.lng)..maxOf(p.lng, r.lng) && q.lat in minOf(p.lat, r.lat)..maxOf(p.lat, r.lat)

    private fun segmentsCross(p1: LatLng, p2: LatLng, q1: LatLng, q2: LatLng): Boolean {
        val d1 = cross(q1, q2, p1)
        val d2 = cross(q1, q2, p2)
        val d3 = cross(p1, p2, q1)
        val d4 = cross(p1, p2, q2)
        if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return true
        return (d1 == 0.0 && onSegment(q1, p1, q2)) || (d2 == 0.0 && onSegment(q1, p2, q2)) ||
            (d3 == 0.0 && onSegment(p1, q1, p2)) || (d4 == 0.0 && onSegment(p1, q2, p2))
    }
}
