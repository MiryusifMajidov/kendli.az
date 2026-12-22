package az.sifte.feature.inbox.logic

import java.util.TimeZone

actual fun systemZone(): Zone = TimeZone.getDefault().let { zone -> Zone { epochMs -> zone.getOffset(epochMs).toLong() } }
