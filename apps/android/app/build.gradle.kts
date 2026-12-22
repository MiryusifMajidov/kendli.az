plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.kotlin.serialization)
}

// Debug builds talk to the staging server by default so the app works on a real phone.
// Override with -Psifte.apiUrl=http://10.0.2.2:3000/api for a local API on the emulator.
val debugApiUrl: String = providers.gradleProperty("sifte.apiUrl").getOrElse("http://201.58.231.39/api")

android {
    namespace = "az.sifte.app"
    compileSdk {
        version = release(37) { minorApiLevel = 2 }
    }

    defaultConfig {
        applicationId = "az.sifte.app"
        minSdk = 24
        targetSdk = 36
        versionCode = 1
        versionName = "0.1.0"
    }

    androidResources {
        localeFilters += listOf("az", "ru")
        generateLocaleConfig = true
    }

    buildTypes {
        debug {
            applicationIdSuffix = ".debug"
            buildConfigField("String", "API_URL", "\"$debugApiUrl\"")
        }
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            buildConfigField("String", "API_URL", "\"https://sifte.az/api\"")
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
}

dependencies {
    testImplementation(platform(libs.koin.bom))
    testImplementation(libs.koin.test)
    testImplementation(libs.datastore.preferences)
    testImplementation(libs.koin.test.junit4)
    testImplementation(libs.junit)
}
