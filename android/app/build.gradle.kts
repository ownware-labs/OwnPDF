import groovy.json.JsonSlurper

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val repository = rootDir.parentFile
@Suppress("UNCHECKED_CAST")
val appVersion = (JsonSlurper().parse(repository.resolve("package.json")) as Map<String, Any>)["version"] as String
val webFiles = layout.buildDirectory.dir("web")

/** The web app, as "npm run android:web" builds it. Nothing in it is changed by hand. */
val copyWeb by tasks.registering(Sync::class) {
    val built = repository.resolve("dist-android")
    doFirst { require(built.resolve("index.html").isFile) { "Run \"npm run android:web\" first." } }
    from(built) {
        exclude("office/**")
        // The Android tools change the name of a ".gz" file. So it loses the ending here, and "appFile" knows that.
        rename { it.removeSuffix(".gz") }
    }
    from(repository) { include("LICENSE", "THIRD_PARTY_LICENSES.md") }
    into(webFiles)
}

android {
    namespace = "com.ownware.ownpdf"
    compileSdk = 36
    buildToolsVersion = "36.0.0"
    defaultConfig {
        // The name of the app for Android. It must never change: a phone would see another app.
        applicationId = "com.ownware.ownpdf"
        minSdk = 29
        targetSdk = 36
        versionName = appVersion
        versionCode = appVersion.split(".").fold(0) { sum, part -> sum * 100 + part.toInt() }
    }
    buildTypes {
        // The test app stands beside the real one on a phone.
        debug { applicationIdSuffix = ".test"; versionNameSuffix = "-test" }
    }
    sourceSets["main"].assets.srcDir(webFiles)
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    kotlinOptions { jvmTarget = "17" }
    buildFeatures { buildConfig = true }
    androidResources { localeFilters += listOf("en", "ms", "zh") }
}

tasks.named("preBuild") { dependsOn(copyWeb) }

dependencies { testImplementation("junit:junit:4.13.2") }
