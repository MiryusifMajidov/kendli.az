package az.kendli.feature.detail

import az.kendli.core.model.Category
import az.kendli.feature.detail.data.FullListing
import az.kendli.feature.detail.data.ListingDetails
import az.kendli.feature.detail.data.ListingInfo
import az.kendli.feature.detail.data.ListingType
import az.kendli.feature.detail.data.SellerInfo
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class SpecsTest {
    private fun full(
        category: Category,
        details: ListingDetails?,
        unit: String? = null,
        quantity: String? = null,
        dealType: String = "sale",
        type: ListingType? = null,
        otherText: String? = null,
    ) = FullListing(
        listing = ListingInfo(id = "l1", category = category, title = "T", unit = unit, quantity = quantity, dealType = dealType),
        details = details,
        type = type,
        otherText = otherText,
        seller = SellerInfo(id = "u1"),
    )

    @Test fun `land shows area in its unit and features`() {
        val rows = specRows(
            full(Category.Land, ListingDetails(propertyType = "Həyətyanı", hasWater = true, hasDocument = false, nearRoad = true, hasPower = false), unit = "sot", quantity = "12.000"),
            "az",
        )
        assertEquals(SpecRow(SpecLabel.DealType, SpecValue.Deal(rent = false)), rows.first())
        assertTrue(SpecRow(SpecLabel.Area, SpecValue.Amount("12", "sot")) in rows)
        assertTrue(SpecRow(SpecLabel.PropertyType, SpecValue.Text("Həyətyanı")) in rows)
        assertTrue(SpecRow(SpecLabel.Water, SpecValue.Has(true)) in rows)
        assertTrue(SpecRow(SpecLabel.Document, SpecValue.Has(false)) in rows)
        assertTrue(SpecRow(SpecLabel.Road, SpecValue.YesNo(true)) in rows)
        assertFalse(rows.any { it.label == SpecLabel.LandCategory })
    }

    @Test fun `machinery facts and rent basis`() {
        val rows = specRows(
            full(
                Category.Machinery,
                ListingDetails(brand = "Belarus", model = "82.1", year = 2015, condition = "used", engineHours = 12500, withDriver = true),
                unit = "saat", dealType = "rent",
            ),
            "az",
        )
        assertEquals(
            listOf(
                SpecLabel.DealType, SpecLabel.Brand, SpecLabel.Model, SpecLabel.Year, SpecLabel.Condition,
                SpecLabel.EngineHours, SpecLabel.WithDriver, SpecLabel.PriceBasis,
            ),
            rows.map { it.label },
        )
        assertTrue(SpecRow(SpecLabel.EngineHours, SpecValue.Count("12 500")) in rows)
        assertTrue(SpecRow(SpecLabel.PriceBasis, SpecValue.PerUnit("saat")) in rows)
    }

    @Test fun `market animal and product fields`() {
        val animal = specRows(
            full(Category.Market, ListingDetails(kind = "animal", breed = "Qarabağ", ageMonths = 18, sex = "female", weightKg = 450), unit = "bas", quantity = "3"),
            "az",
        )
        assertTrue(SpecRow(SpecLabel.Breed, SpecValue.Text("Qarabağ")) in animal)
        assertTrue(SpecRow(SpecLabel.Age, SpecValue.Months(18)) in animal)
        assertTrue(SpecRow(SpecLabel.Sex, SpecValue.Sex("female")) in animal)
        assertTrue(SpecRow(SpecLabel.Quantity, SpecValue.Amount("3", "bas")) in animal)
        assertFalse(animal.any { it.label == SpecLabel.Product })

        val product = specRows(
            full(Category.Market, ListingDetails(kind = "product", productName = "Pomidor", wholesale = true, minOrder = "100 kq", delivery = true), unit = "kq", quantity = "2000"),
            "az",
        )
        assertTrue(SpecRow(SpecLabel.Product, SpecValue.Text("Pomidor")) in product)
        assertTrue(SpecRow(SpecLabel.Quantity, SpecValue.Amount("2 000", "kq")) in product)
        assertTrue(SpecRow(SpecLabel.Wholesale, SpecValue.YesNo(true)) in product)
        assertTrue(SpecRow(SpecLabel.MinOrder, SpecValue.Text("100 kq")) in product)
        assertTrue(SpecRow(SpecLabel.Delivery, SpecValue.Has(true)) in product)
    }

    @Test fun `service price basis falls back on the unit`() {
        val rows = specRows(full(Category.Service, ListingDetails(ownEquipment = true), unit = "gun"), "az")
        assertTrue(SpecRow(SpecLabel.PriceBasis, SpecValue.PerUnit("gun")) in rows)
        assertTrue(SpecRow(SpecLabel.OwnEquipment, SpecValue.YesNo(true)) in rows)
    }

    @Test fun `type name follows the language and prefers what the seller typed`() {
        val type = ListingType(nameAz = "Traktor", nameRu = "Трактор")
        assertTrue(SpecRow(SpecLabel.Type, SpecValue.Text("Трактор")) in specRows(full(Category.Machinery, null, type = type), "ru"))
        assertTrue(SpecRow(SpecLabel.Type, SpecValue.Text("Traktor")) in specRows(full(Category.Machinery, null, type = type), "az"))
        assertTrue(SpecRow(SpecLabel.Type, SpecValue.Text("Kombayn")) in specRows(full(Category.Machinery, null, type = type, otherText = "Kombayn"), "az"))
    }

    @Test fun `blank seller text is left out`() {
        val rows = specRows(full(Category.Machinery, ListingDetails(brand = "  ", model = "")), "az")
        assertEquals(listOf(SpecLabel.DealType), rows.map { it.label })
    }
}
