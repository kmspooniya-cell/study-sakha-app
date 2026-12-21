package com.anonymous.agonpreview.admin

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.AccessibilityServiceInfo
import android.app.*
import android.app.admin.DeviceAdminReceiver
import android.app.admin.DevicePolicyManager
import android.app.usage.UsageStatsManager
import android.content.*
import android.content.pm.ServiceInfo
import android.os.*
import android.provider.Settings
import android.view.Gravity
import android.view.View
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.*
import com.facebook.react.bridge.ActivityEventListener
import com.facebook.react.uimanager.ViewManager
import android.util.Base64 as AndroidBase64
import org.json.JSONObject
import java.security.KeyFactory
import java.security.Signature
import java.security.spec.X509EncodedKeySpec

private const val UNINSTALL_RELEASE_PUBLIC_KEY_PEM = """
-----BEGIN PUBLIC KEY-----
MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE1wsS/gzuUU0xdBEk7aAVtRh6RtPn
cjV36BXYYEU4I9NDXjEFBdvL6wIHhwT4HQWH+ai7Jt4HwFpWJ8rIpRPvSg==
-----END PUBLIC KEY-----
"""

class StudySakhaAdminReceiver : DeviceAdminReceiver() {
    override fun onDisableRequested(context: Context, intent: Intent): CharSequence =
        "Study Sakha Uninstall Protection is active. Turn off protection inside Study Sakha first."
}

internal object UninstallGuardPrefs {
    private const val FILE_NAME = "ss_uninstall_guard_secure"

    fun prefs(context: Context): SharedPreferences {
        val key = MasterKey.Builder(context).setKeyScheme(MasterKey.KeyScheme.AES256_GCM).build()
        return EncryptedSharedPreferences.create(context, FILE_NAME, key,
            EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
            EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM)
    }

    fun isGuardEnabled(context: Context) = prefs(context).getBoolean("enabled", false)

    fun setGuardEnabled(context: Context, enabled: Boolean) {
        prefs(context).edit().putBoolean("enabled", enabled)
            .putString("last_verified_at", System.currentTimeMillis().toString()).apply()
    }

    fun setStudentUserId(context: Context, studentUserId: String) {
        prefs(context).edit().putString("student_user_id", studentUserId).apply()
    }

    fun usedNonces(context: Context): MutableSet<String> =
        prefs(context).getStringSet("used_release_nonces", emptySet())?.toMutableSet() ?: mutableSetOf()

    fun recordNonce(context: Context, nonce: String) {
        val recent = usedNonces(context)
        if (recent.size >= 100) {
            recent.remove(recent.first())
        }
        recent.add(nonce)
        prefs(context).edit().putStringSet("used_release_nonces", recent).apply()
    }
}

class UninstallProtectionModule(private val reactCtx: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactCtx), ActivityEventListener {
    companion object {
        private const val REQUEST_ADD_DEVICE_ADMIN = 8217
    }

    private var deviceAdminPromise: Promise? = null
    private var deviceAdminRequestPending = false

    init {
        reactCtx.addActivityEventListener(this)
    }

    override fun getName() = "UninstallProtectionModule"

    private val dpm get() = reactCtx.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager
    private val adminComponent get() = ComponentName(reactCtx, StudySakhaAdminReceiver::class.java)

    private fun isAccessibilityServiceEnabled(): Boolean {
        val am = reactCtx.getSystemService(Context.ACCESSIBILITY_SERVICE) as AccessibilityManager
        return am.getEnabledAccessibilityServiceList(AccessibilityServiceInfo.FEEDBACK_ALL_MASK).any {
            it.resolveInfo.serviceInfo.packageName == reactCtx.packageName &&
                it.resolveInfo.serviceInfo.name.contains("FocusAccessibilityGuard")
        }
    }

