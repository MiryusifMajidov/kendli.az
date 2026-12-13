package az.kendli.feature.post

import az.kendli.core.network.ApiException
import az.kendli.core.ui.LatLng
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class PlotGeometryTest {

    private val earthRadius = 6_371_008.8
    private val degLat = earthRadius * PI / 180

    /** A square of [side] metres with its south-west corner at (lat, lng). */
    private fun square(side: Double, lat: Double = 40.6, lng: Double = 47.1): List<LatLng> {
        val dLat = side / degLat
        val dLng = side / (degLat * cos((lat + dLat / 2) * PI / 180))
        return listOf(LatLng(lat, lng), LatLng(lat, lng + dLng), LatLng(lat + dLat, lng + dLng), LatLng(lat + dLat, lng))
    }

    /** [n] distinct corners on a ~300 m circle in Şəki. */
    private fun circle(n: Int): List<LatLng> = List(n) { i ->
        val a = 2 * PI * i / n
        LatLng(41.19 + 0.0027 * sin(a), 47.17 + 0.0036 * cos(a))
    }

    private val district = District(7, "Şəki")
    private val landTypes = listOf(ListingType(1, "land-arable", "Əkin sahəsi", "Пахотная земля", false))
    private fun validLand() = PostDraft().withCategory(PostCategory.Land).copy(
        typeId = 1, title = "20 sot əkin sahəsi", quantityText = "20", priceText = "8500", district = district,
    )

    // ---- Area ----

    @Test fun hundredMetreSquareIsHundredSot() {
        val sot = PlotGeometry.areaSot(square(100.0))
        assertEquals(100.0, sot, 1.0) // within 1%
    }

    @Test fun areaIgnoresCornerOrderDirection() {
        val sq = square(100.0)
        assertEquals(PlotGeometry.areaSqM(sq), PlotGeometry.areaSqM(sq.reversed()), 1e-6)
    }

    @Test fun closedRingGivesSameArea() {
        val sq = square(50.0)
        assertEquals(PlotGeometry.areaSqM(sq), PlotGeometry.areaSqM(sq + sq.first()), 1e-6)
    }

    @Test fun lessThanThreeCornersHasNoArea() = assertEquals(0.0, PlotGeometry.areaSqM(square(100.0).take(2)), 0.0)

    @Test fun areaTextInSot() = assertEquals(AreaText("19,8", hectares = false), PlotGeometry.areaText(19.84))
    @Test fun areaTextDropsTrailingZero() = assertEquals(AreaText("20", hectares = false), PlotGeometry.areaText(20.02))
    @Test fun areaTextInHectaresFromHundredSot() = assertEquals(AreaText("1,5", hectares = true), PlotGeometry.areaText(150.0))
    @Test fun areaTextHundredSotIsOneHectare() = assertEquals(AreaText("1", hectares = true), PlotGeometry.areaText(100.0))

    // ---- Validation ----

    @Test fun squareIsValid() = assertNull(PlotGeometry.problem(square(100.0)))
    @Test fun twoCornersAreTooFew() = assertEquals(BoundaryProblem.TooFewPoints, PlotGeometry.problem(square(100.0).take(2)))
    @Test fun noCornersAreTooFew() = assertEquals(BoundaryProblem.TooFewPoints, PlotGeometry.problem(emptyList()))
    @Test fun threeCornersAreEnough() = assertNull(PlotGeometry.problem(square(100.0).take(3)))
    @Test fun twoHundredCornersAreAllowed() = assertNull(PlotGeometry.problem(circle(200)))
    @Test fun twoHundredOneCornersAreTooMany() = assertEquals(BoundaryProblem.TooManyPoints, PlotGeometry.problem(circle(201)))

    @Test fun repeatedTapsDoNotCountAsCorners() {
        val sq = square(100.0)
        val taps = listOf(sq[0], sq[0], sq[1], sq[1], sq[1], sq[2], sq[3], sq[3])
        assertEquals(sq, PlotGeometry.normalize(taps))
    }

    @Test fun closingPointIsDropped() {
        val sq = square(100.0)
        assertEquals(sq, PlotGeometry.normalize(sq + sq.first()))
    }

    @Test fun threeTapsOnTwoSpotsAreTooFew() {
        val sq = square(100.0)
        assertEquals(BoundaryProblem.TooFewPoints, PlotGeometry.problem(listOf(sq[0], sq[1], sq[1])))
    }

    @Test fun outsideAzerbaijan() =
        assertEquals(BoundaryProblem.OutsideAzerbaijan, PlotGeometry.problem(square(100.0, lat = 41.7, lng = 44.8).map { LatLng(it.lat + 1.0, it.lng) }))

    @Test fun cornersOnOneLineHaveNoArea() {
        val a = LatLng(40.6, 47.1)
        assertEquals(BoundaryProblem.ZeroArea, PlotGeometry.problem(listOf(a, LatLng(40.6, 47.101), LatLng(40.6, 47.102))))
    }

    @Test fun crossingLinesAreRejected() {
        // Corners tapped out of order: the edge A→B crosses C→D (a lopsided bow tie, so its area is not zero).
        fun p(x: Int, y: Int) = LatLng(40.6 + y * 0.001, 47.1 + x * 0.001)
        val shape = listOf(p(0, 0), p(2, 2), p(2, 0), p(0, 3))
        assertTrue(PlotGeometry.selfIntersecting(shape))
        assertEquals(BoundaryProblem.SelfIntersecting, PlotGeometry.problem(shape))
    }

    @Test fun convexAndConcaveShapesDoNotCross() {
        assertFalse(PlotGeometry.selfIntersecting(circle(40)))
        val sq = square(100.0)
        val notch = LatLng((sq[0].lat + sq[2].lat) / 2, (sq[0].lng + sq[2].lng) / 2)
        assertFalse(PlotGeometry.selfIntersecting(listOf(sq[0], sq[1], sq[2], notch, sq[3])))
    }

    // ---- Typed vs drawn ----

    @Test fun mismatchAboveQuarter() = assertTrue(PlotGeometry.mismatch(20.0, 27.0))
    @Test fun mismatchBelowQuarterIsFine() = assertFalse(PlotGeometry.mismatch(20.0, 24.0))
    @Test fun exactlyQuarterIsFine() = assertFalse(PlotGeometry.mismatch(20.0, 25.0))
    @Test fun smallerDrawnAlsoCounts() = assertTrue(PlotGeometry.mismatch(20.0, 14.0))
    @Test fun nothingTypedNoNote() = assertFalse(PlotGeometry.mismatch(null, 27.0))

    @Test fun typedHectaresBecomeSot() {
        val draft = PostDraft().withCategory(PostCategory.Land).copy(quantityText = "1,5", unit = PostUnit.Ha)
        assertEquals(150.0, PlotGeometry.typedAreaSot(draft)!!, 1e-9)
    }

    @Test fun typedAreaOnlyForLand() =
        assertNull(PlotGeometry.typedAreaSot(PostDraft().withCategory(PostCategory.Market).copy(quantityText = "20")))

    // ---- Request and errors ----

    @Test fun landRequestCarriesBoundaryAsLngLat() {
        val sq = square(100.0)
        val body = PostValidation.buildRequest(validLand().copy(boundary = sq), landTypes, 2026)
        assertNotNull(body)
        assertEquals(sq.map { listOf(it.lng, it.lat) }, body!!.boundary)
    }

    @Test fun incompleteBoundaryIsNotSent() {
        val body = PostValidation.buildRequest(validLand().copy(boundary = square(100.0).take(2)), landTypes, 2026)
        assertNull(body!!.boundary)
        assertEquals(BoundaryProblem.TooFewPoints, validLand().copy(boundary = square(100.0).take(2)).boundaryProblem)
    }

    @Test fun boundaryKeptAcrossCategoryChangeButOnlySentForLand() {
        val draft = validLand().copy(boundary = square(100.0)).withCategory(PostCategory.Service)
        assertEquals(4, draft.boundary.size)
        assertNull(draft.sendableBoundary)
    }

    @Test fun serverBoundaryReasonsMapToFriendlyErrors() {
        assertEquals(PostError.BoundaryTooFew, postErrorOf(BoundaryRejected("too_few_points")))
        assertEquals(PostError.BoundaryTooMany, postErrorOf(BoundaryRejected("too_many_points")))
        assertEquals(PostError.BoundaryOutside, postErrorOf(BoundaryRejected("outside_azerbaijan")))
        assertEquals(PostError.BoundaryZeroArea, postErrorOf(BoundaryRejected("zero_area")))
        assertEquals(PostError.BoundarySelfIntersecting, postErrorOf(BoundaryRejected("self_intersecting")))
        assertEquals(PostError.BoundarySelfIntersecting, postErrorOf(ApiException(400, "invalid_boundary")))
        assertTrue(PostError.BoundaryOutside.isBoundary)
        assertFalse(PostError.Network.isBoundary)
    }
}
