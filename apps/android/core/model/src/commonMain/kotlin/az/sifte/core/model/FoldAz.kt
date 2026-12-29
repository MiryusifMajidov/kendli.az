package az.sifte.core.model

/** Lower case without Azerbaijani letters, so a search for "seki" finds "Şəki" on any keyboard. */
fun foldAz(s: String): String = s.lowercase()
    .replace('ə', 'e').replace('ş', 's').replace('ç', 'c').replace('ğ', 'g')
    // "İ".lowercase() gives "i" + a combining dot above; drop the dot.
    .replace('ı', 'i').replace('ö', 'o').replace('ü', 'u').replace("\u0307", "")
