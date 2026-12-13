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

rootProject.name = "kendli"
include(":app")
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
