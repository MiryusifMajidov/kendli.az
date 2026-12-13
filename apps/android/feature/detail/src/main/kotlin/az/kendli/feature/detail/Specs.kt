package az.kendli.feature.detail

import az.kendli.core.model.Category
import az.kendli.feature.detail.data.FullListing

/** Which fact a spec row describes; the screen turns it into a localized label. */
enum class SpecLabel {
    DealType, Type, Area, PropertyType, LandCategory, Water, Document, Road, Power,
    Brand, Model, Year, Condition, EngineHours, WithDriver,
    Product, Breed, Age, Sex, Weight, Vaccinated, Quantity, Wholesale, MinOrder, Delivery,
    PriceBasis, OwnEquipment,
}

/** The value of a spec row, kept structured so the screen can localize it. */
sealed interface SpecValue {
    /** Seller-typed text, shown as is. */
    data class Text(val text: String) : SpecValue
    /** "Var / Yoxdur" for things a plot has (water, power, document). */
    data class Has(val value: Boolean) : SpecValue
    /** "Bəli / Xeyr" for yes/no questions. */
    data class YesNo(val value: Boolean) : SpecValue
    /** "12 sot": formatted number and the API unit code. */
    data class Amount(val number: String, val unit: String) : SpecValue
    data class Count(val number: String) : SpecValue
    data class Months(val n: Int) : SpecValue
    data class Kilograms(val number: String) : SpecValue
    /** new | used | repair */
    data class Condition(val code: String) : SpecValue
    /** male | female */
    data class Sex(val code: String) : SpecValue
    data class Deal(val rent: Boolean) : SpecValue
    /** "Hər saat üçün" — the unit code the service is priced by. */
    data class PerUnit(val unit: String) : SpecValue
}

data class SpecRow(val label: SpecLabel, val value: SpecValue)

private fun String?.clean(): String? = this?.trim()?.takeIf { it.isNotEmpty() }

/** Category-specific facts of a listing; empty fields are left out. [lang] picks the type name (az | ru). */
fun specRows(full: FullListing, lang: String): List<SpecRow> {
    val l = full.listing
    val d = full.details
    val rows = mutableListOf<SpecRow>()
    fun add(label: SpecLabel, value: SpecValue?) { if (value != null) rows += SpecRow(label, value) }
    val amount = formatQuantity(l.quantity)?.let { q -> l.unit.clean()?.let { SpecValue.Amount(q, it) } }

    add(SpecLabel.DealType, SpecValue.Deal(l.dealType == "rent"))
    val typeName = full.otherText.clean() ?: full.type?.let { if (lang == "ru") it.nameRu ?: it.nameAz else it.nameAz ?: it.nameRu }.clean()
    add(SpecLabel.Type, typeName?.let { SpecValue.Text(it) })

    when (l.category) {
        Category.Land -> {
            add(SpecLabel.Area, amount)
            add(SpecLabel.PropertyType, d?.propertyType.clean()?.let { SpecValue.Text(it) })
            add(SpecLabel.LandCategory, d?.landCategory.clean()?.let { SpecValue.Text(it) })
            add(SpecLabel.Water, d?.hasWater?.let { SpecValue.Has(it) })
            add(SpecLabel.Document, d?.hasDocument?.let { SpecValue.Has(it) })
            add(SpecLabel.Road, d?.nearRoad?.let { SpecValue.YesNo(it) })
            add(SpecLabel.Power, d?.hasPower?.let { SpecValue.Has(it) })
        }
        Category.Machinery -> {
            add(SpecLabel.Brand, d?.brand.clean()?.let { SpecValue.Text(it) })
            add(SpecLabel.Model, d?.model.clean()?.let { SpecValue.Text(it) })
            add(SpecLabel.Year, d?.year?.let { SpecValue.Text(it.toString()) })
            add(SpecLabel.Condition, d?.condition.clean()?.let { SpecValue.Condition(it) })
            add(SpecLabel.EngineHours, d?.engineHours?.let { SpecValue.Count(formatCount(it)) })
            add(SpecLabel.WithDriver, d?.withDriver?.let { SpecValue.YesNo(it) })
            if (l.dealType == "rent") add(SpecLabel.PriceBasis, l.unit.clean()?.takeIf { it != "eded" }?.let { SpecValue.PerUnit(it) })
        }
        Category.Market -> {
            if (d != null && d.kind == "animal") {
                add(SpecLabel.Breed, d.breed.clean()?.let { SpecValue.Text(it) })
                add(SpecLabel.Age, d.ageMonths?.let { SpecValue.Months(it) })
                add(SpecLabel.Sex, d.sex.clean()?.let { SpecValue.Sex(it) })
                add(SpecLabel.Weight, d.weightKg?.let { SpecValue.Kilograms(formatCount(it)) })
                add(SpecLabel.Vaccinated, d.vaccinated?.let { SpecValue.YesNo(it) })
            } else {
                add(SpecLabel.Product, d?.productName.clean()?.let { SpecValue.Text(it) })
            }
            add(SpecLabel.Quantity, amount)
            add(SpecLabel.Wholesale, d?.wholesale?.let { SpecValue.YesNo(it) })
            add(SpecLabel.MinOrder, d?.minOrder.clean()?.let { SpecValue.Text(it) })
            add(SpecLabel.Delivery, d?.delivery?.let { SpecValue.Has(it) })
        }
        Category.Service -> {
            add(SpecLabel.PriceBasis, (d?.priceBasis.clean() ?: l.unit.clean())?.let { SpecValue.PerUnit(it) })
            add(SpecLabel.OwnEquipment, d?.ownEquipment?.let { SpecValue.YesNo(it) })
        }
    }
    return rows
}
