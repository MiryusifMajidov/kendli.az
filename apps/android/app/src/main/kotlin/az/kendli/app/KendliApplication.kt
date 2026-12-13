package az.kendli.app

import android.app.Application
import az.kendli.core.network.KendliApi

/** Composition root. A DI framework (Hilt/Koin) comes in when there is more than one dependency graph to wire. */
class KendliApplication : Application() {
    val api: KendliApi by lazy { KendliApi(BuildConfig.API_URL) }
}
