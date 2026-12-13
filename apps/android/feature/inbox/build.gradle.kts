plugins {
    alias(libs.plugins.android.library)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.kotlin.serialization)
}

android {
    namespace = "az.kendli.feature.inbox"
    compileSdk {
        version = release(37) { minorApiLevel = 2 }
    }
    defaultConfig { minSdk = 24 }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    implementation(project(":core:ui"))
    // Android ships org.json; the jar the client pulls in would clash with it.
    implementation(libs.socketio.client) { exclude(group = "org.json", module = "json") }
    testImplementation(libs.junit)
    testImplementation(libs.kotlinx.coroutines.test)
}
