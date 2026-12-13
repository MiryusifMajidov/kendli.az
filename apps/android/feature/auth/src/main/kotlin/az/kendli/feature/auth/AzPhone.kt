package az.kendli.feature.auth

/**
 * Azerbaijani mobile numbers, the same rules as the API (apps/api/src/common/phone.ts).
 * Inside the screen the number is kept as its 9 local digits ("501234567"); "+994" is a fixed prefix.
 */
object AzPhone {
    /** Azercell, Bakcell, Nar, Naxtel. */
    val MOBILE_PREFIXES = listOf("10", "50", "51", "55", "60", "70", "77", "99")
    const val LOCAL_LENGTH = 9

    /**
     * Turns whatever was typed or pasted ("050 123 45 67", "+994 50 1234567", "501234567") into
     * up to 9 local digits. A leading trunk "0" and a pasted country code "994" are dropped.
     */
    fun sanitize(input: String): String {
        var digits = input.filter { it in '0'..'9' }.trimStart('0')
        // Only a full international number carries the country code: 994 + 9 digits (or 994 0 + 9 digits).
        if (digits.length >= LOCAL_LENGTH + 3 && digits.startsWith("994")) digits = digits.removePrefix("994").trimStart('0')
        return digits.take(LOCAL_LENGTH)
    }

    /** True when the first two digits are typed and they are not a mobile prefix. */
    fun hasWrongPrefix(local: String): Boolean = local.length >= 2 && local.take(2) !in MOBILE_PREFIXES

    fun isValid(local: String): Boolean =
        local.length == LOCAL_LENGTH && local.all { it in '0'..'9' } && local.take(2) in MOBILE_PREFIXES

    /** "+994501234567" for the API, or null when the number is not a valid AZ mobile. */
    fun toE164(local: String): String? = if (isValid(local)) "+994$local" else null

    /** Live formatting: "501234567" → "50 123 45 67"; partial input is grouped as far as typed. */
    fun format(local: String): String {
        val sb = StringBuilder()
        local.forEachIndexed { i, c ->
            if (i in SPACE_BEFORE) sb.append(' ')
            sb.append(c)
        }
        return sb.toString()
    }

    /** Cursor position in [format]ted text for a cursor after [offset] raw digits. */
    fun originalToFormatted(offset: Int): Int = offset + SPACE_BEFORE.count { offset > it }

    /** Raw digit position for a cursor at [offset] in the formatted text of [length] digits. */
    fun formattedToOriginal(offset: Int, length: Int): Int {
        val spacesBefore = SPACE_BEFORE.count { it < length && originalToFormatted(it) < offset }
        return (offset - spacesBefore).coerceIn(0, length)
    }

    /** A space goes before the digits at these indexes: 50·123·45·67. */
    private val SPACE_BEFORE = listOf(2, 5, 7)
}
