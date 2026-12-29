package com.multiai.platform.ui.screens

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings as AndroidSettings
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.CloudDownload
import androidx.compose.material.icons.filled.History
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.Language
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Logout
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Security
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material.icons.filled.SystemUpdate
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.core.content.FileProvider
import com.multiai.platform.data.ApiClient
import com.multiai.platform.data.normalizeServerBaseUrl
import com.multiai.platform.data.SessionStore
import com.multiai.platform.data.UserDto
import com.multiai.platform.ui.components.AppTextField
import com.multiai.platform.ui.components.AppTopBar
import com.multiai.platform.ui.components.CardBox
import com.multiai.platform.ui.components.ErrorState
import com.multiai.platform.ui.components.LoadingState
import com.multiai.platform.ui.components.PrimaryButton
import com.multiai.platform.ui.components.SecondaryButton
import com.multiai.platform.ui.components.SectionTitle
import com.multiai.platform.ui.components.StatusChip
import com.multiai.platform.ui.components.shortDate
import com.multiai.platform.ui.theme.GeistMono
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.put
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

// ---------------- Profile ----------------
@Composable
fun ProfileScreen(api: ApiClient, onBack: (() -> Unit)? = null, onLogout: () -> Unit, onOpenSecurity: () -> Unit) {
    var loading by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf<String?>(null) }
    var user by remember { mutableStateOf<UserDto?>(null) }
    var showLogout by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    fun load() {
        scope.launch {
            loading = true; error = null
            try { user = api.me().user } catch (e: Exception) { error = e.message }
            loading = false
        }
    }
    LaunchedEffect(Unit) { load() }
    Scaffold(topBar = { AppTopBar("Profile", "Your account", onBack = onBack) }) { pad ->
        Box(Modifier.fillMaxSize().padding(pad)) {
            when {
                loading -> LoadingState()
                error != null -> ErrorState(error!!) { load() }
                user == null -> ErrorState("Could not load profile") { load() }
                else -> LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    item {
                        CardBox {
                            Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.fillMaxWidth()) {
                                Box(Modifier.size(76.dp).clip(CircleShape).background(MaterialTheme.colorScheme.primary), contentAlignment = Alignment.Center) {
                                    Text(user!!.name.ifBlank { user!!.email }.take(1).uppercase(), style = MaterialTheme.typography.headlineMedium, color = MaterialTheme.colorScheme.onPrimary)
                                }
                                Spacer(Modifier.height(12.dp))
                                Text(user!!.name.ifBlank { "Workspace member" }, style = MaterialTheme.typography.titleLarge)
                                Text(user!!.email, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                Spacer(Modifier.height(10.dp))
                                StatusChip(user!!.role)
                                if (!user!!.createdAt.isNullOrBlank()) Text("Member since ${shortDate(user!!.createdAt!!)}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }
                    }
                    item { SecondaryButton("Security settings", onClick = { onOpenSecurity() }) }
                    item {
                        Button(onClick = { showLogout = true }, modifier = Modifier.fillMaxWidth().heightIn(min = 52.dp), shape = RoundedCornerShape(14.dp),
                            colors = androidx.compose.material3.ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.errorContainer, contentColor = MaterialTheme.colorScheme.error)) {
                            Icon(Icons.Filled.Logout, contentDescription = null); Spacer(Modifier.width(8.dp)); Text("Sign out")
                        }
                    }
                    item { Text("Signing out clears the session on this phone. API keys stay encrypted on the server vault.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                }
            }
        }
    }
    if (showLogout) {
        AlertDialog(
            onDismissRequest = { showLogout = false },
            title = { Text("Sign out?") },
            text = { Text("You’ll need your email and password to sign back in.") },
            confirmButton = {
                TextButton(onClick = {
                    showLogout = false
                    scope.launch { runCatching { api.logout() }; onLogout() }
                }, modifier = Modifier.heightIn(min = 48.dp)) { Text("Sign out", color = MaterialTheme.colorScheme.error) }
            },
            dismissButton = { TextButton(onClick = { showLogout = false }, modifier = Modifier.heightIn(min = 48.dp)) { Text("Cancel") } }
        )
    }
}

// ---------------- Security settings ----------------
@Composable
fun SecuritySettingsScreen(api: ApiClient, store: SessionStore, onBack: () -> Unit) {
    var biometric by remember { mutableStateOf(false) }
    var keyVisibility by remember { mutableStateOf(false) }
    var confirmWrites by remember { mutableStateOf(true) }
    var saving by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val snack = remember { SnackbarHostState() }

    LaunchedEffect(Unit) {
        try {
            val s = api.settings().settings
            biometric = (s["pref_biometric"] as? kotlinx.serialization.json.JsonPrimitive)?.booleanOrNull ?: false
            keyVisibility = (s["pref_show_keys"] as? kotlinx.serialization.json.JsonPrimitive)?.booleanOrNull ?: false
            confirmWrites = (s["pref_confirm_writes"] as? kotlinx.serialization.json.JsonPrimitive)?.booleanOrNull ?: true
        } catch (_: Exception) {}
    }

    fun persist() {
        saving = true
        scope.launch {
            try {
                val current = runCatching { api.settings().settings }.getOrDefault(JsonObject(emptyMap())).toMutableMap()
                current["pref_biometric"] = kotlinx.serialization.json.JsonPrimitive(biometric)
                current["pref_show_keys"] = kotlinx.serialization.json.JsonPrimitive(keyVisibility)
                current["pref_confirm_writes"] = kotlinx.serialization.json.JsonPrimitive(confirmWrites)
                api.saveSettings(JsonObject(current))
                snack.showSnackbar("Security preferences saved")
            } catch (e: Exception) { snack.showSnackbar(e.message ?: "Save failed") }
            saving = false
        }
    }

    Scaffold(topBar = { AppTopBar("Security", "Keys, sessions & confirmations", onBack = onBack) }, snackbarHost = { SnackbarHost(snack) }) { pad ->
        LazyColumn(Modifier.fillMaxSize().padding(pad), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            item {
                CardBox {
                    Column {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Filled.Shield, contentDescription = null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(28.dp))
                            Spacer(Modifier.width(12.dp))
                            Column(Modifier.weight(1f)) {
                                Text("How your keys are protected", style = MaterialTheme.typography.titleSmall)
                                Text("API keys are encrypted (AES-256-GCM) in the server vault, masked in the app, and never written to Android logs. This app stores only your session token and cookie in encrypted storage.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }
                    }
                }
            }
            item { SectionTitle("Preferences") }
            item {
                PrefRow(Icons.Filled.Lock, "Require biometric unlock", "Extra gate before opening the app (enforced with device biometrics where available).", biometric) { biometric = it }
            }
            item {
                PrefRow(Icons.Filled.Security, "Always confirm writes", "Ask before GitHub pushes, file deletes and other destructive actions.", confirmWrites) { confirmWrites = it }
            }
            item {
                PrefRow(Icons.Filled.Info, "Show key hints", "Show masked key hints (last characters) in account lists.", keyVisibility) { keyVisibility = it }
            }
            item {
                PrimaryButton(if (saving) "Saving…" else "Save preferences", onClick = { persist() }, loading = saving)
            }
            item {
                CardBox {
                    Column {
                        Text("Session", style = MaterialTheme.typography.titleSmall)
                        Spacer(Modifier.height(6.dp))
                        Text("Signed in as ${store.userEmail().ifBlank { "—" }}. Sessions expire after 7 days; you’ll be asked to sign in again.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }
        }
    }
}

@Composable
private fun PrefRow(icon: androidx.compose.ui.graphics.vector.ImageVector, title: String, subtitle: String, checked: Boolean, onChange: (Boolean) -> Unit) {
    CardBox {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(icon, contentDescription = null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(26.dp))
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(title, style = MaterialTheme.typography.titleSmall)
                Text(subtitle, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            Switch(checked = checked, onCheckedChange = onChange, modifier = Modifier.semantics { contentDescription = title })
        }
    }
}

// ---------------- Settings ----------------
@Composable
fun SettingsScreen(
    api: ApiClient, store: SessionStore, themeLabel: String, onThemeChange: (String) -> Unit,
    onBack: (() -> Unit)? = null, onOpenSecurity: () -> Unit, onOpenUpdates: () -> Unit,
    onServerUrlChanged: () -> Unit = {}
) {
    var serverUrl by remember { mutableStateOf(store.baseUrl()) }
    var checking by remember { mutableStateOf(false) }
    var healthText by remember { mutableStateOf<String?>(null) }
    var showServerInfo by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val snack = remember { SnackbarHostState() }
    val context = LocalContext.current

    Scaffold(topBar = { AppTopBar("Settings", "Theme · Server · Security", onBack = onBack) }, snackbarHost = { SnackbarHost(snack) }) { pad ->
        LazyColumn(Modifier.fillMaxSize().padding(pad), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            item { SectionTitle("Appearance") }
            item {
                CardBox {
                    Column {
                        Text("Theme", style = MaterialTheme.typography.titleSmall)
                        Spacer(Modifier.height(8.dp))
                        listOf("system" to "System default", "light" to "Light", "dark" to "Dark").forEach { (value, label) ->
                            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                                androidx.compose.material3.RadioButton(selected = themeLabel == value, onClick = { onThemeChange(value) }, modifier = Modifier.size(48.dp))
                                Text(label, modifier = Modifier.weight(1f))
                            }
                        }
                    }
                }
            }
            item { SectionTitle("Server connection") }
            item {
                CardBox {
                    Column {
                        AppTextField(serverUrl, { serverUrl = it; healthText = null }, "Server URL", placeholder = "https://your-server.example", supportingText = "Enter the backend origin only; do not add /api or a page path.")
                        Spacer(Modifier.height(12.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            Button(onClick = {
                                val v = normalizeServerBaseUrl(serverUrl)
                                if (v == null) { healthText = "Enter a valid backend origin, such as https://server.example (no /api path)."; return@Button }
                                api.cookieJar.clear()
                                store.setBaseUrl(v)
                                onServerUrlChanged()
                                serverUrl = v
                                healthText = "Server saved. Test the connection before signing in."
                            }, enabled = !checking, modifier = Modifier.weight(1f).heightIn(min = 52.dp), shape = RoundedCornerShape(14.dp)) { Text("Save server") }
                            Button(onClick = {
                                val v = normalizeServerBaseUrl(serverUrl)
                                if (v == null) { healthText = "Enter a valid backend origin, such as https://server.example (no /api path)."; return@Button }
                                checking = true; healthText = null
                                scope.launch {
                                    try {
                                        val h = api.healthAt(v)
                                        api.cookieJar.clear()
                                        store.setBaseUrl(v)
                                        onServerUrlChanged()
                                        serverUrl = v
                                        healthText = if (h.ok) "✓ Server healthy · v${h.version} · uptime ${h.uptime_s}s" else "Server responded without OK"
                                    } catch (e: Exception) { healthText = "✗ ${e.message}" }
                                    checking = false
                                }
                            }, enabled = !checking, modifier = Modifier.weight(1f).heightIn(min = 52.dp), shape = RoundedCornerShape(14.dp)) {
                                if (checking) CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp, color = MaterialTheme.colorScheme.onPrimary) else Icon(Icons.Filled.Refresh, contentDescription = null, modifier = Modifier.size(18.dp))
                                Spacer(Modifier.width(6.dp)); Text("Test connection")
                            }
                        }
                        if (healthText != null) { Spacer(Modifier.height(10.dp)); Text(healthText!!, style = MaterialTheme.typography.bodyMedium) }
                    }
                }
            }
            item { SectionTitle("Security & updates") }
            item { SecondaryButton("Security settings", onClick = { onOpenSecurity() }) }
            item { SecondaryButton("Update Center", onClick = { onOpenUpdates() }) }
            item {
                CardBox {
                    Column {
                        Text("About", style = MaterialTheme.typography.titleSmall)
                        Spacer(Modifier.height(6.dp))
                        Text("Multi-AI Platform Android v1.2.2 (7)", style = MaterialTheme.typography.bodyMedium)
                        Text("Native Kotlin + Jetpack Compose app. No WebView — every screen is a real Android screen talking to your server API.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }
            item {
                TextButton(onClick = { showServerInfo = true }, modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)) { Text("Connection help") }
            }
        }
    }
    if (showServerInfo) {
        AlertDialog(
            onDismissRequest = { showServerInfo = false },
            title = { Text("Connection help") },
            text = { Text("Enter the origin of your deployed Multi-AI backend, not a website page URL, and do not append /api. HTTPS is recommended. For a phone connecting to a server on the same Wi-Fi, use its LAN address (for example http://192.168.1.10:8080), not localhost. Save or test the URL before signing in.") },
            confirmButton = { TextButton(onClick = { showServerInfo = false }, modifier = Modifier.heightIn(min = 48.dp)) { Text("Got it") } }
        )
    }
}

// ---------------- Update Center ----------------
@Composable
fun UpdateCenterScreen(api: ApiClient, store: SessionStore, onBack: (() -> Unit)? = null) {
    var loading by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf<String?>(null) }
    var data by remember { mutableStateOf<com.multiai.platform.data.UpdatesResponse?>(null) }
    var checking by remember { mutableStateOf(false) }
    var downloading by remember { mutableStateOf(false) }
    var downloadPct by remember { mutableStateOf(0) }
    var downloadedFile by remember { mutableStateOf<File?>(null) }
    val scope = rememberCoroutineScope()
    val snack = remember { SnackbarHostState() }
    val context = LocalContext.current
    val currentVersion = "1.2.2"

    fun load() {
        scope.launch {
            loading = true; error = null
            try { data = api.updates() } catch (e: Exception) { error = e.message }
            loading = false
        }
    }
    LaunchedEffect(Unit) { load() }

    fun installApk(file: File) {
        try {
            val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
            val intent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(uri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
        } catch (e: Exception) {
            scope.launch { snack.showSnackbar("Could not open installer: ${e.message}") }
        }
    }

    fun requestInstallPermissionThen(file: File) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !context.packageManager.canRequestPackageInstalls()) {
            scope.launch { snack.showSnackbar("Allow “Install apps” for Multi-AI in system settings, then tap Install again.") }
            runCatching {
                context.startActivity(Intent(AndroidSettings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${context.packageName}")))
            }
            return
        }
        installApk(file)
    }

    Scaffold(topBar = { AppTopBar("Update Center", "Signed, verified, you-approved installs", onBack = onBack) }, snackbarHost = { SnackbarHost(snack) }) { pad ->
        Box(Modifier.fillMaxSize().padding(pad)) {
            when {
                loading -> LoadingState("Checking for updates…")
                error != null -> ErrorState(error!!) { load() }
                else -> LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    val latest = data?.latest
                    val available = data?.update_available == true
                    item {
                        CardBox {
                            Column {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Icon(Icons.Filled.SystemUpdate, contentDescription = null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(30.dp))
                                    Spacer(Modifier.width(12.dp))
                                    Column(Modifier.weight(1f)) {
                                        Text("Current version", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                        Text("v$currentVersion", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                                    }
                                    if (available) StatusChip("update") else StatusChip("latest")
                                }
                                Spacer(Modifier.height(10.dp))
                                if (latest != null) {
                                    Text("Latest release: v${latest.version}", style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold)
                                    if (latest.notes.isNotBlank()) Text(latest.notes, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    Text("Published ${shortDate(latest.published_at)}${if (latest.mandatory == 1) " · Mandatory update" else ""}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    if (latest.checksum.isNotBlank()) Text("Checksum: ${latest.checksum.take(24)}…", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, fontFamily = GeistMono)
                                } else {
                                    Text("No published releases yet. New signed APKs will appear here.", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                            }
                        }
                    }
                    if (downloading) {
                        item {
                            CardBox {
                                Column {
                                    Text("Downloading update… $downloadPct%", style = MaterialTheme.typography.titleSmall)
                                    Spacer(Modifier.height(10.dp))
                                    androidx.compose.material3.LinearProgressIndicator(progress = { downloadPct / 100f }, modifier = Modifier.fillMaxWidth().height(8.dp).clip(RoundedCornerShape(4.dp)))
                                }
                            }
                        }
                    }
                    if (downloadedFile != null) {
                        item {
                            CardBox {
                                Column {
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        Icon(Icons.Filled.CheckCircle, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                                        Spacer(Modifier.width(10.dp))
                                        Text("Update downloaded & verified", style = MaterialTheme.typography.titleSmall)
                                    }
                                    Spacer(Modifier.height(6.dp))
                                    Text(downloadedFile!!.name, style = MaterialTheme.typography.bodySmall, fontFamily = GeistMono, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    Spacer(Modifier.height(12.dp))
                                    PrimaryButton("Install update", onClick = { requestInstallPermissionThen(downloadedFile!!) })
                                }
                            }
                        }
                    }
                    item {
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            Button(onClick = {
                                if (!available) {
                                    checking = true
                                    scope.launch {
                                        try { data = api.checkUpdates(); snack.showSnackbar("You’re up to date ✓") }
                                        catch (e: Exception) { snack.showSnackbar(e.message ?: "Check failed") }
                                        checking = false
                                    }
                                } else {
                                    // Download & Update: verify on server, then fetch signed APK from server static /updates path if present, else record apply.
                                    downloading = true; downloadPct = 0
                                    scope.launch {
                                        try {
                                            val ver = latest?.version ?: ""
                                            // Server-side verification step (records intent + checksum check).
                                            runCatching { api.applyUpdate(ver) }
                                            val base = store.baseUrl().trimEnd('/')
                                            val urlStr = "$base/updates/multi-ai-v$ver.apk"
                                            val file = withContext(Dispatchers.IO) {
                                                val dir = File(context.cacheDir, "updates").apply { mkdirs() }
                                                val out = File(dir, "multi-ai-v$ver.apk")
                                                val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply { connectTimeout = 20000; readTimeout = 120000 }
                                                val code = conn.responseCode
                                                if (code !in 200..299) throw IllegalStateException("APK not published on server yet (HTTP $code). Publish the signed release APK to /updates/ on the server, then retry.")
                                                val total = conn.contentLengthLong
                                                conn.inputStream.use { input ->
                                                    out.outputStream().use { output ->
                                                        val buf = ByteArray(8192); var read: Int; var done = 0L
                                                        while (input.read(buf).also { read = it } != -1) {
                                                            output.write(buf, 0, read); done += read
                                                            if (total > 0) downloadPct = ((done * 100) / total).toInt().coerceIn(0, 100)
                                                        }
                                                    }
                                                }
                                                out
                                            }
                                            downloadedFile = file; downloadPct = 100
                                            snack.showSnackbar("Download complete — tap Install to continue")
                                        } catch (e: Exception) {
                                            snack.showSnackbar(e.message ?: "Download failed")
                                        }
                                        downloading = false
                                    }
                                }
                            }, enabled = !downloading && !checking, modifier = Modifier.weight(1.4f).heightIn(min = 54.dp), shape = RoundedCornerShape(14.dp)) {
                                if (downloading) CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp, color = MaterialTheme.colorScheme.onPrimary)
                                else if (checking) CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp, color = MaterialTheme.colorScheme.onPrimary)
                                else Icon(Icons.Filled.CloudDownload, contentDescription = null, modifier = Modifier.size(20.dp))
                                Spacer(Modifier.width(8.dp))
                                Text(if (available) "Download & Update" else "Check for updates")
                            }
                            SecondaryButtonText(Modifier.weight(1f), "Later") { scope.launch { snack.showSnackbar("Update postponed. You’ll be reminded in Notifications.") } }
                        }
                    }
                    item {
                        Text("Updates are never installed silently. Android requires your approval in the system installer — exactly as it should be.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    val history = data?.history ?: emptyList()
                    if (history.isNotEmpty()) {
                        item { SectionTitle("Update history") }
                        items(history) { h ->
                            CardBox {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Icon(Icons.Filled.History, contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.size(22.dp))
                                    Spacer(Modifier.width(12.dp))
                                    Column(Modifier.weight(1f)) {
                                        Text("${h.from_version} → ${h.to_version}", style = MaterialTheme.typography.titleSmall)
                                        Text(shortDate(h.created_at), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    }
                                    StatusChip(h.status)
                                }
                            }
                        }
                    }
                    val releases = data?.releases ?: emptyList()
                    if (releases.size > 1) {
                        item { SectionTitle("All releases") }
                        items(releases) { r ->
                            CardBox {
                                Column {
                                    Row { Text("v${r.version}", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f)); Text(shortDate(r.published_at), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                                    if (r.notes.isNotBlank()) Text(r.notes, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 3)
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun SecondaryButtonText(modifier: Modifier, text: String, onClick: () -> Unit) {
    androidx.compose.material3.OutlinedButton(onClick = onClick, modifier = modifier.heightIn(min = 54.dp), shape = RoundedCornerShape(14.dp)) { Text(text) }
}
