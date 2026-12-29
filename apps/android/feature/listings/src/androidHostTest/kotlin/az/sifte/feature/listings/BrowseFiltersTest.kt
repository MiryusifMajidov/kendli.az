package az.sifte.feature.listings

import az.sifte.core.navigation.BrowseMapRoute
import az.sifte.core.model.Category
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class BrowseFiltersTest {

    @Test
    fun `default filters send only the sort`() {
        assertEquals(mapOf("sort" to "newest"), BrowseFilters(Category.Land).searchParams())
        assertEquals(0, BrowseFilters(Category.Land).activeCount)
        assertFalse(BrowseFilters(Category.Land).isFiltered)
    }

    @Test
    fun `land filters map to the API names in manat and sot`() {
        val f = BrowseFilters(
            category = Category.Land,
            q = "  Quba bağ ",
            dealType = DealType.Rent,
            districtId = 12,
            priceMin = 1000.0,
            priceMax = 5000.5,
            areaMinSot = 10.0,
            features = setOf(LandFeature.NearRoad, LandFeature.HasWater),
            sort = BrowseSort.PriceAsc,
        )
        assertEquals(
            mapOf(
                "q" to "Quba bağ",
                "dealType" to "rent",
                "districtId" to "12",
                "priceMin" to "1000",
                "priceMax" to "5000.5",
                "areaMinSot" to "10",
                "features" to "hasWater,nearRoad",
                "sort" to "price_asc",
            ),
            f.searchParams(),
        )
        assertEquals(6, f.activeCount)
    }

    @Test
    fun `area and features are never sent outside land`() {
        val f = BrowseFilters(Category.Machinery, areaMinSot = 5.0, features = setOf(LandFeature.HasPower))
        val params = f.searchParams()
        assertFalse("areaMinSot" in params)
        assertFalse("features" in params)
        assertEquals(0, f.activeCount)
    }

    @Test
    fun `unit price is sent only together with its unit`() {
        val withUnit = BrowseFilters(Category.Land, unit = "sot", unitPriceMax = 400.0).searchParams()
        assertEquals("sot", withUnit["unit"])
        assertEquals("400", withUnit["unitPriceMax"])

        val withoutUnit = BrowseFilters(Category.Land, unitPriceMax = 400.0).searchParams()
        assertFalse("unitPriceMax" in withoutUnit)
    }

    @Test
    fun `sorting by unit price always names a unit`() {
        val sorted = BrowseSort.UnitPriceAsc
        assertEquals("sot", BrowseFilters(Category.Land, sort = sorted).searchParams()["unit"])
        assertEquals("kq", BrowseFilters(Category.Market, sort = sorted).searchParams()["unit"])
        assertEquals("ha", BrowseFilters(Category.Land, unit = "ha", sort = sorted).searchParams()["unit"])
        val animals = BrowseFilters(Category.Market, tile = MarketTile.Animal, tileTarget = TileTarget(unit = "bas"), sort = sorted)
        assertEquals("bas", animals.searchParams()["unit"])
        assertFalse("unit" in BrowseFilters(Category.Land).searchParams())
        // A saved search has no order, so the unit stays only where it filters.
        assertFalse("unit" in BrowseFilters(Category.Land, unit = "ha", sort = sorted).toSavedQuery())
        assertTrue("unit" in BrowseFilters(Category.Land, unit = "ha", unitPriceMax = 5.0, sort = sorted).toSavedQuery())
        assertTrue("unit" in animals.toSavedQuery())
    }

    @Test
    fun `the map gets the filters of the list`() {
        val f = BrowseFilters(Category.Land, q = "Quba & bağ", districtId = 12, priceMax = 5000.5, features = setOf(LandFeature.HasWater), sort = BrowseSort.PriceAsc)
        val route = mapRouteOf(f)
        assertEquals("land", route.category)
        assertEquals(
            mapOf("q" to "Quba & bağ", "districtId" to "12", "priceMax" to "5000.5", "features" to "hasWater"),
            mapFiltersOf(route),
        )
        assertNull(mapRouteOf(BrowseFilters(Category.Service)).filters)
        assertTrue(mapFiltersOf(BrowseMapRoute("land", "broken")).isEmpty())
    }

    @Test
    fun `prices follow the money rule and areas do not`() {
        assertEquals(45_000.0, parseMoney("45.000")!!, 0.0)
        assertEquals(12.5, parseMoney("12,50")!!, 0.0)
        assertEquals(0.0, parseMoney("0")!!, 0.0)
        assertNull(parseMoney("12,345,6"))
        assertNull(parseMoney("20 000 000"))
        assertEquals(1.125, parseAmount("1,125")!!, 0.0)
        // What a price field is filled with reads back as the same amount.
        assertEquals(listOf(1.13, 0.55, 12.5, 45_000.0), listOf(1.125, 0.55, 12.5, 45_000.0).map { parseMoney(plainMoney(it)) })
    }

    @Test
    fun `districts are found without Azerbaijani letters`() {
        val all = listOf(District(1, "Şəki"), District(2, "Gəncə"), District(3, "Quba"))
        assertEquals(listOf(1), filterDistricts(all, " seki ").map { it.id })
        assertEquals(listOf(2), filterDistricts(all, "GƏN").map { it.id })
        assertEquals(all, filterDistricts(all, ""))
        assertTrue(filterDistricts(all, "xyz").isEmpty())
    }

    @Test
    fun `market tile adds its words, type or unit`() {
        val types = listOf(
            ListingType(1, "market", "animal-cow", "İnək", "Корова"),
            ListingType(6, "market", "animal-poultry", "Quş", "Птица"),
            ListingType(7, "market", "animal-other", "Digər", "Другое", isOther = true),
        )
        assertEquals(TileTarget(typeId = 6), MarketTile.Poultry.target(types))
        assertEquals(TileTarget(query = "quş"), MarketTile.Poultry.target(emptyList()))
        assertEquals(TileTarget(unit = "bas"), MarketTile.Animal.target(types))
        assertEquals(TileTarget(query = "meyvə"), MarketTile.Fruit.target(types))

        val f = BrowseFilters(Category.Market, q = "Quba", tile = MarketTile.Fruit, tileTarget = MarketTile.Fruit.target(types))
        assertEquals("meyvə Quba", f.searchParams()["q"])
        assertTrue(f.isFiltered)
    }

    @Test
    fun `a type named like a tile is preferred over words`() {
        val types = listOf(ListingType(40, "market", "fruit", "Meyvə", "Фрукты"))
        assertEquals(TileTarget(typeId = 40), MarketTile.Fruit.target(types))
    }

    @Test
    fun `switching category drops filters of the old one`() {
        val land = BrowseFilters(Category.Land, q = "su", districtId = 3, areaMinSot = 5.0, features = setOf(LandFeature.HasWater), unit = "sot", unitPriceMin = 1.0)
        val machinery = land.withCategory(Category.Machinery)
        assertEquals(Category.Machinery, machinery.category)
        assertEquals("su", machinery.q)
        assertEquals(3, machinery.districtId)
        assertNull(machinery.areaMinSot)
        assertTrue(machinery.features.isEmpty())
        assertNull(machinery.unit)
        assertNull(machinery.unitPriceMin)
        assertEquals(BrowseFilters(Category.Market), BrowseFilters(Category.Market, q = "x", districtId = 1).cleared())
    }

    @Test
    fun `inverted ranges are reported`() {
        assertEquals(FilterProblem.PriceRange, BrowseFilters(Category.Land, priceMin = 10.0, priceMax = 5.0).problem())
        assertEquals(FilterProblem.UnitPriceRange, BrowseFilters(Category.Land, unitPriceMin = 10.0, unitPriceMax = 5.0).problem())
        assertEquals(FilterProblem.AreaRange, BrowseFilters(Category.Land, areaMinSot = 10.0, areaMaxSot = 5.0).problem())
        assertNull(BrowseFilters(Category.Land, priceMin = 5.0, priceMax = 5.0).problem())
    }

    @Test
    fun `saved query round trips`() {
        val f = BrowseFilters(
            category = Category.Land,
            q = "alma",
            dealType = DealType.Sale,
            districtId = 7,
            priceMax = 20000.0,
            unit = "ha",
            unitPriceMin = 100.0,
            areaMaxSot = 300.0,
            features = setOf(LandFeature.HasDocument),
        )
        val json = f.toSavedQuery()
        assertEquals("land", json["category"]!!.jsonPrimitive.content)
        assertEquals(listOf("hasDocument"), json["features"]!!.jsonArray.map { it.jsonPrimitive.content })
        assertFalse("sort" in json)

        val back = BrowseFilters.fromSavedQuery(json)
        assertEquals(f, back)
    }

    @Test
    fun `saved query from the server tolerates strings, nulls and unknown values`() {
        val json = Json.parseToJsonElement(
            """{"category":"market","q":"bal","typeId":"6","priceMin":null,"unit":"parsec","features":"hasWater,bogus","dealType":"swap"}""",
        ).jsonObject
        val f = BrowseFilters.fromSavedQuery(json)
        assertEquals(Category.Market, f.category)
        assertEquals("bal", f.q)
        assertEquals(6, f.typeId)
        assertNull(f.priceMin)
        assertNull(f.unit)
        assertEquals(setOf(LandFeature.HasWater), f.features)
        assertEquals(DealType.All, f.dealType)
        assertEquals(Category.Land, BrowseFilters.fromSavedQuery(JsonObject(emptyMap())).category)
    }

    @Test
    fun `tab for each category`() {
        assertEquals(BrowseTab.LandMachinery, tabFor(Category.Land))
        assertEquals(BrowseTab.LandMachinery, tabFor(Category.Machinery))
        assertEquals(BrowseTab.Market, tabFor(Category.Market))
        assertEquals(BrowseTab.Services, tabFor(Category.Service))
        assertEquals(BrowseTab.LandMachinery, tabFor(null))
        assertEquals(Category.Service, categoryOf("service"))
        assertNull(categoryOf("cars"))
    }

    @Test
    fun `numbers are parsed and printed as people write them`() {
        assertEquals(1500.5, parseAmount("1 500,5")!!, 0.0)
        assertNull(parseAmount(""))
        assertNull(parseAmount("abc"))
        assertNull(parseAmount("-5"))
        assertNull(parseAmount("20000000"))
        assertEquals("1000", plain(1000.0))
        assertEquals("12.5", plain(12.5))
        assertEquals("10000000", plain(1.0E7))
        assertEquals("100–500", rangeText(100.0, 500.0))
        assertEquals("100+", rangeText(100.0, null))
        assertEquals("0–500", rangeText(null, 500.0))
        assertNull(rangeText(null, null))
    }

    @Test
    fun `map bounds are clamped to Azerbaijan`() {
        assertEquals("45.00000,39.50000,47.25000,41.00000", clampBbox(45.0, 39.5, 47.25, 41.0))
        assertEquals("44.00000,38.00000,51.00000,42.00000", clampBbox(30.0, 30.0, 60.0, 50.0))
        assertNull(clampBbox(52.0, 39.0, 53.0, 40.0))
        assertNull(clampBbox(Double.NaN, 39.0, 46.0, 40.0))
    }

    @Test
    fun `saved animal search comes back as the Heyvan tile`() {
        val saved = BrowseFilters(Category.Market, tile = MarketTile.Animal, tileTarget = TileTarget(unit = "bas")).toSavedQuery()
        assertEquals("bas", saved["unit"]?.jsonPrimitive?.content)
        val back = BrowseFilters.fromSavedQuery(saved)
        assertEquals(MarketTile.Animal, back.tile)
        assertNull(back.unit)
        assertEquals("bas", back.searchParams()["unit"])
        assertEquals(0, back.activeCount)
    }

    @Test
    fun `a unit with a price range is a filter, not a tile`() {
        val json = Json.parseToJsonElement("""{"category":"market","unit":"bas","unitPriceMax":500}""").jsonObject
        val f = BrowseFilters.fromSavedQuery(json)
        assertNull(f.tile)
        assertEquals("bas", f.unit)
        assertEquals(1, f.activeCount)
    }

    @Test
    fun `the map opens again on the area last seen`() {
        // 1080 px at zoom 10 show 360 / 2^10 * 1080 / 256 degrees.
        val span = 360.0 / 1024 * 1080 / 256
        val camera = MapArea(47.0, 41.0, 47.0 + span, 41.5).camera(1080)!!
        assertEquals(10.0, camera.zoom, 1e-9)
        assertEquals(41.25, camera.center.lat, 1e-9)
        assertEquals(47.0 + span / 2, camera.center.lng, 1e-9)
        assertNull(MapArea(47.0, 41.0, 47.0, 41.5).camera(1080))
        assertNull(MapArea(47.0, 41.0, 48.0, 41.5).camera(0))
    }
}
