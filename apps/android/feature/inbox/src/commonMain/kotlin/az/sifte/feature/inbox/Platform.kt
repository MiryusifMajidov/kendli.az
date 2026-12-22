package az.sifte.feature.inbox

import org.koin.core.module.Module

/** The chat socket differs per platform. */
internal expect val inboxPlatformModule: Module
