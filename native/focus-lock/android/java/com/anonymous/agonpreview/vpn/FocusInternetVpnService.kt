package com.anonymous.agonpreview.vpn

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Intent
import android.content.pm.PackageManager
import android.net.VpnService
import android.os.Build
import android.os.ParcelFileDescriptor
import android.os.SystemClock
import android.util.Log
import androidx.core.app.NotificationCompat
import com.anonymous.agonpreview.R
import java.io.FileInputStream
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicLong

class FocusInternetVpnService : VpnService() {
  private enum class ProtectionState { IDLE, PREPARING, ACTIVATING, PROTECTED, RECOVERING, PROTECTION_COMPROMISED, STOPPING, COMPLETED, FAILED }

  companion object {
    const val ACTION_START_OR_UPDATE = "com.anonymous.agonpreview.vpn.ACTION_START_OR_UPDATE"
    const val ACTION_STOP = "com.anonymous.agonpreview.vpn.ACTION_STOP"
    const val EXTRA_BLOCKED_PACKAGES = "blocked_packages"
    const val EXTRA_REQUEST_ID = "request_id"
    const val EXTRA_SESSION_ID = "session_id"
    const val EXTRA_TRIGGER = "trigger"
    private const val CHANNEL_ID = "study_sakha_internet_protection"
    private const val NOTIFICATION_ID = 4102
    @Volatile var isRunning = false; private set
    @Volatile var activeBlockedPackages: Set<String> = emptySet(); private set
    @Volatile var wasRevokedOrDisconnected = false; private set
    @Volatile var activeSessionId: String? = null; private set
    @Volatile var lastSuccessfulVerification: Long = 0L; private set
    @Volatile var protectionState: String = "IDLE"; private set
    @Volatile private var lastRequestId: Long = 0L
    private val requestSequence = AtomicLong(0L)
    fun nextRequestId(): Long = requestSequence.updateAndGet { previous -> maxOf(SystemClock.elapsedRealtimeNanos(), previous + 1L) }
    fun clearDisconnectedFlag() { wasRevokedOrDisconnected = false }
  }

  private var vpnInterface: ParcelFileDescriptor? = null
  private var drainThread: Thread? = null
  private val shouldRun = AtomicBoolean(false)
  private val tunnelGeneration = AtomicLong(0L)
  private val servicePrefs by lazy { getSharedPreferences("study_sakha_vpn_runtime", MODE_PRIVATE) }
  private var currentPackages: Set<String> = emptySet()
  private var state = ProtectionState.IDLE

  private fun transition(next: ProtectionState, trigger: String) {
    if (state == next) return
    Log.i("StudySakhaVpn", "state=${state.name}->${next.name} trigger=$trigger session=${activeSessionId ?: "none"} packages=${currentPackages.size}")
    state = next
    protectionState = next.name
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val requestId = intent?.getLongExtra(EXTRA_REQUEST_ID, 0L) ?: 0L
    if (requestId > 0L && requestId < lastRequestId) {
      Log.i("StudySakhaVpn", "ignored_stale_request request=$requestId latest=$lastRequestId")
      return START_STICKY
    }
    if (requestId > 0L) lastRequestId = requestId
    val trigger = intent?.getStringExtra(EXTRA_TRIGGER) ?: "SERVICE_RECREATION"
    val recoveredPackages = if (intent == null && servicePrefs.getBoolean("desired_enabled", false)) {
      servicePrefs.getStringSet("desired_packages", emptySet()).orEmpty()
    } else emptySet()
    when (intent?.action) {
      ACTION_STOP -> {
        val requestedSessionId = intent?.getStringExtra(EXTRA_SESSION_ID)
        val currentSessionId = activeSessionId ?: servicePrefs.getString("desired_session_id", null)
        if (requestedSessionId != null && currentSessionId != null && requestedSessionId != currentSessionId) {
          Log.i("StudySakhaVpn", "ignored_stale_stop request=$requestId currentSession=$currentSessionId requestedSession=$requestedSessionId")
          return START_STICKY
        }
        stopVpn(false, trigger)
        stopSelfResult(startId)
        return START_NOT_STICKY
      }
      ACTION_START_OR_UPDATE -> {
        val packages = (intent.getStringArrayListExtra(EXTRA_BLOCKED_PACKAGES) ?: arrayListOf())
          .filter { it.isNotBlank() && it != applicationContext.packageName }.toSet()
        activeSessionId = intent.getStringExtra(EXTRA_SESSION_ID)
        servicePrefs.edit().putBoolean("desired_enabled", true).putStringSet("desired_packages", packages).putString("desired_session_id", activeSessionId).apply()
        if (packages.isEmpty()) { stopVpn(false, trigger); stopSelfResult(startId); return START_NOT_STICKY }
        showNotification(packages.size)
        establish(packages, trigger)
        return START_STICKY
      }
      null -> {
        if (recoveredPackages.isEmpty()) return START_NOT_STICKY
        val attempts = servicePrefs.getInt("recovery_attempts", 0)
        if (attempts >= 3) {
          transition(ProtectionState.PROTECTION_COMPROMISED, "RECOVERY_LIMIT")
          InternetProtectionModule.emitVpnState("DISCONNECTED", "RECOVERY_LIMIT")
          return START_NOT_STICKY
        }
        servicePrefs.edit().putInt("recovery_attempts", attempts + 1).apply()
        activeSessionId = servicePrefs.getString("desired_session_id", null)
        showNotification(recoveredPackages.size)
        establish(recoveredPackages, "SERVICE_RECREATION")
        return START_STICKY
      }
    }
    return START_NOT_STICKY
  }