    private fun hasUsageAccess(): Boolean {
        val appOps = reactCtx.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
        val mode = appOps.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), reactCtx.packageName)
        return mode == AppOpsManager.MODE_ALLOWED
    }

    @ReactMethod fun getProtectionStatus(promise: Promise) {
        val prefs = UninstallGuardPrefs.prefs(reactCtx)
        promise.resolve(Arguments.createMap().apply {
            putBoolean("enabled", prefs.getBoolean("enabled", false))
            putBoolean("isDeviceAdmin", dpm.isAdminActive(adminComponent))
            putBoolean("isAccessibilityActive", isAccessibilityServiceEnabled())
            putBoolean("isUsageAccessActive", hasUsageAccess())
            putBoolean("inSafeMode", reactCtx.packageManager.isSafeMode)
            putBoolean("bootReceiverReady", true)
            putString("lastVerifiedAt", prefs.getString("last_verified_at", null))
        })
    }

    @ReactMethod fun requestDeviceAdmin(promise: Promise) {
        if (dpm.isAdminActive(adminComponent)) {
            promise.resolve(true)
            return
        }
        if (deviceAdminRequestPending) {
            promise.reject("DEVICE_ADMIN_REQUEST_PENDING", "A Device Administrator request is already open.")
            return
        }
        val activity = reactCtx.currentActivity
        if (activity == null) {
            promise.reject("NO_ACTIVITY", "Study Sakha cannot open Device Administrator settings right now.")
            return
        }
        val intent = Intent(DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN).apply {
            putExtra(DevicePolicyManager.EXTRA_DEVICE_ADMIN, adminComponent)
            putExtra(DevicePolicyManager.EXTRA_ADD_EXPLANATION, "Blocks direct uninstallation of Study Sakha from Home Screen and Play Store.")
        }
        deviceAdminPromise = promise
        deviceAdminRequestPending = true
        try {
            activity.startActivityForResult(intent, REQUEST_ADD_DEVICE_ADMIN)
        } catch (error: Throwable) {
            deviceAdminRequestPending = false
            deviceAdminPromise = null
            promise.reject("DEVICE_ADMIN_REQUEST_FAILED", error.message ?: "Could not open Device Administrator.")
        }
    }

    override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?) {
        if (requestCode != REQUEST_ADD_DEVICE_ADMIN) return
        deviceAdminRequestPending = false
        val promise = deviceAdminPromise
        deviceAdminPromise = null
        promise?.resolve(dpm.isAdminActive(adminComponent))
    }

    override fun onNewIntent(intent: Intent) = Unit

    @ReactMethod fun removeDeviceAdmin(promise: Promise) {
        if (UninstallGuardPrefs.isGuardEnabled(reactCtx)) { promise.reject("GUARD_ACTIVE", "Turn OFF Uninstall Protection first."); return }
        if (dpm.isAdminActive(adminComponent)) dpm.removeActiveAdmin(adminComponent)
        promise.resolve(true)
    }

    @ReactMethod fun openAccessibilitySettings(promise: Promise) {
        reactCtx.startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); promise.resolve(true)
    }

    @ReactMethod fun requestUsageAccess(promise: Promise) {
        reactCtx.startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); promise.resolve(true)
    }

    @ReactMethod fun enableLayeredGuard(studentUserId: String, promise: Promise) {
        if (!dpm.isAdminActive(adminComponent)) { promise.reject("ADMIN_REQUIRED", "Activate Device Administrator first."); return }
        if (!isAccessibilityServiceEnabled()) { promise.reject("ACCESSIBILITY_REQUIRED", "Enable Accessibility Guard first."); return }
        if (!hasUsageAccess()) { promise.reject("USAGE_ACCESS_REQUIRED", "Allow Usage Access first."); return }
        UninstallGuardPrefs.setStudentUserId(reactCtx, studentUserId)
        UninstallGuardPrefs.setGuardEnabled(reactCtx, true)
        val intent = Intent(reactCtx, UsageWatchdogService::class.java)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) reactCtx.startForegroundService(intent) else reactCtx.startService(intent)
        promise.resolve(true)
    }

    @ReactMethod fun disableLayeredGuard(signedReleaseToken: String, promise: Promise) {
        if (!verifySignedReleaseToken(signedReleaseToken)) {
            promise.reject("INVALID_RELEASE_TOKEN", "The release token is invalid or expired.")
            return
        }
        UninstallGuardPrefs.setGuardEnabled(reactCtx, false)
        reactCtx.stopService(Intent(reactCtx, UsageWatchdogService::class.java))
        if (dpm.isAdminActive(adminComponent)) dpm.removeActiveAdmin(adminComponent)
        promise.resolve(true)
    }

    @ReactMethod fun syncStudentUserId(studentUserId: String, promise: Promise) {
        UninstallGuardPrefs.setStudentUserId(reactCtx, studentUserId)
        promise.resolve(true)
    }

    private fun verifySignedReleaseToken(token: String): Boolean {
        return try {
            val parts = token.split('.')
            if (parts.size != 2) return false
            val payloadBytes = base64UrlDecode(parts[0])
            val signatureBytes = base64UrlDecode(parts[1])
            val publicPem = UNINSTALL_RELEASE_PUBLIC_KEY_PEM
                .replace("-----BEGIN PUBLIC KEY-----", "")
                .replace("-----END PUBLIC KEY-----", "")
                .replace(Regex("\\s"), "")
            val publicDer = AndroidBase64.decode(publicPem, AndroidBase64.NO_WRAP)
            val publicKey = KeyFactory.getInstance("EC").generatePublic(X509EncodedKeySpec(publicDer))
            val verifier = Signature.getInstance("SHA256withECDSA")
            verifier.initVerify(publicKey)
            verifier.update(payloadBytes)
            if (!verifier.verify(signatureBytes)) return false

            val payload = JSONObject(String(payloadBytes, Charsets.UTF_8))
            val exp = payload.optLong("exp", Long.MIN_VALUE)
            val nowSec = System.currentTimeMillis() / 1000
            if (exp < nowSec - 30) return false
            val iat = payload.optLong("iat", Long.MAX_VALUE)
            if (iat > nowSec + 30) return false
            if (payload.optString("iss") != "study-sakha") return false
            if (payload.optString("aud") != "uninstall-release") return false
            if (payload.optString("typ") != "uninstall-release") return false
            val cachedStudentUserId = UninstallGuardPrefs.prefs(reactCtx).getString("student_user_id", null)
            if (cachedStudentUserId.isNullOrBlank() || payload.optString("sub") != cachedStudentUserId) return false
            val nonce = payload.optString("jti")
            if (nonce.isBlank() || UninstallGuardPrefs.usedNonces(reactCtx).contains(nonce)) return false
            UninstallGuardPrefs.recordNonce(reactCtx, nonce)
            true
        } catch (_: Throwable) {
            false
        }
    }

    private fun base64UrlDecode(value: String): ByteArray =
        AndroidBase64.decode(value.replace('-', '+').replace('_', '/').padEnd((value.length + 3) / 4 * 4, '='),
            AndroidBase64.NO_WRAP)
}

