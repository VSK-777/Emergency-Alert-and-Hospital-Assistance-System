package net.vvit.csp.emergency_assistance_app

import android.Manifest
import android.annotation.SuppressLint
import android.app.NotificationManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationManager
import android.os.Handler
import android.os.Looper
import android.widget.Toast
import androidx.core.content.ContextCompat
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

/**
 * Handles action button presses directly on the Android system emergency notification shade.
 */
class MobileEmergencyActionReceiver : BroadcastReceiver() {

    companion object {
        const val ACTION_CANCEL_EMERGENCY = "net.vvit.csp.emergency.action.CANCEL_EMERGENCY"
        const val ACTION_ESCALATE_EMERGENCY = "net.vvit.csp.emergency.action.ESCALATE_EMERGENCY"
        const val ACTION_TRIGGER_TEST_NOTIFICATION = "net.vvit.csp.emergency.action.TRIGGER_TEST_NOTIFICATION"
    }

    override fun onReceive(context: Context, intent: Intent?) {
        val action = intent?.action ?: return

        if (action == ACTION_TRIGGER_TEST_NOTIFICATION) {
            val incidentId = intent.getStringExtra("incidentId") ?: "sim-mob-${System.currentTimeMillis()}"
            val reason = intent.getStringExtra("detectionReason") ?: "Sudden high-impact fall with rotational acceleration"
            val peakG = intent.getDoubleExtra("peakAccelG", 3.85)
            WearMessageListenerService.showNotification(context, incidentId, reason, peakG)
            return
        }

        val incidentId = intent.getStringExtra("incidentId") ?: return

        val notificationManager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
        notificationManager?.cancel(incidentId.hashCode())

        when (action) {
            ACTION_CANCEL_EMERGENCY -> {
                thread {
                    postCancellationToBackend(incidentId)
                }
                Handler(Looper.getMainLooper()).post {
                    Toast.makeText(context, "Safety Confirmed — Emergency Cancelled", Toast.LENGTH_LONG).show()
                }
            }

            ACTION_ESCALATE_EMERGENCY -> {
                val lastLocation = resolvePresentLocation(context)
                if (lastLocation == null) {
                    val launchSos = Intent(context, MainActivity::class.java).apply {
                        flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
                        putExtra("route", "/sos")
                        putExtra("incidentId", incidentId)
                    }
                    context.startActivity(launchSos)
                    return
                }
                thread {
                    postEscalationToBackend(context, incidentId, lastLocation)
                }
                Handler(Looper.getMainLooper()).post {
                    Toast.makeText(context, "Emergency Escalated — Responders & Hospital Alerted", Toast.LENGTH_LONG).show()
                }
            }
        }
    }

    @SuppressLint("MissingPermission")
    private fun resolvePresentLocation(context: Context): Location? {
        val hasFine = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
        val hasCoarse = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
        if (!hasFine && !hasCoarse) return null

        val lm = context.getSystemService(Context.LOCATION_SERVICE) as? LocationManager ?: return null
        val providers = listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER, LocationManager.PASSIVE_PROVIDER)
        var best: Location? = null
        for (provider in providers) {
            try {
                val loc = lm.getLastKnownLocation(provider)
                if (loc != null && (best == null || loc.time > best.time)) {
                    best = loc
                }
            } catch (_: Exception) {}
        }
        return best
    }

    private fun postCancellationToBackend(incidentId: String) {
        val endpoints = listOf(
            "https://emergency-alert-and-hospital-assistance.onrender.com/api/v1/emergencies/$incidentId/cancel",
            "http://10.0.2.2:8080/api/v1/emergencies/$incidentId/cancel"
        )
        for (endpoint in endpoints) {
            try {
                val url = URL(endpoint)
                val conn = url.openConnection() as HttpURLConnection
                conn.connectTimeout = 30000
                conn.readTimeout = 30000
                conn.requestMethod = "POST"
                conn.setRequestProperty("Content-Type", "application/json")
                conn.responseCode
                conn.disconnect()
                break
            } catch (_: Exception) {}
        }
    }

    private fun postEscalationToBackend(context: Context, incidentId: String, location: Location) {
        val prefs = context.getSharedPreferences("csp_triage_network_prefs", Context.MODE_PRIVATE)
        val deviceId = prefs.getString("device_id", null)?.trim()
        val deviceToken = prefs.getString("device_token", null)?.trim()
        if (deviceId.isNullOrEmpty() || deviceToken.isNullOrEmpty()) {
            Handler(Looper.getMainLooper()).post {
                val launchSos = Intent(context, MainActivity::class.java).apply {
                    flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
                    putExtra("route", "/sos")
                    putExtra("incidentId", incidentId)
                }
                context.startActivity(launchSos)
            }
            return
        }

        val endpoints = listOf(
            "https://emergency-alert-and-hospital-assistance.onrender.com/api/v1/emergencies",
            "http://10.0.2.2:8080/api/v1/emergencies"
        )
        val payload = """
            {
                "id": "$incidentId",
                "source": "MOBILE_SOS",
                "detectionReason": "Explicit SOS help requested from phone emergency notification",
                "detectionScore": 1.0,
                "latitude": ${location.latitude},
                "longitude": ${location.longitude}
            }
        """.trimIndent()

        for (endpoint in endpoints) {
            try {
                val url = URL(endpoint)
                val conn = url.openConnection() as HttpURLConnection
                conn.connectTimeout = 30000
                conn.readTimeout = 30000
                conn.requestMethod = "POST"
                conn.setRequestProperty("Content-Type", "application/json")
                conn.setRequestProperty("X-Device-Id", deviceId)
                conn.setRequestProperty("X-Device-Token", deviceToken)
                conn.doOutput = true
                val bytes = payload.toByteArray(Charsets.UTF_8)
                conn.outputStream.use { it.write(bytes) }
                conn.responseCode
                conn.disconnect()
                break
            } catch (_: Exception) {}
        }
    }
}
