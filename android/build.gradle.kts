// Top-level build file for the AssistLink Android companion.
plugins {
    id("com.android.application") version "8.7.3" apply false
    id("org.jetbrains.kotlin.android") version "2.0.21" apply false
    id("org.jetbrains.kotlin.plugin.serialization") version "2.0.21" apply false
    // Kotlin 2.0 moved the Compose compiler into its own plugin. Its version
    // tracks Kotlin, so the two can never drift apart.
    id("org.jetbrains.kotlin.plugin.compose") version "2.0.21" apply false
}
