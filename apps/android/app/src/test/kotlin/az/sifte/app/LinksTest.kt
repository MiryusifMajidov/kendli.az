package az.sifte.app

import az.sifte.core.navigation.ChatRoute
import az.sifte.core.navigation.EditListingRoute
import az.sifte.core.navigation.ListingRoute
import az.sifte.core.navigation.SellerRoute
import az.sifte.core.navigation.VerifyRoute
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class LinksTest {
    private val id = "0b9f3a52-6f0e-4d0c-9a51-0d6f3b1f2c11"

    @Test fun `web links open the listing or the seller`() {
        assertEquals(ListingRoute(id), linkRoute("https://sifte.az/elan/$id"))
        assertEquals(ListingRoute(id), linkRoute("https://sifte.az/elan/${id.uppercase()}/?utm_source=whatsapp#top"))
        assertEquals(SellerRoute(id), linkRoute("https://sifte.az/satici/$id"))
    }

    @Test fun `anything else is ignored`() {
        for (url in listOf(
            "https://sifte.az/elan/", "https://sifte.az/elan/yeni", "https://sifte.az/elan/$id/redakte", "https://sifte.az/elan/${id}0",
            "https://sifte.az/kabinet/$id", "http://sifte.az/elan/$id", "https://example.com/elan/$id", "https://sifte.az.example.com/elan/$id",
        )) assertNull(url, linkRoute(url))
    }

    @Test fun `a push opens the screen its inbox row opens`() {
        assertEquals(ChatRoute(id), pushRoute(mapOf("type" to "message", "conversationId" to id)))
        assertEquals(EditListingRoute(id), pushRoute(mapOf("type" to "listing_rejected", "listingId" to id)))
        assertEquals(VerifyRoute, pushRoute(mapOf("type" to "verification")))
        assertNull(pushRoute(mapOf("type" to "message", "conversationId" to "../me")))
        assertNull(pushRoute(emptyMap()))
    }

    @Test fun `chat messages have their own channel`() {
        assertEquals("messages", pushChannel("message"))
        assertEquals("updates", pushChannel("comment"))
        assertEquals("updates", pushChannel(null))
    }
}
