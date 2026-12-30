package com.anonymous.agonpreview.vpn

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Intent
import android.content.pm.PackageManager
import android.net.VpnService
import android.os.Build
import android.os.ParcelFileDescriptor
import androidx.core.app.NotificationCompat
import com.anonymous.agonpreview.R
import java.io.FileInputStream
import java.util.concurrent.atomic.AtomicBoolean

class FocusInternetVpnService : VpnService() {
  companion object {
    const val ACTION_START_OR_UPDATE = "com.anonymous.agonpreview.vpn.ACTION_START_OR_UPDATE"
    const val ACTION_STOP = "com.anonymous.agonpreview.vpn.ACTION_STOP"
    const val EXTRA_BLOCKED_PACKAGES = "blocked_packages"
    private const val CHANNEL_ID = "study_sakha_internet_protection"
    private const val NOTIFICATION_ID = 4102
    @Volatile var isRunning = false; private set
    @Volatile var activeBlockedPackages: Set<String> = emptySet(); private set
    @Volatile var wasRevokedOrDisconnected = false; private set
    fun clearDisconnectedFlag() { wasRevokedOrDisconnected = false }
  }

  private var vpnInterface: ParcelFileDescriptor? = null
  private var drainThread: Thread? = null
  private val shouldRun = AtomicBoolean(false)

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    when (intent?.action) {
      ACTION_STOP -> { stopVpn(false); stopSelf(); return START_NOT_STICKY }
      ACTION_START_OR_UPDATE -> {
        val packages = (intent.getStringArrayListExtra(EXTRA_BLOCKED_PACKAGES) ?: arrayListOf())
          .filter { it.isNotBlank() && it != applicationContext.packageName }.toSet()
        if (packages.isEmpty()) { stopVpn(false); stopSelf(); return START_NOT_STICKY }
        showNotification(packages.size)
        establish(packages)
        return START_STICKY
      }
    }
    return START_NOT_STICKY
  }

  private fun establish(packages: Set<String>) {
    closeTunnel()
    try {
      val builder = Builder().setSession("Study Sakha Internet Protection")
        .addAddress("10.0.0.2", 32).addRoute("0.0.0.0", 0)
        .addAddress("fd00:1:fd00:1:fd00:1:fd00:1", 128).addRoute("::", 0)
        .addDnsServer("10.0.0.1").setBlocking(true)
      var count = 0
      packages.forEach { pkg -> try { builder.addAllowedApplication(pkg); count++ } catch (_: PackageManager.NameNotFoundException) {} }
      if (count == 0) { stopVpn(false); stopSelf(); return }
      val pfd = builder.establish()
      if (pfd == null) { disconnected("ESTABLISH_FAILED"); stopSelf(); return }
      vpnInterface = pfd
      activeBlockedPackages = packages
      isRunning = true
      wasRevokedOrDisconnected = false
      shouldRun.set(true)
      drainThread = Thread {
        val buffer = ByteArray(32767)
        try { FileInputStream(pfd.fileDescriptor).use { input -> while (shouldRun.get() && !Thread.currentThread().isInterrupted) { if (input.read(buffer) < 0) break } } } catch (_: Exception) { }
      }.apply { name = "StudySakhaVpnBlackhole"; isDaemon = true; start() }
      InternetProtectionModule.emitVpnState("ACTIVE", "CONNECTED")
    } catch (error: Exception) { disconnected(error.message ?: "VPN_ERROR"); stopSelf() }
  }

  override fun onRevoke() { stopVpn(true); super.onRevoke(); stopSelf() }
  override fun onDestroy() { closeTunnel(); isRunning = false; super.onDestroy() }

  private fun disconnected(reason: String) { closeTunnel(); isRunning = false; activeBlockedPackages = emptySet(); wasRevokedOrDisconnected = true; InternetProtectionModule.emitVpnState("DISCONNECTED", reason) }
  private fun stopVpn(revoked: Boolean) { closeTunnel(); isRunning = false; activeBlockedPackages = emptySet(); wasRevokedOrDisconnected = revoked; InternetProtectionModule.emitVpnState(if (revoked) "DISCONNECTED" else "INACTIVE", if (revoked) "REVOKED" else "STOPPED"); try { stopForeground(STOP_FOREGROUND_REMOVE) } catch (_: Exception) {} }
  private fun closeTunnel() { shouldRun.set(false); drainThread?.interrupt(); drainThread = null; try { vpnInterface?.close() } catch (_: Exception) {}; vpnInterface = null }
  private fun showNotification(count: Int) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) getSystemService(NotificationManager::class.java)?.createNotificationChannel(NotificationChannel(CHANNEL_ID, "Internet Protection", NotificationManager.IMPORTANCE_LOW))
    startForeground(NOTIFICATION_ID, NotificationCompat.Builder(this, CHANNEL_ID).setContentTitle("Study Sakha Internet Protection").setContentText("Blocking internet for $count selected app(s)").setSmallIcon(android.R.drawable.ic_lock_lock).setOngoing(true).setSilent(true).build())
  }
}
