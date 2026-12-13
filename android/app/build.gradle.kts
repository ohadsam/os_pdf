import groovy.json.JsonSlurper

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// Single source of truth for the version: web/version.json (bumped by scripts/bump-version.mjs).
val ver = JsonSlurper().parse(file("../../web/version.json")) as Map<*, *>

android {
    namespace = "com.ohadsam.pdfos"
    compileSdk = 34
    defaultConfig {
        applicationId = "com.ohadsam.pdfos"
        minSdk = 29
        targetSdk = 34
        versionCode = (ver["versionCode"] as Number).toInt()
        versionName = ver["version"] as String
    }
    // The committed shared key keeps in-place updates working (same key forever). CI may override it with KEYSTORE_* secrets.
    signingConfigs {
        create("shared") {
            storeFile = file(System.getenv("KEYSTORE_FILE") ?: "pdfos.keystore")
            storePassword = System.getenv("KEYSTORE_PASSWORD") ?: "pdfos-shared"
            keyAlias = System.getenv("KEY_ALIAS") ?: "pdfos"
            keyPassword = System.getenv("KEY_PASSWORD") ?: "pdfos-shared"
        }
    }
    buildTypes {
        debug { signingConfig = signingConfigs.getByName("shared") }
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("shared")
        }
    }
    // The shell packages the unchanged web app (PWA parity).
    sourceSets["main"].assets.srcDirs("../../web")
    packaging { resources.excludes += listOf("**/*.map", "**/LICENSE*") }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    lint { abortOnError = true; warningsAsErrors = false; checkReleaseBuilds = true }
}

dependencies {
    implementation("androidx.webkit:webkit:1.11.0")
    implementation("androidx.core:core-ktx:1.13.1")
    testImplementation("junit:junit:4.13.2")
}
