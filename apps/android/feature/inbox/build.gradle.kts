plugins {
    alias(libs.plugins.kotlin.multiplatform)
    alias(libs.plugins.android.kmp.library)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.compose.multiplatform)
    alias(libs.plugins.kotlin.serialization)
}

kotlin {
    android {
        namespace = "az.sifte.feature.inbox"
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
            implementation(project(":core:ui"))
        }
        androidMain.dependencies {
            // Android ships org.json; the jar the client pulls in would clash with it.
            implementation(libs.socketio.client.get().toString()) { exclude(group = "org.json", module = "json") }
        }
        iosMain.dependencies {
            implementation(libs.ktor.client.darwin)
        }
        getByName("androidHostTest").dependencies {
            implementation(libs.junit)
            implementation(libs.kotlinx.coroutines.test)
            implementation(libs.ktor.client.okhttp)
            implementation(libs.mockk)
        }
    }
}

compose.resources {
    packageOfResClass = "az.sifte.feature.inbox.res"
    // The library comes in through :core:designsystem, which the default (auto) does not notice.
    generateResClass = always
}
