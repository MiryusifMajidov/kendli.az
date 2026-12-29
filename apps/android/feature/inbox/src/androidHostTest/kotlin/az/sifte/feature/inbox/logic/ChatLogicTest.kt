package az.sifte.feature.inbox.logic

import az.sifte.feature.inbox.data.MessageDto
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ChatLogicTest {
    private val utc = Zone { 0L }
    private val me = "me"
    private val them = "them"

    private fun msg(id: String, at: String, sender: String = them, read: Boolean = false, status: SendStatus = SendStatus.Sent) = ChatMessage(
        id = id, senderId = sender, kind = MessageKind.Text, body = id, mediaUrl = null, durationS = null,
        createdAtMs = parseIsoMillis(at)!!, read = read, status = status,
    )

    @Test fun `dto maps kind, time and read state`() {
        val m = MessageDto(
            id = "1", conversationId = "c", senderId = them, type = "voice", mediaUrl = "/media/v.m4a",
            durationS = 7, createdAt = "2025-12-14T10:00:00.000Z", readAt = "2025-12-14T10:01:00.000Z",
        ).toChatMessage()
        assertEquals(MessageKind.Voice, m.kind)
        assertEquals(7, m.durationS)
        assertTrue(m.read)
        assertEquals(parseIsoMillis("2025-12-14T10:00:00Z"), m.createdAtMs)
        assertEquals(MessageKind.Other, messageKind("sticker"))
    }

    @Test fun `merge dedupes by id and keeps newest first`() {
        val a = msg("a", "2025-12-14T10:00:00Z")
        val b = msg("b", "2025-12-14T11:00:00Z")
        val c = msg("c", "2025-12-14T09:00:00Z")
        val merged = mergeMessages(listOf(b, a), listOf(c, a.copy(body = "edited")))
        assertEquals(listOf("b", "a", "c"), merged.map { it.id })
        assertEquals("edited", merged[1].body)
    }

    @Test fun `merge never turns a read message unread`() {
        val readA = msg("a", "2025-12-14T10:00:00Z", read = true)
        val merged = mergeMessages(listOf(readA), listOf(readA.copy(read = false)))
        assertTrue(merged.single().read)
    }

    @Test fun `same time is ordered by id like the API cursor`() {
        val x = msg("x", "2025-12-14T10:00:00Z")
        val y = msg("y", "2025-12-14T10:00:00Z")
        assertEquals(listOf("y", "x"), mergeMessages(emptyList(), listOf(x, y)).map { it.id })
    }

    @Test fun `confirmSent swaps the placeholder even if the socket delivered first`() {
        val local = msg("${LOCAL_PREFIX}1", "2025-12-14T10:00:00Z", sender = me, status = SendStatus.Sending)
        val stored = msg("srv", "2025-12-14T10:00:01Z", sender = me)
        val afterSocket = mergeMessages(listOf(local), listOf(stored))
        val result = confirmSent(afterSocket, local.id, stored)
        assertEquals(listOf("srv"), result.map { it.id })
    }

    @Test fun `updateLocal only touches the given message`() {
        val l1 = msg("${LOCAL_PREFIX}1", "2025-12-14T10:00:00Z", sender = me, status = SendStatus.Sending)
        val l2 = msg("${LOCAL_PREFIX}2", "2025-12-14T10:00:01Z", sender = me, status = SendStatus.Sending)
        val out = updateLocal(listOf(l2, l1), l1.id) { it.copy(status = SendStatus.Failed) }
        assertEquals(SendStatus.Sending, out[0].status)
        assertEquals(SendStatus.Failed, out[1].status)
    }

    @Test fun `unread incoming ignores my own messages`() {
        val list = listOf(msg("a", "2025-12-14T10:00:00Z", sender = me), msg("b", "2025-12-14T09:00:00Z", read = true))
        assertFalse(hasUnreadIncoming(list, me))
        val withNew = list + msg("c", "2025-12-14T08:00:00Z")
        assertTrue(hasUnreadIncoming(withNew, me))
        val marked = markIncomingRead(withNew, me)
        assertFalse(hasUnreadIncoming(marked, me))
        assertFalse(marked.first { it.id == "a" }.read) // mine stay as the other side left them
    }

    @Test fun `chat items put a day separator above each day`() {
        val now = parseIsoMillis("2025-12-14T12:00:00Z")!!
        val messages = listOf(
            msg("t2", "2025-12-14T10:00:00Z", sender = me),
            msg("t1", "2025-12-14T09:00:00Z"),
            msg("y1", "2025-12-13T22:00:00Z"),
        )
        val items = buildChatItems(messages, me, now, utc)
        assertEquals(listOf("m:t2", "m:t1", "d:20251214", "m:y1", "d:20251213"), items.map { it.key })
        assertTrue((items[0] as ChatItem.Bubble).mine)
        assertFalse((items[1] as ChatItem.Bubble).mine)
        assertEquals(DayLabel.Today, (items[2] as ChatItem.DaySeparator).label)
        assertEquals(DayLabel.Yesterday, (items[4] as ChatItem.DaySeparator).label)
        assertTrue(buildChatItems(emptyList(), me, now, utc).isEmpty())
    }

    @Test fun `preview kind recognises the server's media previews`() {
        assertEquals(PreviewKind.Voice, previewKind("Səsli mesaj"))
        assertEquals(PreviewKind.Image, previewKind("Şəkil"))
        assertEquals(PreviewKind.Text, previewKind("Salam, traktor satılır?"))
        assertEquals(PreviewKind.None, previewKind(null))
        assertEquals(PreviewKind.None, previewKind("  "))
    }

    @Test fun `voice length is rounded and clamped to the API limits`() {
        assertNull(voiceSeconds(400))
        assertEquals(1, voiceSeconds(1_000))
        assertEquals(3, voiceSeconds(2_600))
        assertEquals(60, voiceSeconds(61_000))
    }

    @Test fun `sendable text is trimmed and capped`() {
        assertNull(sendableText("   \n "))
        assertEquals("Salam", sendableText("  Salam \n"))
        assertEquals(MAX_TEXT_LENGTH, sendableText("a".repeat(2500))!!.length)
    }

    @Test fun `the other side reading marks only my stored messages up to the read time`() {
        val readAt = parseIsoMillis("2025-12-14T10:30:00Z")
        val list = listOf(
            msg("late", "2025-12-14T10:45:00Z", sender = me),
            msg("pending", "2025-12-14T10:40:00Z", sender = me, status = SendStatus.Sending).copy(id = "${LOCAL_PREFIX}1"),
            msg("early", "2025-12-14T10:00:00Z", sender = me),
            msg("theirs", "2025-12-14T09:00:00Z"),
        )
        val out = markOutgoingRead(list, me, readAt).associateBy { it.id }
        assertTrue(out.getValue("early").read)
        assertFalse(out.getValue("late").read)
        assertFalse(out.getValue("${LOCAL_PREFIX}1").read)
        assertFalse(out.getValue("theirs").read)
        assertTrue(markOutgoingRead(list, me, null).first { it.id == "late" }.read)
    }

    @Test fun `own messages replace the ones shown before and keep the thread`() {
        val stored = msg("srv", "2025-12-14T10:00:00Z")
        val sending = msg("${LOCAL_PREFIX}1", "2025-12-14T10:01:00Z", sender = me, status = SendStatus.Sending)
        val shown = withOutbox(listOf(stored), listOf(sending))
        assertEquals(listOf(sending.id, "srv"), shown.map { it.id })
        val sent = msg("srv2", "2025-12-14T10:01:01Z", sender = me)
        assertEquals(listOf("srv2", "srv"), withOutbox(shown, listOf(sent)).map { it.id })
        assertEquals(listOf("srv"), withOutbox(shown, emptyList()).map { it.id })
    }
}
