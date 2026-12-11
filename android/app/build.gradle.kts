plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.serialization")
    id("org.jetbrains.kotlin.plugin.compose")
}

android {
    namespace = "app.assistlink.companion"
    compileSdk = 35

    defaultConfig {
        applicationId = "app.assistlink.companion"
        minSdk = 26          // Android 8.0 — foreground service types are reliable
        targetSdk = 34       // Android 14 behaviour; MediaProjection FGS type required
        versionCode = 1
        versionName = "1.0.0"

        // Base URL of the AssistLink deployment. Override per build flavour.
        buildConfigField("String", "ASSISTLINK_BASE_URL", "\"https://assistlink.app\"")
        // WebSocket signalling endpoint (Supabase Realtime or self-hosted relay).
        buildConfigField("String", "SIGNALLING_URL", "\"wss://assistlink.app/realtime/v1/websocket\"")
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
        debug {
            applicationIdSuffix = ".debug"
            buildConfigField("String", "ASSISTLINK_BASE_URL", "\"http://10.0.2.2:3000\"")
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

    packaging {
        resources.excludes += setOf("/META-INF/{AL2.0,LGPL2.1}")
    }
}

// Kotlin compiler targets live on the kotlin extension, not inside android { }.
kotlin {
    compilerOptions {
        jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17)
    }
}

dependencies {
    // AndroidX core + Compose
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")
    implementation("androidx.lifecycle:lifecycle-service:2.8.7")
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation(platform("androidx.compose:compose-bom:2024.10.01"))
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended")
    implementation("androidx.compose.ui:ui-tooling-preview")
    debugImplementation("androidx.compose.ui:ui-tooling")

    // Coroutines
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")

    // Networking + serialization
    implementation("com.squareup.okhttp3:okhttp:4.12.0")
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.7.3")

    // WebRTC — official Google build
    implementation("io.getstream:stream-webrtc-android:1.1.3")

    // Secure credential storage for the session bearer token
    implementation("androidx.security:security-crypto:1.1.0-alpha06")

    // Local unit tests for the framework-independent logic
    testImplementation("junit:junit:4.13.2")
}