  private fun establish(packages: Set<String>, trigger: String) {
    synchronized(this) {
      if (isRunning && currentPackages == packages && vpnInterface != null) {
        lastSuccessfulVerification = System.currentTimeMillis()
        transition(ProtectionState.PROTECTED, "IDEMPOTENT_$trigger")
        InternetProtectionModule.emitVpnState("ACTIVE", "ALREADY_CONNECTED")
        return
      }
      transition(ProtectionState.PREPARING, trigger)
      closeTunnel()
    }
    try {
      transition(ProtectionState.ACTIVATING, trigger)
      val builder = Builder().setSession("Study Sakha Internet Protection")
        .addAddress("10.0.0.2", 32).addRoute("0.0.0.0", 0)
        .addAddress("fd00:1:fd00:1:fd00:1:fd00:1", 128).addRoute("::", 0)
        .addDnsServer("10.0.0.1").setBlocking(true)
      val validPackages = linkedSetOf<String>()
      packages.forEach { pkg -> try { builder.addAllowedApplication(pkg); validPackages.add(pkg) } catch (_: PackageManager.NameNotFoundException) {} }
      if (validPackages.isEmpty()) { stopVpn(false, "NO_VALID_PACKAGES"); stopSelf(); return }
      val pfd = builder.establish()
      if (pfd == null) { disconnected("ESTABLISH_FAILED"); stopSelf(); return }
      vpnInterface = pfd
      currentPackages = validPackages
      activeBlockedPackages = validPackages
      isRunning = true
      wasRevokedOrDisconnected = false
      lastSuccessfulVerification = System.currentTimeMillis()
      servicePrefs.edit().putInt("recovery_attempts", 0).apply()
      transition(ProtectionState.PROTECTED, "ESTABLISHED_$trigger")
      shouldRun.set(true)
      drainThread = Thread {
        val buffer = ByteArray(32767)
        val generation = tunnelGeneration.get()
        try {
          FileInputStream(pfd.fileDescriptor).use { input -> while (shouldRun.get() && generation == tunnelGeneration.get() && !Thread.currentThread().isInterrupted) { if (input.read(buffer) < 0) break } }
          if (shouldRun.get() && generation == tunnelGeneration.get()) disconnected("TUN_STREAM_CLOSED")
        } catch (_: Exception) {
          if (shouldRun.get() && generation == tunnelGeneration.get()) disconnected("TUN_STREAM_ERROR")
        }
      }.apply { name = "StudySakhaVpnBlackhole"; isDaemon = true; start() }
      InternetProtectionModule.emitVpnState("ACTIVE", "CONNECTED")
    } catch (error: Exception) { disconnected(error.message ?: "VPN_ERROR"); stopSelf() }
  }

  override fun onRevoke() { stopVpn(true, "VPN_REVOKED"); super.onRevoke(); stopSelf() }
  override fun onDestroy() {
    val wasRunning = isRunning
    closeTunnel(); isRunning = false
    if (wasRunning) {
      transition(ProtectionState.PROTECTION_COMPROMISED, "SERVICE_DESTROYED")
      InternetProtectionModule.emitVpnState("DISCONNECTED", "SERVICE_DESTROYED")
    }
    Log.i("StudySakhaVpn", "service_destroyed trigger=SERVICE_DESTROYED session=${activeSessionId ?: "none"}")
    super.onDestroy()
  }

  private fun disconnected(reason: String) { transition(ProtectionState.PROTECTION_COMPROMISED, reason); closeTunnel(); isRunning = false; currentPackages = emptySet(); activeBlockedPackages = emptySet(); wasRevokedOrDisconnected = true; InternetProtectionModule.emitVpnState("DISCONNECTED", reason) }
  private fun stopVpn(revoked: Boolean, trigger: String) { if (!revoked && !isRunning && currentPackages.isEmpty()) { servicePrefs.edit().putBoolean("desired_enabled", false).remove("desired_packages").remove("desired_session_id").apply(); transition(ProtectionState.IDLE, "IDEMPOTENT_$trigger"); return }; transition(if (revoked) ProtectionState.PROTECTION_COMPROMISED else ProtectionState.STOPPING, trigger); closeTunnel(); isRunning = false; currentPackages = emptySet(); activeBlockedPackages = emptySet(); activeSessionId = null; wasRevokedOrDisconnected = revoked; if (revoked) servicePrefs.edit().putBoolean("desired_enabled", false).remove("desired_packages").remove("desired_session_id").apply(); InternetProtectionModule.emitVpnState(if (revoked) "DISCONNECTED" else "INACTIVE", if (revoked) "REVOKED" else "STOPPED"); if (!revoked) transition(ProtectionState.COMPLETED, trigger); try { stopForeground(STOP_FOREGROUND_REMOVE) } catch (_: Exception) {} }
  private fun closeTunnel() { tunnelGeneration.incrementAndGet(); shouldRun.set(false); drainThread?.interrupt(); drainThread = null; try { vpnInterface?.close() } catch (_: Exception) {}; vpnInterface = null }
  private fun showNotification(count: Int) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) getSystemService(NotificationManager::class.java)?.createNotificationChannel(NotificationChannel(CHANNEL_ID, "Internet Protection", NotificationManager.IMPORTANCE_LOW))
    startForeground(NOTIFICATION_ID, NotificationCompat.Builder(this, CHANNEL_ID).setContentTitle("Study Sakha Internet Protection").setContentText("Blocking internet for $count selected app(s)").setSmallIcon(android.R.drawable.ic_lock_lock).setOngoing(true).setSilent(true).build())
  }
}
