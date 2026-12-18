import JSZip from 'jszip';

export interface AndroidProjectOptions {
  appName: string;
  packageName: string;
  webAppUrl: string;
  stripVietnameseByDefault: boolean;
}

export interface AndroidProjectFile {
  path: string;
  description: string;
  content: string;
}

function sanitizePackageName(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9.]/g, '')
    .replace(/\.{2,}/g, '.')
    .replace(/^\.+|\.+$/g, '');
  return cleaned.includes('.') ? cleaned : 'com.bandnav.freebridge';
}

export function buildAndroidProjectFiles(
  options: AndroidProjectOptions
): AndroidProjectFile[] {
  const appName = options.appName.trim() || 'BandNav Mi Band 10';
  const pkg = sanitizePackageName(options.packageName);
  const pkgPath = pkg.replace(/\./g, '/');
  const webUrl =
    options.webAppUrl.trim() ||
    (typeof window !== 'undefined' ? window.location.origin : 'https://bandnav.local');
  const stripDefault = options.stripVietnameseByDefault ? 'true' : 'false';

  const files: AndroidProjectFile[] = [
    {
      path: '.github/workflows/build-apk.yml',
      description: 'Tự động biên dịch file .apk miễn phí trên GitHub Actions (không cần cài Android Studio)',
      content: `name: Build BandNav Mi Band 10 APK

on:
  push:
    branches: [ main, master ]
  workflow_dispatch:

jobs:
  build-apk:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout source
        uses: actions/checkout@v4

      - name: Set up JDK 17
        uses: actions/setup-java@v4
        with:
          java-version: '17'
          distribution: 'temurin'

      - name: Set up Gradle 8.7
        uses: gradle/actions/setup-gradle@v4
        with:
          gradle-version: '8.7'

      - name: Build Debug APK
        run: gradle assembleDebug --no-daemon

      - name: Upload installable APK
        uses: actions/upload-artifact@v4
        with:
          name: BandNav-MiBand10-APK
          path: app/build/outputs/apk/debug/app-debug.apk
          retention-days: 30
`,
    },
    {
      path: 'settings.gradle.kts',
      description: 'Cấu hình kho thư viện Gradle (Google & Maven Central)',
      content: `pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "BandNavMiBand10"
include(":app")
`,
    },
    {
      path: 'build.gradle.kts',
      description: 'Cấu hình Android Gradle Plugin & Kotlin 2.0',
      content: `plugins {
    id("com.android.application") version "8.5.2" apply false
    id("org.jetbrains.kotlin.android") version "2.0.20" apply false
}
`,
    },
    {
      path: 'gradle.properties',
      description: 'Thiết lập bộ nhớ JVM & AndroidX cho quá trình đóng gói APK',
      content: `org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.useAndroidX=true
kotlin.code.style=official
android.nonTransitiveRClass=true
`,
    },
    {
      path: 'app/build.gradle.kts',
      description: 'Cấu hình ứng dụng mục tiêu Android 15 (SDK 35) cho Oppo Find X8 Global',
      content: `plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "${pkg}"
    compileSdk = 35

    defaultConfig {
        applicationId = "${pkg}"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0-free"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.webkit:webkit:1.11.0")
}
`,
    },
    {
      path: 'app/proguard-rules.pro',
      description: 'Quy tắc ProGuard cơ bản',
      content: `# Keep BandNav BLE and NotificationListener classes
-keep class ${pkg}.** { *; }
`,
    },
    {
      path: 'app/src/main/AndroidManifest.xml',
      description: 'Khai báo quyền Bluetooth 5.4, Đọc thông báo Google Maps & Dịch vụ nền cho ColorOS 15',
      content: `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
    <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />
    <uses-permission android:name="android.permission.BLUETOOTH" android:maxSdkVersion="30" />
    <uses-permission android:name="android.permission.BLUETOOTH_ADMIN" android:maxSdkVersion="30" />
    <uses-permission android:name="android.permission.BLUETOOTH_SCAN" />
    <uses-permission android:name="android.permission.BLUETOOTH_CONNECT" />
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_CONNECTED_DEVICE" />
    <uses-permission android:name="android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS" />
    <uses-permission android:name="android.permission.WAKE_LOCK" />

    <uses-feature
        android:name="android.hardware.bluetooth_le"
        android:required="true" />

    <application
        android:allowBackup="true"
        android:icon="@mipmap/ic_launcher"
        android:label="@string/app_name"
        android:supportsRtl="true"
        android:theme="@style/Theme.BandNav"
        android:usesCleartextTraffic="true">

        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:configChanges="orientation|screenSize|keyboardHidden">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>

        <service
            android:name=".MiBandBleService"
            android:enabled="true"
            android:exported="false"
            android:foregroundServiceType="connectedDevice" />

        <service
            android:name=".GoogleMapsNotificationListener"
            android:label="@string/listener_label"
            android:exported="true"
            android:permission="android.permission.BIND_NOTIFICATION_LISTENER_SERVICE">
            <intent-filter>
                <action android:name="android.service.notification.NotificationListenerService" />
            </intent-filter>
        </service>
    </application>
</manifest>
`,
    },
    {
      path: `app/src/main/java/${pkgPath}/MainActivity.kt`,
      description: 'Màn hình chính trên Oppo Find X8: cấp quyền ColorOS 15, kết nối Mi Band 10 & mở bản đồ BandNav',
      content: `package ${pkg}

import android.Manifest
import android.annotation.SuppressLint
import android.bluetooth.BluetoothManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.PowerManager
import android.provider.Settings
import android.text.TextUtils
import android.view.ViewGroup
import android.webkit.GeolocationPermissions
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat

class MainActivity : AppCompatActivity() {

    companion object {
        const val BANDNAV_WEB_URL = "${webUrl}"
    }

    private lateinit var statusText: TextView
    private lateinit var webView: WebView

    private val permissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) {
            refreshStatus()
            startBleBridgeService()
        }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor("#090B0E"))
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        }

        // Compact native ColorOS 15 bridge control bar
        val controlBar = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor("#11151C"))
            setPadding(36, 44, 36, 28)
        }

        val titleView = TextView(this).apply {
            text = "${appName} · Cầu nối G-Maps miễn phí"
            setTextColor(Color.WHITE)
            textSize = 15f
        }

        statusText = TextView(this).apply {
            setTextColor(Color.parseColor("#94A3B8"))
            textSize = 12f
            setPadding(0, 8, 0, 16)
        }

        val buttonRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
        }

        val btnPerms = Button(this).apply {
            text = "1. Quyền BLE"
            isAllCaps = false
            setOnClickListener { requestAllPermissions() }
        }

        val btnNotif = Button(this).apply {
            text = "2. Đọc G-Maps"
            isAllCaps = false
            setOnClickListener {
                startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
            }
        }

        val btnBattery = Button(this).apply {
            text = "3. Pin Oppo"
            isAllCaps = false
            setOnClickListener { requestBatteryExemption() }
        }

        val btnConnect = Button(this).apply {
            text = "Kết nối Band 10"
            isAllCaps = false
            setOnClickListener { connectBondedMiBand() }
        }

        buttonRow.addView(btnPerms)
        buttonRow.addView(btnNotif)
        buttonRow.addView(btnBattery)
        buttonRow.addView(btnConnect)

        controlBar.addView(titleView)
        controlBar.addView(statusText)
        controlBar.addView(buttonRow)

        webView = WebView(this).apply {
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                0,
                1f
            )
            setBackgroundColor(Color.parseColor("#090B0E"))
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.setGeolocationEnabled(true)
            settings.cacheMode = WebSettings.LOAD_DEFAULT
            webViewClient = WebViewClient()
            webChromeClient = object : WebChromeClient() {
                override fun onGeolocationPermissionsShowPrompt(
                    origin: String?,
                    callback: GeolocationPermissions.Callback?
                ) {
                    callback?.invoke(origin, true, false)
                }
            }
            loadUrl(BANDNAV_WEB_URL)
        }

        root.addView(controlBar)
        root.addView(webView)
        setContentView(root)

        refreshStatus()
    }

    override fun onResume() {
        super.onResume()
        refreshStatus()
    }

    private fun requestAllPermissions() {
        val perms = mutableListOf(Manifest.permission.ACCESS_FINE_LOCATION)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            perms.add(Manifest.permission.BLUETOOTH_SCAN)
            perms.add(Manifest.permission.BLUETOOTH_CONNECT)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            perms.add(Manifest.permission.POST_NOTIFICATIONS)
        }
        permissionLauncher.launch(perms.toTypedArray())
    }

    @SuppressLint("BatteryLife")
    private fun requestBatteryExemption() {
        val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
        if (!pm.isIgnoringBatteryOptimizations(packageName)) {
            val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
                data = Uri.parse("package:$packageName")
            }
            startActivity(intent)
        } else {
            Toast.makeText(this, "Oppo Find X8 đã cho phép chạy nền không giới hạn.", Toast.LENGTH_SHORT).show()
        }
    }

    @SuppressLint("MissingPermission")
    private fun connectBondedMiBand() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.BLUETOOTH_CONNECT)
            != PackageManager.PERMISSION_GRANTED
        ) {
            requestAllPermissions()
            return
        }

        val btManager = getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager
        val bonded = btManager.adapter?.bondedDevices.orEmpty()
        val band = bonded.firstOrNull { device ->
            val name = device.name?.lowercase().orEmpty()
            name.contains("band") || name.contains("xiaomi") || name.contains("mi smart")
        }

        if (band == null) {
            Toast.makeText(
                this,
                "Hãy ghép nối Mi Band 10 trong Mi Fitness trước, sau đó chạm lại nút này.",
                Toast.LENGTH_LONG
            ).show()
            return
        }

        val intent = Intent(this, MiBandBleService::class.java).apply {
            action = MiBandBleService.ACTION_CONNECT
            putExtra(MiBandBleService.EXTRA_MAC_ADDRESS, band.address)
            putExtra(MiBandBleService.EXTRA_DEVICE_NAME, band.name ?: "Xiaomi Smart Band 10")
        }
        ContextCompat.startForegroundService(this, intent)
        Toast.makeText(this, "Đang đồng bộ BLE với \${band.name}...", Toast.LENGTH_SHORT).show()
        refreshStatus()
    }

    private fun startBleBridgeService() {
        val intent = Intent(this, MiBandBleService::class.java)
        ContextCompat.startForegroundService(this, intent)
    }

    private fun isNotificationListenerEnabled(): Boolean {
        val flat = Settings.Secure.getString(contentResolver, "enabled_notification_listeners")
        if (TextUtils.isEmpty(flat)) return false
        val target = ComponentName(this, GoogleMapsNotificationListener::class.java).flattenToString()
        return flat.split(":").any { it.equals(target, ignoreCase = true) }
    }

    private fun refreshStatus() {
        val notifReady = isNotificationListenerEnabled()
        val bleReady = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            ContextCompat.checkSelfPermission(this, Manifest.permission.BLUETOOTH_CONNECT) ==
                PackageManager.PERMISSION_GRANTED
        } else true

        val connectedName = MiBandBleService.connectedDeviceName ?: "Chưa kết nối"
        statusText.text =
            "Đọc G-Maps: \${if (notifReady) "Đã bật" else "Chưa bật"} · Quyền BLE: \${if (bleReady) "OK" else "Thiếu"} · Mi Band: \$connectedName"
    }
}
`,
    },
    {
      path: `app/src/main/java/${pkgPath}/MiBandBleService.kt`,
      description: 'Dịch vụ nền Foreground BLE 5.4 giữ kết nối liên tục với Mi Band 10 và gửi chỉ dẫn rẽ + rung',
      content: `package ${pkg}

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.bluetooth.BluetoothGatt
import android.bluetooth.BluetoothGattCallback
import android.bluetooth.BluetoothGattCharacteristic
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothProfile
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.IBinder
import java.util.UUID

class MiBandBleService : Service() {

    companion object {
        const val CHANNEL_ID = "bandnav_ble_channel"
        const val ACTION_CONNECT = "com.bandnav.ACTION_CONNECT"
        const val ACTION_PUSH_NAV = "com.bandnav.ACTION_PUSH_NAV"
        const val EXTRA_MAC_ADDRESS = "extra_mac"
        const val EXTRA_DEVICE_NAME = "extra_device_name"
        const val EXTRA_NAV_TEXT = "extra_nav_text"
        const val EXTRA_VIBRATE_LEVEL = "extra_vibrate_level"

        val ANS_SERVICE_UUID: UUID = UUID.fromString("00001811-0000-1000-8000-00805f9b34fb")
        val NEW_ALERT_CHAR_UUID: UUID = UUID.fromString("00002a46-0000-1000-8000-00805f9b34fb")
        val IMM_ALERT_SERVICE_UUID: UUID = UUID.fromString("00001802-0000-1000-8000-00805f9b34fb")
        val ALERT_LEVEL_CHAR_UUID: UUID = UUID.fromString("00002a06-0000-1000-8000-00805f9b34fb")

        @Volatile
        var connectedDeviceName: String? = null
    }

    private var activeGatt: BluetoothGatt? = null

    override fun onCreate() {
        super.onCreate()
        createNotificationChannel()
        startForeground(1010, buildForegroundNotification("Sẵn sàng đồng bộ Google Maps -> Mi Band 10"))
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_CONNECT -> {
                val mac = intent.getStringExtra(EXTRA_MAC_ADDRESS)
                val name = intent.getStringExtra(EXTRA_DEVICE_NAME) ?: "Xiaomi Smart Band 10"
                if (!mac.isNullOrBlank()) {
                    connectToDevice(mac, name)
                }
            }
            ACTION_PUSH_NAV -> {
                val text = intent.getStringExtra(EXTRA_NAV_TEXT).orEmpty()
                val vibrate = intent.getIntExtra(EXTRA_VIBRATE_LEVEL, 0)
                if (text.isNotBlank()) {
                    pushAlertToMiBand(text, vibrate)
                }
            }
        }
        return START_STICKY
    }

    @SuppressLint("MissingPermission")
    private fun connectToDevice(macAddress: String, deviceName: String) {
        val btManager = getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager
        val device = btManager.adapter?.getRemoteDevice(macAddress) ?: return

        activeGatt?.close()
        activeGatt = device.connectGatt(this, true, object : BluetoothGattCallback() {
            override fun onConnectionStateChange(gatt: BluetoothGatt, status: Int, newState: Int) {
                if (newState == BluetoothProfile.STATE_CONNECTED) {
                    connectedDeviceName = deviceName
                    updateForegroundNotification("Đã kết nối BLE: \$deviceName")
                    gatt.discoverServices()
                } else if (newState == BluetoothProfile.STATE_DISCONNECTED) {
                    connectedDeviceName = null
                    updateForegroundNotification("Đang chờ kết nối lại \$deviceName...")
                }
            }
        })
    }

    @SuppressLint("MissingPermission")
    private fun pushAlertToMiBand(message: String, vibrateLevel: Int) {
        val gatt = activeGatt ?: return
        val ansService = gatt.getService(ANS_SERVICE_UUID)
        val alertChar = ansService?.getCharacteristic(NEW_ALERT_CHAR_UUID)
        if (alertChar != null) {
            val cleanBytes = message.take(48).toByteArray(Charsets.UTF_8)
            val payload = ByteArray(2 + cleanBytes.size)
            payload[0] = 0x05 // Category: SMS / Navigation Alert
            payload[1] = 0x01 // Alert count
            System.arraycopy(cleanBytes, 0, payload, 2, cleanBytes.size)
            writeCharacteristicCompat(gatt, alertChar, payload)
        }

        if (vibrateLevel > 0) {
            val immChar = gatt.getService(IMM_ALERT_SERVICE_UUID)
                ?.getCharacteristic(ALERT_LEVEL_CHAR_UUID)
            if (immChar != null) {
                val levelByte = if (vibrateLevel >= 2) 0x02.toByte() else 0x01.toByte()
                writeCharacteristicCompat(gatt, immChar, byteArrayOf(levelByte))
            }
        }
    }

    @SuppressLint("MissingPermission")
    private fun writeCharacteristicCompat(
        gatt: BluetoothGatt,
        characteristic: BluetoothGattCharacteristic,
        value: ByteArray
    ) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            gatt.writeCharacteristic(
                characteristic,
                value,
                BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT
            )
        } else {
            @Suppress("DEPRECATION")
            characteristic.value = value
            @Suppress("DEPRECATION")
            gatt.writeCharacteristic(characteristic)
        }
    }

    private fun createNotificationChannel() {
        val channel = NotificationChannel(
            CHANNEL_ID,
            "Đồng bộ chỉ đường Mi Band 10",
            NotificationManager.IMPORTANCE_LOW
        )
        val manager = getSystemService(NotificationManager::class.java)
        manager.createNotificationChannel(channel)
    }

    private fun buildForegroundNotification(content: String): Notification {
        return Notification.Builder(this, CHANNEL_ID)
            .setContentTitle("${appName}")
            .setContentText(content)
            .setSmallIcon(android.R.drawable.ic_dialog_map)
            .setOngoing(true)
            .build()
    }

    private fun updateForegroundNotification(content: String) {
        val manager = getSystemService(NotificationManager::class.java)
        manager.notify(1010, buildForegroundNotification(content))
    }

    override fun onBind(intent: Intent?): IBinder? = null

    @SuppressLint("MissingPermission")
    override fun onDestroy() {
        activeGatt?.close()
        connectedDeviceName = null
        super.onDestroy()
    }
}
`,
    },
    {
      path: `app/src/main/java/${pkgPath}/GoogleMapsNotificationListener.kt`,
      description: 'Tự động bắt thông báo chỉ đường khi mở Google Maps trên Oppo Find X8 (cơ chế G-Navigation miễn phí)',
      content: `package ${pkg}

import android.app.Notification
import android.content.Intent
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import androidx.core.content.ContextCompat
import java.text.Normalizer

class GoogleMapsNotificationListener : NotificationListenerService() {

    companion object {
        const val GOOGLE_MAPS_PACKAGE = "com.google.android.apps.maps"
        const val STRIP_VIETNAMESE_DEFAULT = ${stripDefault}
    }

    private var lastSignature: String = ""

    override fun onNotificationPosted(sbn: StatusBarNotification) {
        if (sbn.packageName != GOOGLE_MAPS_PACKAGE) return
        val extras = sbn.notification.extras ?: return

        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim().orEmpty()
        val text = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim().orEmpty()
        val subText = extras.getCharSequence(Notification.EXTRA_SUB_TEXT)?.toString()?.trim().orEmpty()
        if (title.isEmpty() && text.isEmpty()) return

        val rawCombined = buildString {
            append(title)
            if (text.isNotEmpty()) {
                if (isNotEmpty()) append(" · ")
                append(text)
            }
            if (subText.isNotEmpty()) {
                append(" (")
                append(subText)
                append(")")
            }
        }

        if (rawCombined == lastSignature) return
        lastSignature = rawCombined

        val formatted = if (STRIP_VIETNAMESE_DEFAULT) stripVietnamese(rawCombined) else rawCombined
        val vibrateLevel = computeHapticLevel(rawCombined)

        val pushIntent = Intent(this, MiBandBleService::class.java).apply {
            action = MiBandBleService.ACTION_PUSH_NAV
            putExtra(MiBandBleService.EXTRA_NAV_TEXT, formatted)
            putExtra(MiBandBleService.EXTRA_VIBRATE_LEVEL, vibrateLevel)
        }
        ContextCompat.startForegroundService(this, pushIntent)
    }

    private fun computeHapticLevel(text: String): Int {
        val lower = stripVietnamese(text).lowercase()
        if (lower.contains("den noi") || lower.contains("arrived")) return 2
        val meterMatch = Regex("(\\\\d+)\\\\s*m(?![a-zA-Z])").find(lower)
        val meters = meterMatch?.groupValues?.getOrNull(1)?.toIntOrNull()
        return when {
            meters != null && meters <= 60 -> 2
            meters != null && meters <= 200 -> 1
            else -> 0
        }
    }

    private fun stripVietnamese(input: String): String {
        val normalized = Normalizer.normalize(input, Normalizer.Form.NFD)
        return normalized
            .replace("\\\\p{InCombiningDiacriticalMarks}+".toRegex(), "")
            .replace('đ', 'd')
            .replace('Đ', 'D')
    }
}
`,
    },
    {
      path: 'app/src/main/res/values/strings.xml',
      description: 'Tên ứng dụng & nhãn dịch vụ tiếng Việt',
      content: `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">${appName}</string>
    <string name="listener_label">${appName} (Đọc chỉ đường Google Maps)</string>
</resources>
`,
    },
    {
      path: 'app/src/main/res/values/themes.xml',
      description: 'Giao diện tối chuẩn OLED cho Android 15',
      content: `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="Theme.BandNav" parent="Theme.AppCompat.NoActionBar">
        <item name="android:statusBarColor">#090B0E</item>
        <item name="android:navigationBarColor">#090B0E</item>
    </style>
</resources>
`,
    },
    {
      path: 'app/src/main/res/drawable/ic_bandnav_fg.xml',
      description: 'Biểu tượng vector mũi tên dẫn đường cho icon APK',
      content: `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <path
        android:fillColor="#0B0E14"
        android:pathData="M0,0h108v108h-108z" />
    <path
        android:fillColor="#38BDF8"
        android:pathData="M54,24 L78,78 L54,66 L30,78 Z" />
</vector>
`,
    },
    {
      path: 'app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml',
      description: 'Adaptive icon cho ColorOS 15 trên Oppo Find X8',
      content: `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@android:color/black" />
    <foreground android:drawable="@drawable/ic_bandnav_fg" />
</adaptive-icon>
`,
    },
    {
      path: 'README_BUILD_APK.md',
      description: 'Hướng dẫn 2 cách tạo file .apk cài đặt cho Oppo Find X8',
      content: `# Hướng dẫn tạo file APK cho ${appName} (Oppo Find X8 + Mi Band 10)

Gói dự án này chứa mã nguồn Android 15 (Kotlin + Gradle) hoàn chỉnh gồm:
- \`GoogleMapsNotificationListener.kt\`: Đọc trực tiếp chỉ đường khi bạn mở Google Maps gốc trên Oppo Find X8.
- \`MiBandBleService.kt\`: Dịch vụ nền Bluetooth LE giữ kết nối liên tục với Xiaomi Smart Band 10.
- \`MainActivity.kt\`: Nút cấp quyền ColorOS 15 + giao diện bản đồ BandNav.

## Cách 1: Tự động tạo file .apk bằng GitHub Actions (Không cần máy tính / Android Studio)
1. Tạo một repository mới (Public hoặc Private) trên GitHub.
2. Giải nén tệp ZIP này và tải toàn bộ thư mục lên repository đó (đảm bảo có thư mục \`.github/workflows/build-apk.yml\`).
3. Mở tab **Actions** trên GitHub → chọn workflow **Build BandNav Mi Band 10 APK** → chờ ~2 phút.
4. Khi chạy xong, tải mục **Artifacts → BandNav-MiBand10-APK** về Oppo Find X8, giải nén và cài file \`app-debug.apk\`.

## Cách 2: Build trực tiếp bằng Android Studio (Windows / macOS)
1. Mở Android Studio → chọn **Open** → chọn thư mục đã giải nén.
2. Chờ Gradle đồng bộ xong, chọn menu **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
3. File cài đặt nằm tại: \`app/build/outputs/apk/debug/app-debug.apk\`.
4. Chép file sang Oppo Find X8 và cài đặt.
`,
    },
  ];

  return files;
}

export async function downloadAndroidApkProjectZip(
  options: AndroidProjectOptions
): Promise<string> {
  const zip = new JSZip();
  const files = buildAndroidProjectFiles(options);

  for (const file of files) {
    zip.file(file.path, file.content);
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const fileName = 'BandNav-MiBand10-Android-APK-Project.zip';
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  return fileName;
}
