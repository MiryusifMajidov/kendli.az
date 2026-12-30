plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.kotlin.serialization)
}

// Debug builds talk to the LIVE service by default, so the app works on a real phone: what you post there is public.
// Override with -Psifte.apiUrl=http://10.0.2.2:3000/api for a local API on the emulator.
val debugApiUrl: String = providers.gradleProperty("sifte.apiUrl").getOrElse("https://sifte.az/api")

// Debug only: pretend to be another build, to see the update screens (-Psifte.build=1).
val debugBuild: String? = providers.gradleProperty("sifte.build").orNull

// The upload key never enters git. Its four values come from ~/.gradle/gradle.properties (see docs/store/README.md);
// without them release builds still compile, unsigned.
fun signing(name: String): String? = providers.gradleProperty("sifte.upload.$name").orNull
val uploadStore = signing("storeFile")

android {
    namespace = "az.sifte.app"
    compileSdk {
        version = release(37) { minorApiLevel = 2 }
    }

    defaultConfig {
        applicationId = "az.sifte.app"
        minSdk = 24
        targetSdk = 36
        versionCode = 2
        versionName = "1.0.0"
    }

    androidResources {
        localeFilters += listOf("az", "ru")
        generateLocaleConfig = true
    }

    signingConfigs {
        if (uploadStore != null) {
            create("upload") {
                storeFile = file(uploadStore)
                storePassword = signing("storePassword")
                keyAlias = signing("keyAlias")
                keyPassword = signing("keyPassword")
            }
        }
    }

    buildTypes {
        debug {
            applicationIdSuffix = ".debug"
            buildConfigField("String", "API_URL", "\"$debugApiUrl\"")
            buildConfigField("long", "CLIENT_BUILD", debugBuild ?: "VERSION_CODE")
        }
        release {
            isMinifyEnabled = true
            signingConfig = signingConfigs.findByName("upload")
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            buildConfigField("String", "API_URL", "\"https://sifte.az/api\"")
            buildConfigField("long", "CLIENT_BUILD", "VERSION_CODE")
        }
    }
    buildFeatures {
        compose = true
        buildConfig = true
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    implementation(project(":core:ui"))
    implementation(project(":feature:feed"))
    implementation(project(":feature:listings"))
    implementation(project(":feature:detail"))
    implementation(project(":feature:auth"))
    implementation(project(":feature:post"))
    implementation(project(":feature:inbox"))
    implementation(project(":feature:profile"))
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.activity.compose)
    implementation(libs.androidx.appcompat)
    implementation(libs.androidx.splashscreen)
    implementation(platform(libs.koin.bom))
    implementation(libs.koin.android)
    implementation(libs.coil.network)
    implementation(libs.firebase.messaging)
}

dependencies {
    testImplementation(platform(libs.koin.bom))
    testImplementation(libs.koin.test)
    testImplementation(libs.datastore.preferences)
    testImplementation(libs.koin.test.junit4)
    testImplementation(libs.junit)
}
