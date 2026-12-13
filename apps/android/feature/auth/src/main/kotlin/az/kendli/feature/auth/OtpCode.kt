package az.kendli.feature.auth

/** The 4-digit one-time code as typed, autofilled or pasted. */
object OtpCode {
    const val LENGTH = 4

    private val STANDALONE = Regex("""(?<!\d)\d{4}(?!\d)""")

    /**
     * Keeps at most [LENGTH] digits. A pasted message such as "kəndli.az kodunuz: 4821. 5 dəqiqə" contains other
     * numbers too, so a standalone 4-digit group wins over simply joining every digit.
     */
    fun clean(input: String): String {
        if (input.length > LENGTH) STANDALONE.find(input)?.let { return it.value }
        return input.filter { it in '0'..'9' }.take(LENGTH)
    }

    fun isComplete(code: String): Boolean = code.length == LENGTH && code.all { it in '0'..'9' }
}
