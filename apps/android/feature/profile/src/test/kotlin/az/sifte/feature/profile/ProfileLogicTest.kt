package az.sifte.feature.profile

import az.sifte.core.model.Category
import az.sifte.core.model.PriceMode
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ProfileLogicTest {

    private fun listing(
        status: String = "active",
        title: String = "Torpaq satılır",
        description: String = "Yaxşı torpaq",
        priceTotalQ: Long? = 510_000,
        unit: String? = "sot",
        quantity: String? = "12.000",
        category: Category = Category.Land,
        dealType: String = "sale",
    ) = FullListing(
        id = "id", category = category, dealType = dealType, title = title, description = description, status = status,
        priceTotalQ = priceTotalQ, priceUnitQ = priceTotalQ?.div(12), unit = unit, quantity = quantity,
    )

    @Test fun `masks an Azerbaijani number keeping operator code and last two digits`() {
        assertEquals("+994 50 *** ** 67", maskPhone("+994501234567"))
        assertEquals("+994 70 *** ** 01", maskPhone("994 70 555 44 01"))
    }

    @Test fun `masks other numbers except the last two digits`() {
        assertEquals("*******89", maskPhone("123456789"))
        assertEquals("***", maskPhone("123"))
    }

    @Test fun `parses manat amounts into qepik`() {
        assertEquals(120_000L, parseManatToQ("1 200"))
        assertEquals(1_250L, parseManatToQ("12,5"))
        assertEquals(55L, parseManatToQ("0.55"))
        assertEquals(50L, parseManatToQ(",5"))
        assertEquals(1_500L, parseManatToQ("15"))
    }

    @Test fun `rejects bad amounts`() {
        assertNull(parseManatToQ(""))
        assertNull(parseManatToQ("0"))
        assertNull(parseManatToQ("1,234"))
        assertNull(parseManatToQ("1.2.3"))
        assertNull(parseManatToQ("abc"))
        assertNull(parseManatToQ("-5"))
    }

    @Test fun `formats qepik for the input field and reads it back`() {
        assertEquals("1250", formatQForInput(125_000))
        assertEquals("12,50", formatQForInput(1_250))
        assertEquals("0,05", formatQForInput(5))
        listOf(125_000L, 1_250L, 5L, 99L).forEach { assertEquals(it, parseManatToQ(formatQForInput(it))) }
    }

    @Test fun `formats quantities without trailing zeros`() {
        assertEquals("12", formatQuantity(12.0))
        assertEquals("0,5", formatQuantity(0.5))
        assertEquals(12.0, quantityOf("12.000")!!, 0.0)
        assertNull(quantityOf("0"))
        assertNull(quantityOf(null))
    }

    @Test fun `title limits`() {
        assertEquals(TitleIssue.TooShort, titleIssue(" ab "))
        assertEquals(TitleIssue.TooLong, titleIssue("x".repeat(61)))
        assertNull(titleIssue("Traktor"))
    }

    @Test fun `unchanged form sends nothing`() {
        val l = listing()
        assertEquals(EditPlan.NothingChanged, planEdit(l, initialForm(l)))
    }

    @Test fun `title change sends only the title`() {
        val l = listing()
        val form = initialForm(l).copy(title = "  Yeni başlıq  ")
        val plan = planEdit(l, form) as EditPlan.Send
        assertEquals(EditListingBody(title = "Yeni başlıq"), plan.body)
    }

    @Test fun `price change sends mode amount and quantity together`() {
        val l = listing()
        val form = initialForm(l).copy(priceText = "450", priceMode = PriceMode.Unit)
        val plan = planEdit(l, form) as EditPlan.Send
        assertEquals(EditListingBody(priceMode = "unit", amountQ = 45_000, quantity = 12.0), plan.body)
    }

    @Test fun `invalid fields are reported`() {
        val l = listing()
        val plan = planEdit(l, initialForm(l).copy(title = "ab", priceText = "1,234", description = "x".repeat(1001)))
        assertEquals(EditPlan.Invalid(TitleIssue.TooShort, descriptionTooLong = true, priceInvalid = true), plan)
    }

    @Test fun `deal type is only sent for land and machinery`() {
        val land = listing()
        assertEquals(EditListingBody(dealType = "rent"), (planEdit(land, initialForm(land).copy(dealType = "rent")) as EditPlan.Send).body)
        val market = listing(category = Category.Market)
        assertEquals(EditPlan.NothingChanged, planEdit(market, initialForm(market).copy(dealType = "rent")))
    }

    @Test fun `unit price applies only to divisible units`() {
        assertTrue(hasUnitPrice("sot", 12.0))
        assertFalse(hasUnitPrice("eded", 3.0))
        assertFalse(hasUnitPrice("kq", 1.0))
        assertFalse(hasUnitPrice(null, 5.0))
    }

    @Test fun `bar fractions scale to the tallest day`() {
        assertEquals(listOf(0f, 0.5f, 1f), barFractions(listOf(0, 2, 4)))
        assertEquals(listOf(0f, 0f), barFractions(listOf(0, 0)))
        assertEquals(emptyList<Float>(), barFractions(emptyList()))
    }

    @Test fun `day labels are day dot month`() {
        assertEquals("14.12", dayLabel("2026-12-14"))
        assertEquals("bad", dayLabel("bad"))
    }

    @Test fun `vip is active only before vip_until`() {
        val now = 1_800_000_000_000L // 2027-01-15T08:00:00Z
        assertTrue(isVipActive("2027-01-20T10:00:00.000Z", now))
        assertFalse(isVipActive("2027-01-10T10:00:00.000Z", now))
        assertFalse(isVipActive(null, now))
        assertFalse(isVipActive("garbage", now))
    }

    @Test fun `detects the test payment provider`() {
        assertTrue(isTestCheckout("/api/payments/test/7b1c/confirm"))
        assertFalse(isTestCheckout("https://bank.example/checkout/123"))
    }

    @Test fun `sample size keeps the longer side at least the target`() {
        assertEquals(1, sampleSizeFor(1000, 800, 2000))
        assertEquals(2, sampleSizeFor(4000, 3000, 2000))
        assertEquals(4, sampleSizeFor(8000, 6000, 2000))
        assertEquals(1, sampleSizeFor(0, 0, 2000))
    }

    @Test fun `verification phases and progress`() {
        val ok = Eligibility(phoneVerified = true, accountAgeOk = true, noUpheldReports = true)
        val fresh = VerificationStatus(eligibility = ok.copy(accountAgeOk = false))
        assertEquals(1, conditionsMet(fresh))
        assertEquals(1, conditionsMet(VerificationStatus(eligibility = ok.copy(noUpheldReports = false))))
        assertEquals(2, conditionsMet(VerificationStatus(verifiedLevel = 1, eligibility = ok)))
        assertEquals(3, conditionsMet(VerificationStatus(verifiedLevel = 2, eligibility = ok)))
        assertTrue(canSubmitVerification(ok))
        assertFalse(canSubmitVerification(ok.copy(noUpheldReports = false)))

        assertEquals(VerifyPhase.Approved, verifyPhase(VerificationStatus(verifiedLevel = 2)))
        assertEquals(VerifyPhase.Pending, verifyPhase(VerificationStatus(latest = VerificationLatest(status = "pending"))))
        assertEquals(VerifyPhase.Rejected, verifyPhase(VerificationStatus(latest = VerificationLatest(status = "rejected", reason = "blurry"))))
        assertEquals(VerifyPhase.Form, verifyPhase(VerificationStatus(latest = VerificationLatest(status = "rejected", reason = "account_deleted"))))
        assertEquals(VerifyPhase.Form, verifyPhase(VerificationStatus(verifiedLevel = 1)))
    }

    @Test fun `listing status helpers`() {
        assertEquals(ListingStatus.Sold, ListingStatus.of("sold"))
        assertEquals(ListingStatus.Pending, ListingStatus.of("unknown"))
        assertTrue(canMarkSold(ListingStatus.Active))
        assertFalse(canMarkSold(ListingStatus.Pending))
        assertFalse(canPromote(ListingStatus.Sold))
        assertFalse(canEdit(ListingStatus.Archived))
    }

    @Test fun `text size picks the closest option`() {
        assertEquals(TextSize.Normal, TextSize.closestTo(1f))
        assertEquals(TextSize.Large, TextSize.closestTo(1.1f))
        assertEquals(TextSize.Huge, TextSize.closestTo(1.4f))
    }

    @Test fun `toggling a notification preference changes only that type`() {
        val prefs = mapOf("message" to true, "comment" to true)
        assertEquals(mapOf("message" to false, "comment" to true), togglePref(prefs, "message", false))
    }

    @Test fun `my listing maps to a card with the unit price label`() {
        val card = MyListing(
            id = "1", category = Category.Land, title = "Torpaq", status = "active",
            priceTotalQ = 510_000, priceUnitQ = 42_500, unit = "sot", quantity = "12.000",
        ).toCard()
        assertEquals("425 ₼ / sot", card.unitPriceLabel)
    }

    @Test fun `my listings rows read the moderator reason and cover photo the API sends`() {
        val json = """{"id":"1","category":"market","dealType":"sale","title":"Alma","status":"rejected",
            "priceTotalQ":5000,"priceUnitQ":100,"unit":"kq","priceMode":"total","quantity":"50.000",
            "village":null,"districtId":3,"viewsCount":4,"vipUntil":null,"createdAt":"2026-12-01T10:00:00.000Z",
            "updatedAt":"2026-12-01T10:00:00.000Z","rejectionReason":"Şəkil uyğun deyil","photoUrl":"/media/x-400.webp"}"""
        val row = az.sifte.core.network.SifteJson.decodeFromString(MyListing.serializer(), json)
        assertEquals("Şəkil uyğun deyil", row.rejectionReason)
        assertEquals("/media/x-400.webp", row.photoUrl)
    }

    @Test fun `saved listings prefer photoUrl and fall back on coverUrl`() {
        val base = ReactedListing(id = "1", category = Category.Market, title = "Alma")
        assertEquals("/a.webp", base.copy(photoUrl = "/a.webp", coverUrl = "/b.webp").toCard().photoUrl)
        assertEquals("/b.webp", base.copy(coverUrl = "/b.webp").toCard().photoUrl)
    }

    @Test fun `the account is shown by phone, else by the Google address`() {
        assertEquals("+994 50 *** ** 67", accountContact(Me(id = "1", phone = "+994501234567", email = "a@example.com")))
        assertEquals("a@example.com", accountContact(Me(id = "1", email = "a@example.com")))
        assertNull(accountContact(Me(id = "1")))
        val json = """{"id":"1","phone":null,"phoneDisplay":null,"email":"a@example.com","name":null}"""
        assertEquals("a@example.com", accountContact(az.sifte.core.network.SifteJson.decodeFromString(Me.serializer(), json)))
    }

    @Test fun `promotion notifications are offered only with promotions`() {
        assertEquals(NotificationTypes, notificationTypes(promotions = true))
        assertEquals(NotificationTypes.size - 2, notificationTypes(promotions = false).size)
        assertFalse("payment_succeeded" in notificationTypes(promotions = false))
        assertTrue("message" in notificationTypes(promotions = false))
    }
}
