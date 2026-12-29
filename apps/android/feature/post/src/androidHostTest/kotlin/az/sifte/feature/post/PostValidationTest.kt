package az.sifte.feature.post

import az.sifte.core.model.PriceMode
import az.sifte.core.ui.LatLng
import java.io.IOException
import az.sifte.core.network.ApiException
import az.sifte.core.network.SifteJson
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class PostValidationTest {

    private val year = 2026
    private val landTypes = listOf(
        ListingType(1, "land-arable", "Əkin sahəsi", "Пахотная земля", false),
        ListingType(5, "land-other", "Digər", "Другое", true),
    )
    private val marketTypes = listOf(
        ListingType(13, "animal-cow", "İnək", "Корова", false),
        ListingType(19, "animal-other", "Digər", "Другое", true),
    )
    private val district = District(7, "Şəki")

    private fun validLand() = PostDraft().withCategory(PostCategory.Land).copy(
        typeId = 1,
        title = "20 sot əkin sahəsi",
        quantityText = "20",
        priceText = "8500",
        district = district,
    )

    // ---- Quantity ----

    @Test fun quantityAcceptsThreeDecimals() = assertNull(PostValidation.quantityError("0,125", wholeOnly = false))
    @Test fun quantityRejectsFourDecimals() = assertEquals(FieldError.TooManyDecimals, PostValidation.quantityError("0,1255", wholeOnly = false))
    @Test fun quantityRejectsZero() = assertEquals(FieldError.Invalid, PostValidation.quantityError("0", wholeOnly = false))
    @Test fun quantityRequired() = assertEquals(FieldError.Required, PostValidation.quantityError("", wholeOnly = false))
    @Test fun animalCountMustBeWhole() = assertEquals(FieldError.Invalid, PostValidation.quantityError("2,5", wholeOnly = true))
    @Test fun quantityTooBig() = assertEquals(FieldError.TooBig, PostValidation.quantityError("2000000000", wholeOnly = false))

    // ---- Details ----

    @Test fun validLandHasNoErrors() = assertTrue(PostValidation.details(validLand(), landTypes, year).isEmpty())

    @Test fun emptyLandListsRequiredFields() {
        val errors = PostValidation.details(PostDraft().withCategory(PostCategory.Land), landTypes, year)
        assertEquals(FieldError.Required, errors[PostField.Type])
        assertEquals(FieldError.Required, errors[PostField.Title])
        assertEquals(FieldError.Required, errors[PostField.Quantity])
        assertEquals(FieldError.Required, errors[PostField.Price])
    }

    @Test fun titleTooShort() =
        assertEquals(FieldError.TooShort, PostValidation.details(validLand().copy(title = " ab "), landTypes, year)[PostField.Title])

    @Test fun otherTypeNeedsText() {
        val draft = validLand().copy(typeId = 5)
        assertEquals(FieldError.Required, PostValidation.details(draft, landTypes, year)[PostField.OtherText])
        assertEquals(FieldError.TooShort, PostValidation.details(draft.copy(otherText = "a"), landTypes, year)[PostField.OtherText])
        assertNull(PostValidation.details(draft.copy(otherText = "Bostan"), landTypes, year)[PostField.OtherText])
    }

    @Test fun priceTooBigInTotal() {
        val draft = validLand().copy(priceMode = PriceMode.Unit, priceText = "10000000", quantityText = "20")
        assertEquals(FieldError.TooBig, PostValidation.details(draft, landTypes, year)[PostField.Price])
    }

    @Test fun unitPriceBelowOneQepikIsTooSmall() {
        val draft = validLand().copy(priceText = "0,01", quantityText = "1000")
        assertEquals(FieldError.PriceTooSmall, PostValidation.details(draft, landTypes, year)[PostField.Price])
    }

    @Test fun machineryYearRange() {
        val base = PostDraft().withCategory(PostCategory.Machinery).copy(typeId = 1, title = "Traktor", priceText = "20000")
        val types = listOf(ListingType(1, "mach-tractor", "Traktor", "Трактор", false))
        assertNull(PostValidation.details(base.copy(yearText = "2027"), types, year)[PostField.Year])
        assertEquals(FieldError.OutOfRange, PostValidation.details(base.copy(yearText = "2028"), types, year)[PostField.Year])
        assertEquals(FieldError.OutOfRange, PostValidation.details(base.copy(yearText = "1949"), types, year)[PostField.Year])
        assertTrue(PostValidation.details(base, types, year).isEmpty())
    }

    @Test fun productNeedsNoType() {
        val draft = PostDraft().withCategory(PostCategory.Market).copy(title = "Pomidor", quantityText = "500", priceText = "275")
        assertFalse(PostValidation.usesTypes(draft))
        assertTrue(PostValidation.details(draft, emptyList(), year).isEmpty())
    }

    @Test fun animalTypesExcludeNothingButNonAnimals() {
        val draft = PostDraft().withCategory(PostCategory.Market).copy(marketKind = MarketKind.Animal)
        val all = marketTypes + ListingType(99, "product-x", "X", "X", false)
        assertEquals(listOf(13, 19), PostValidation.typesFor(draft, all).map { it.id })
    }

    // ---- Place ----

    @Test fun districtRequired() =
        assertEquals(FieldError.Required, PostValidation.place(validLand().copy(district = null))[PostField.District])

    @Test fun insideAzerbaijan() {
        assertTrue(PostValidation.insideAzerbaijan(40.4, 47.8))
        assertFalse(PostValidation.insideAzerbaijan(41.7, 44.8 - 1.0))
    }

    @Test fun myLocationIsExactOnlyForLand() {
        val here = LatLng(40.41372, 47.85681)
        assertEquals(here, pinFor(PostCategory.Land, here))
        assertEquals(LatLng(40.41, 47.86), pinFor(PostCategory.Market, here))
        assertEquals(LatLng(40.41, 47.86), pinFor(PostCategory.Service, here))
        // Changing land to something else must not publish the exact position either; a pin placed by hand stays.
        val land = PostDraft().withCategory(PostCategory.Land).copy(point = here, pointFromPhone = true)
        assertEquals(LatLng(40.41, 47.86), land.withCategory(PostCategory.Market).point)
        assertEquals(here, land.copy(pointFromPhone = false).withCategory(PostCategory.Market).point)
    }

    @Test fun unreadablePriceOfAnOlderDraft() {
        val draft = PostDraft().withCategory(PostCategory.Land)
        assertTrue(PostValidation.priceUnreadable(draft.copy(priceText = "10,")))
        assertFalse(PostValidation.priceUnreadable(draft))
        assertFalse(PostValidation.priceUnreadable(draft.copy(priceText = "45.000")))
        assertFalse(PostValidation.priceUnreadable(draft.withCategory(PostCategory.Service).copy(priceText = "10,", negotiable = true)))
    }

    // ---- Price preview ----

    @Test fun landTotalGivesPricePerSot() {
        val price = PostValidation.priceOf(validLand())!!
        assertEquals(850_000L, price.totalQ)
        assertEquals(42_500L, price.unitQ)
    }

    @Test fun rentIsPricedPerUnitWithQuantityOne() {
        val draft = PostDraft().withCategory(PostCategory.Machinery).copy(dealType = DealType.Rent, unit = PostUnit.Gun, priceText = "200")
        assertEquals(PriceMode.Unit, draft.effectivePriceMode)
        assertEquals(PostUnit.Gun, draft.effectiveUnit)
        assertEquals(20_000L, PostValidation.priceOf(draft)!!.unitQ)
    }

    // ---- Request ----

    @Test fun buildsLandRequest() {
        val draft = validLand().copy(
            landFeatures = setOf(LandFeature.Water, LandFeature.Road),
            unit = PostUnit.Ha,
            quantityText = "0,5",
            village = "  Kiş ",
            point = LatLng(41.2, 47.17),
        )
        val body = PostValidation.buildRequest(draft, landTypes, year)!!
        assertEquals("land", body.category)
        assertEquals("sale", body.dealType)
        assertEquals("ha", body.unit)
        assertEquals("total", body.priceMode)
        assertEquals(850_000L, body.amountQ)
        assertEquals(0.5, body.quantity!!, 0.0)
        assertEquals(1, body.typeId)
        assertNull(body.otherText)
        assertEquals(7, body.districtId)
        assertEquals("Kiş", body.village)
        assertEquals(LocationBody(41.2, 47.17), body.location)
        assertEquals(LandBody(hasWater = true, hasDocument = false, nearRoad = true, hasPower = false), body.land)
        assertNull(body.market)
        assertNull(body.machinery)
        assertNull(body.service)
    }

    @Test fun buildsAnimalRequest() {
        val draft = PostDraft().withCategory(PostCategory.Market).copy(
            marketKind = MarketKind.Animal,
            typeId = 13,
            title = "Südlü inək",
            quantityText = "2",
            priceMode = PriceMode.Unit,
            priceText = "1 800",
            ageMonthsText = "30",
            sex = AnimalSex.Female,
            vaccinated = true,
            district = district,
        )
        val body = PostValidation.buildRequest(draft, marketTypes, year)!!
        assertEquals("market", body.category)
        assertEquals("bas", body.unit)
        assertEquals("unit", body.priceMode)
        assertEquals(180_000L, body.amountQ)
        assertEquals(2.0, body.quantity!!, 0.0)
        assertEquals("animal", body.market!!.kind)
        assertEquals(30, body.market!!.ageMonths)
        assertEquals("female", body.market!!.sex)
        assertEquals(true, body.market!!.vaccinated)
        assertNull(body.market!!.productName)
    }

    @Test fun buildsRentRequestWithDriver() {
        val types = listOf(ListingType(1, "mach-tractor", "Traktor", "Трактор", false))
        val draft = PostDraft().withCategory(PostCategory.Machinery).copy(
            dealType = DealType.Rent, unit = PostUnit.Saat, typeId = 1, title = "Traktor icarəsi",
            priceText = "25", withDriver = true, condition = MachineryCondition.Used, district = district,
        )
        val body = PostValidation.buildRequest(draft, types, year)!!
        assertEquals("rent", body.dealType)
        assertEquals("saat", body.unit)
        assertEquals("unit", body.priceMode)
        assertEquals(1.0, body.quantity!!, 0.0)
        assertEquals(true, body.machinery!!.withDriver)
        assertEquals("used", body.machinery!!.condition)
    }

    @Test fun saleMachineryHasNoDriverFlag() {
        val types = listOf(ListingType(1, "mach-tractor", "Traktor", "Трактор", false))
        val draft = PostDraft().withCategory(PostCategory.Machinery).copy(typeId = 1, title = "Traktor", priceText = "20000", withDriver = true, district = district)
        val body = PostValidation.buildRequest(draft, types, year)!!
        assertEquals("eded", body.unit)
        assertEquals("total", body.priceMode)
        assertNull(body.machinery!!.withDriver)
    }

    @Test fun serviceIsAlwaysSaleAndPerUnit() {
        val types = listOf(ListingType(20, "svc-plough", "Şum", "Вспашка", false))
        val draft = PostDraft().withCategory(PostCategory.Service).copy(dealType = DealType.Rent, typeId = 20, title = "Şum", priceText = "15", unit = PostUnit.Ha, ownEquipment = true, district = district)
        val body = PostValidation.buildRequest(draft, types, year)!!
        assertEquals("sale", body.dealType)
        assertEquals("ha", body.unit)
        assertEquals("unit", body.priceMode)
        assertEquals(ServiceBody(ownEquipment = true), body.service)
    }

    @Test fun negotiableServiceSendsNoAmountOrQuantity() {
        val types = listOf(ListingType(20, "svc-plough", "Şum", "Вспашка", false))
        val draft = PostDraft().withCategory(PostCategory.Service).copy(typeId = 20, title = "Şum", priceText = "", unit = PostUnit.Sot, negotiable = true, district = district)
        assertTrue(PostValidation.details(draft, types, year).isEmpty())
        assertNull(PostValidation.priceOf(draft))
        val body = PostValidation.buildRequest(draft, types, year)!!
        assertEquals("negotiable", body.priceMode)
        assertNull(body.amountQ)
        assertNull(body.quantity)
        assertEquals("sot", body.unit)
        val json = az.sifte.core.network.SifteJson.encodeToString(CreateListingBody.serializer(), body)
        assertFalse(json.contains("amountQ"))
        assertFalse(json.contains("quantity"))
    }

    @Test fun negotiableOnlyAppliesToServices() {
        val draft = validLand().copy(negotiable = true)
        assertFalse(draft.isNegotiable)
        assertEquals("total", PostValidation.buildRequest(draft, landTypes, year)!!.priceMode)
    }

    @Test fun savedDraftSurvivesSerialization() {
        val saved = SavedPost(
            step = 4,
            draft = validLand().copy(photos = listOf(DraftPhoto("p1", "/tmp/p1.jpg")), point = LatLng(40.4, 49.8), village = "Kiş"),
            listingId = "a1b2",
            uploaded = 1,
        )
        val json = az.sifte.core.network.SifteJson.encodeToString(SavedPost.serializer(), saved)
        assertEquals(saved, az.sifte.core.network.SifteJson.decodeFromString(SavedPost.serializer(), json))
    }

    @Test fun invalidDraftBuildsNothing() = assertNull(PostValidation.buildRequest(validLand().copy(district = null), landTypes, year))

    @Test fun pinOutsideBoundsIsDropped() =
        assertNull(PostValidation.buildRequest(validLand().copy(point = LatLng(37.0, 47.0)), landTypes, year)!!.location)

    // ---- Draft helpers ----

    @Test fun changingCategoryKeepsPhotosAndPlace() {
        val photo = DraftPhoto("p1", "/tmp/p1.jpg")
        val draft = validLand().copy(photos = listOf(photo), village = "Kiş").withCategory(PostCategory.Service)
        assertEquals(listOf(photo), draft.photos)
        assertEquals(district, draft.district)
        assertEquals("Kiş", draft.village)
        assertEquals("", draft.title)
        assertNull(draft.typeId)
    }

    @Test fun emptyDraftIsEmpty() {
        assertTrue(PostDraft().isEmpty)
        assertFalse(PostDraft().withCategory(PostCategory.Land).isEmpty)
    }

    // ---- Search and errors ----

    @Test fun districtSearchIgnoresAccents() {
        val list = listOf(District(1, "Şəki"), District(2, "Qəbələ"), District(3, "İsmayıllı"))
        assertEquals(listOf(1), filterDistricts(list, "seki").map { it.id })
        assertEquals(listOf(3), filterDistricts(list, "ismay").map { it.id })
        assertEquals(3, filterDistricts(list, " ").size)
    }

    @Test fun mapsApiErrors() {
        assertEquals(PostError.PriceInvalid, postErrorOf(ApiException(400, "price_invalid")))
        assertEquals(PostError.TooManyPhotos, postErrorOf(ApiException(409, "too_many_photos")))
        assertEquals(PostError.UploadRateLimited, postErrorOf(ApiException(429, "upload_rate_limited")))
        assertEquals(PostError.SignedOut, postErrorOf(ApiException(401, "auth_required")))
        assertEquals(PostError.RateLimited, postErrorOf(ApiException(429, "unknown")))
        assertEquals(PostError.Server, postErrorOf(ApiException(502, "unknown")))
        assertEquals(PostError.Network, postErrorOf(IOException("offline")))
        assertNotNull(postErrorOf(IllegalStateException()))
    }

    @Test fun onlyAnUnchangedRetryKeepsItsClientId() {
        val body = PostValidation.buildRequest(validLand(), landTypes, year)!!
        val first = body.withClientId(null)
        assertNotNull(first.clientId)
        val restored = SifteJson.decodeFromString(CreateListingBody.serializer(), SifteJson.encodeToString(CreateListingBody.serializer(), first))
        assertEquals(first, body.withClientId(restored))
        val edited = body.copy(amountQ = 1_000L).withClientId(first)
        assertEquals(1_000L, edited.amountQ)
        assertNotEquals(first.clientId, edited.clientId)
        assertNotEquals(first.clientId, body.withClientId(null).clientId)
    }

    @Test fun dailyListingLimitHasItsOwnText() {
        assertEquals(PostError.ListingLimit, postErrorOf(ApiException(429, "listing_rate_limited")))
        assertEquals(PostError.RateLimited, postErrorOf(ApiException(429, "rate_limited")))
    }
}
