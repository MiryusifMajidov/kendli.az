package az.sifte.core.ui

import org.koin.core.module.dsl.viewModelOf
import org.koin.dsl.module

val uiModule = module {
    includes(photoModule)
    viewModelOf(::InboxBadgeViewModel)
}
