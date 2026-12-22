pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "sifte"
include(":app")
// The iPhone app: one framework with the shared screens, embedded by the Xcode project in apps/ios.
include(":ios")
include(":core:designsystem")
include(":core:model")
include(":core:network")
include(":core:navigation")
include(":core:ui")
include(":feature:feed")
include(":feature:listings")
include(":feature:detail")
include(":feature:auth")
include(":feature:post")
include(":feature:inbox")
include(":feature:profile")