class FocusAccessibilityGuard : AccessibilityService() {
    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (event?.eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED || !UninstallGuardPrefs.isGuardEnabled(this)) return
        val pkg = event.packageName?.toString() ?: return
        val cls = event.className?.toString() ?: ""
        val dpm = getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager
        val adminComponent = ComponentName(this, StudySakhaAdminReceiver::class.java)
        val isAdminActive = dpm.isAdminActive(adminComponent)
        val settingsTamper = pkg == "com.android.settings" && (
            (cls.contains("DeviceAdminAdd", true) && isAdminActive) ||
            (cls.contains("DeviceAdminSettings", true) && isAdminActive) ||
            cls.contains("InstalledAppDetails", true) || cls.contains("ManageApplications", true) ||
            (cls.contains("SubSettings", true) && containsStudySakhaText(rootInActiveWindow)))
        val packageInstaller = pkg == "com.google.android.packageinstaller" || pkg == "com.android.packageinstaller"
        if (settingsTamper || packageInstaller) {
            performGlobalAction(GLOBAL_ACTION_BACK)
            launchInbuiltLockOverlay(this)
        }
    }

    private fun containsStudySakhaText(node: android.view.accessibility.AccessibilityNodeInfo?): Boolean =
        node?.findAccessibilityNodeInfosByText("Study Sakha")?.isNotEmpty() == true

    override fun onInterrupt() {}

    companion object {
        fun launchInbuiltLockOverlay(context: Context) {
            val intent = Intent("com.anonymous.agonpreview.ACTION_SHOW_TAMPER_LOCK").apply {
                setPackage(context.packageName)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
            }
            context.startActivity(intent)
        }
    }
}

