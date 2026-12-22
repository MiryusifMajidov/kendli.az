plugins {
    alias(libs.plugins.kotlin.multiplatform)
    alias(libs.plugins.android.kmp.library)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.compose.multiplatform)
    alias(libs.plugins.kotlin.serialization)
}

kotlin {
    android {
        namespace = "az.sifte.core.ui"
        compileSdk {
            version = release(37) { minorApiLevel = 2 }
        }
        minSdk = 24
        compilerOptions { jvmTarget = org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17 }
        androidResources { enable = true }
        withHostTest {}
    }
    iosArm64()
    iosSimulatorArm64()

    sourceSets {
        commonMain.dependencies {
            api(project(":core:designsystem"))
            api(project(":core:model"))
            api(project(":core:network"))
            api(project(":core:navigation"))
            api(libs.cmp.navigation)
            api(libs.cmp.lifecycle.viewmodel)
            api(libs.cmp.lifecycle.runtime)
            api(libs.cmp.ui.backhandler)
            api(libs.coil.compose)
            implementation(libs.coil.network)
            api(libs.koin.compose.mp)
            api(libs.koin.compose.viewmodel)
        }
        androidMain.dependencies {
            api(libs.koin.compose)
            api(libs.koin.compose.navigation)
            api(libs.osmdroid)
        }
        getByName("androidHostTest").dependencies {
            implementation(libs.junit)
        }
    }
}

compose.resources {
    packageOfResClass = "az.sifte.core.ui.res"
    // The library comes in through :core:designsystem, which the default (auto) does not notice.
    generateResClass = always
}
