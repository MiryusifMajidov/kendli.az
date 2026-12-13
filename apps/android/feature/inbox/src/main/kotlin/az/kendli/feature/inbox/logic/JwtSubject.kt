package az.kendli.feature.inbox.logic

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

private const val ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"

/** Decodes unpadded base64url (JWT segments). Returns null on any character outside the alphabet. */
internal fun decodeBase64Url(input: String): ByteArray? {
    val clean = input.trimEnd('=').replace('+', '-').replace('/', '_')
    val out = java.io.ByteArrayOutputStream(clean.length * 3 / 4)
    var buffer = 0
    var bits = 0
    for (ch in clean) {
        val v = ALPHABET.indexOf(ch)
        if (v < 0) return null
        buffer = (buffer shl 6) or v
        bits += 6
        if (bits >= 8) {
            bits -= 8
            out.write((buffer shr bits) and 0xFF)
        }
    }
    return out.toByteArray()
}

/**
 * The user id (`sub` claim) inside an access token. The token is not verified here: it only tells
 * the chat which bubbles are the user's own; the server checks every request.
 */
fun jwtSubject(token: String?): String? {
    val payload = token?.split('.')?.getOrNull(1) ?: return null
    val bytes = decodeBase64Url(payload) ?: return null
    return runCatching {
        Json.parseToJsonElement(bytes.decodeToString()).jsonObject["sub"]?.jsonPrimitive?.contentOrNull
    }.getOrNull()?.takeIf { it.isNotBlank() }
}