class UsageWatchdogService : Service() {
    private val handler = Handler(Looper.getMainLooper())
    private val runnable = object : Runnable {
        override fun run() {
            if (UninstallGuardPrefs.isGuardEnabled(this@UsageWatchdogService)) {
                checkForegroundPackage()
                handler.postDelayed(this, 1000L)
            } else stopSelf()
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        startForegroundNotification()
        handler.removeCallbacks(runnable)
        handler.post(runnable)
        return START_STICKY
    }

    private fun startForegroundNotification() {
        val channelId = "study_sakha_uninstall_protection"
        val manager = getSystemService(NotificationManager::class.java)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            manager.createNotificationChannel(NotificationChannel(channelId, "Study Sakha protection", NotificationManager.IMPORTANCE_LOW).apply {
                description = "Keeps uninstall protection monitoring active"
                setShowBadge(false)
            })
        }
        val notificationBuilder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Notification.Builder(this, channelId)
        } else {
            Notification.Builder(this)
        }
        val notification = notificationBuilder.setContentTitle("Study Sakha protection active")
            .setContentText("Uninstall protection monitoring is running")
            .setSmallIcon(android.R.drawable.ic_lock_lock).setOngoing(true).build()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(26041, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        } else startForeground(26041, notification)
    }

    private fun checkForegroundPackage() {
        val usm = getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
        val now = System.currentTimeMillis()
        val top = usm.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, now - 5000, now)
            ?.maxByOrNull { it.lastTimeUsed }?.packageName
        if (top == "com.google.android.packageinstaller" || top == "com.android.packageinstaller") {
            FocusAccessibilityGuard.launchInbuiltLockOverlay(this)
        }
    }

    override fun onDestroy() { handler.removeCallbacks(runnable); super.onDestroy() }
    override fun onBind(intent: Intent?) = null
}

class BootCompletedReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == Intent.ACTION_BOOT_COMPLETED && UninstallGuardPrefs.isGuardEnabled(context)) {
            val service = Intent(context, UsageWatchdogService::class.java)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) context.startForegroundService(service) else context.startService(service)
        }
    }
}

class TamperLockOverlayActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(64, 64, 64, 64)
            setBackgroundColor(0xFF0D121A.toInt())
        }
        root.addView(TextView(this).apply {
            text = "Uninstall Protection Active"
            textSize = 24f
            setTextColor(0xFFFFFFFF.toInt())
            gravity = Gravity.CENTER
        })
        root.addView(TextView(this).apply {
            text = "Turn off protection inside Study Sakha first"
            textSize = 16f
            setTextColor(0xFFBAC4D3.toInt())
            gravity = Gravity.CENTER
            setPadding(0, 24, 0, 24)
        })
        root.addView(Button(this).apply {
            text = "Return to Study Sakha"
            setOnClickListener {
                val launch = packageManager.getLaunchIntentForPackage(packageName)
                if (launch != null) startActivity(launch)
                finish()
            }
        })
        setContentView(root)
    }
}

class UninstallProtectionPackage : ReactPackage {
    override fun createNativeModules(ctx: ReactApplicationContext): List<NativeModule> = listOf(UninstallProtectionModule(ctx))
    override fun createViewManagers(ctx: ReactApplicationContext): List<ViewManager<*, *>> = emptyList()
}
