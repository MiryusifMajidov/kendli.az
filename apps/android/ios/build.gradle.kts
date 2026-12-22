plugins {
    alias(libs.plugins.kotlin.multiplatform)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.compose.multiplatform)
    alias(libs.plugins.kotlin.serialization)
}

kotlin {
    listOf(iosArm64(), iosSimulatorArm64()).forEach { target ->
        target.binaries.framework {
            baseName = "SifteShared"
            isStatic = true
            binaryOption("bundleId", "az.sifte.shared")
        }
    }

    sourceSets {
        iosMain.dependencies {
            implementation(project(":core:ui"))
            implementation(project(":feature:feed"))
            implementation(project(":feature:auth"))
            implementation(project(":feature:listings"))
            implementation(project(":feature:detail"))
            implementation(project(":feature:post"))
            implementation(project(":feature:inbox"))
            implementation(project(":feature:profile"))
            implementation(libs.ktor.client.core)
            implementation(libs.coil.network)
        }
    }
}

compose.resources {
    packageOfResClass = "az.sifte.ios.res"
    generateResClass = always
}
