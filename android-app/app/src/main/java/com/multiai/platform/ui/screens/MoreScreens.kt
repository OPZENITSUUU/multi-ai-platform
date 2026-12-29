package com.multiai.platform.ui.screens

import android.content.Intent
import android.net.Uri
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
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Code
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.Folder
import androidx.compose.material.icons.filled.History
import androidx.compose.material.icons.filled.Key
import androidx.compose.material.icons.filled.Language
import androidx.compose.material.icons.filled.Link
import androidx.compose.material.icons.filled.MenuBook
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.PieChart
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material.icons.filled.SystemUpdate
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.ExposedDropdownMenuDefaults
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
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
import com.multiai.platform.data.ApiClient
import com.multiai.platform.data.Connector
import com.multiai.platform.data.ConnectorDef
import com.multiai.platform.data.GitHubIssue
import com.multiai.platform.data.GitHubRepo
import com.multiai.platform.data.SessionStore
import com.multiai.platform.data.UpdatesResponse
import com.multiai.platform.ui.components.AppTextField
import com.multiai.platform.ui.components.AppTopBar
import com.multiai.platform.ui.components.CardBox
import com.multiai.platform.ui.components.EmptyState
import com.multiai.platform.ui.components.ErrorState
import com.multiai.platform.ui.components.LoadingState
import com.multiai.platform.ui.components.PrimaryButton
import com.multiai.platform.ui.components.SecondaryButton
import com.multiai.platform.ui.components.SectionTitle
import com.multiai.platform.ui.components.StatusChip
import com.multiai.platform.ui.components.formatCost
import com.multiai.platform.ui.components.formatInt
import com.multiai.platform.ui.components.shortDate
import com.multiai.platform.ui.theme.ErrorRed
import com.multiai.platform.ui.theme.GeistMono
import com.multiai.platform.ui.theme.Success
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.put

// ---------------- More hub ----------------
@Composable
fun MoreScreen(
    onProviders: () -> Unit, onIntegrations: () -> Unit, onGitHub: () -> Unit, onUsage: () -> Unit,
    onKnowledge: () -> Unit, onNotifications: () -> Unit, onSettings: () -> Unit, onUpdates: () -> Unit,
    onProfile: () -> Unit
) {
    Scaffold(topBar = { AppTopBar("More", "Everything else in one place") }) { pad ->
        LazyColumn(Modifier.fillMaxSize().padding(pad), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            item { SectionTitle("AI & data") }
            item { MoreRow(Icons.Filled.Key, "AI Providers & API Keys", "Named accounts, test, models") { onProviders() } }
            item { MoreRow(Icons.Filled.PieChart, "Usage & Cost Analytics", "Tokens, spend per model, billing clarity") { onUsage() } }
            item { MoreRow(Icons.Filled.MenuBook, "Knowledge Library", "Your saved context & notes") { onKnowledge() } }
            item { SectionTitle("Connections") }
            item { MoreRow(Icons.Filled.Link, "Integrations", "GitHub, Slack, Notion & more") { onIntegrations() } }
            item { MoreRow(Icons.Filled.Code, "GitHub", "Repos, issues, commits, Actions") { onGitHub() } }
            item { SectionTitle("App") }
            item { MoreRow(Icons.Filled.Notifications, "Notifications", "Tasks, updates & alerts") { onNotifications() } }
            item { MoreRow(Icons.Filled.SystemUpdate, "Update Center", "Check, download & install updates") { onUpdates() } }
            item { MoreRow(Icons.Filled.Person, "Profile", "Your account") { onProfile() } }
            item { MoreRow(Icons.Filled.Settings, "Settings", "Theme, server, security") { onSettings() } }
        }
    }
}

@Composable
private fun MoreRow(icon: androidx.compose.ui.graphics.vector.ImageVector, title: String, subtitle: String, onClick: () -> Unit) {
    CardBox(onClick = onClick) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(46.dp).clip(RoundedCornerShape(13.dp)).background(MaterialTheme.colorScheme.surfaceVariant), contentAlignment = Alignment.Center) {
                Icon(icon, contentDescription = null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(24.dp))
            }
            Spacer(Modifier.width(14.dp))
            Column(Modifier.weight(1f)) {
                Text(title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                Text(subtitle, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            Text("›", style = MaterialTheme.typography.titleLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

// ---------------- GitHub ----------------
@Composable
fun GitHubScreen(api: ApiClient, onBack: (() -> Unit)? = null, onOpenIntegrations: () -> Unit) {
    var loading by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf<String?>(null) }
    var repos by remember { mutableStateOf<List<GitHubRepo>>(emptyList()) }
    var selectedRepo by remember { mutableStateOf<String?>(null) }
    var issues by remember { mutableStateOf<List<GitHubIssue>>(emptyList()) }
    var detailLoading by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val snack = remember { SnackbarHostState() }
    val context = LocalContext.current

    fun load() {
        scope.launch {
            loading = true; error = null
            try { repos = api.githubRepos().repos } catch (e: Exception) { error = e.message }
            loading = false
        }
    }
    LaunchedEffect(Unit) { load() }

    Scaffold(topBar = { AppTopBar("GitHub", selectedRepo ?: "Repositories", onBack = onBack) }, snackbarHost = { SnackbarHost(snack) }) { pad ->
        Box(Modifier.fillMaxSize().padding(pad)) {
            when {
                loading -> LoadingState("Loading repositories…")
                error != null -> Column(Modifier.fillMaxSize()) {
                    ErrorState(error!!) { load() }
                    if (error!!.contains("connector", true) || error!!.contains("GitHub", true)) {
                        Box(Modifier.padding(horizontal = 24.dp)) {
                            PrimaryButton("Connect GitHub in Integrations", onClick = { onOpenIntegrations() })
                        }
                    }
                }
                repos.isEmpty() -> EmptyState(Icons.Filled.Code, "No repositories", "Connect GitHub with a token that can read your repos, then pull requests and issues appear here.", "Open Integrations") { onOpenIntegrations() }
                selectedRepo == null -> LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    items(repos, key = { it.id }) { r ->
                        CardBox(onClick = {
                            selectedRepo = r.full_name; detailLoading = true
                            scope.launch {
                                try { issues = api.githubIssues(r.full_name).issues } catch (e: Exception) { snack.showSnackbar(e.message ?: "Issues failed") }
                                detailLoading = false
                            }
                        }) {
                            Column {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Text(r.full_name, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f), maxLines = 1)
                                    if (r.private) StatusChip("private") else StatusChip("public")
                                }
                                if (r.description.isNotBlank()) Text(r.description, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 2)
                                Text("Branch: ${r.default_branch} · Updated ${shortDate(r.updated_at)}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }
                    }
                }
                else -> Column(Modifier.fillMaxSize()) {
                    Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                        TextButton(onClick = { selectedRepo = null; issues = emptyList() }, modifier = Modifier.heightIn(min = 48.dp)) { Text("← All repos") }
                        Spacer(Modifier.weight(1f))
                        Text(selectedRepo!!, style = MaterialTheme.typography.titleSmall, fontFamily = GeistMono, maxLines = 1)
                    }
                    if (detailLoading) LoadingState("Loading issues…")
                    else if (issues.isEmpty()) EmptyState(Icons.Filled.Code, "No open issues/PRs", "This repository has no open issues right now.")
                    else LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        item { SectionTitle("Issues & pull requests") }
                        items(issues) { issue ->
                            CardBox(onClick = {
                                runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(issue.html_url))) }
                            }) {
                                Column {
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        StatusChip(issue.state)
                                        Spacer(Modifier.width(8.dp))
                                        if (issue.pull_request) {
                                            Text("PR", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.Bold)
                                            Spacer(Modifier.width(6.dp))
                                        }
                                        Text("#${issue.number}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, fontFamily = GeistMono)
                                    }
                                    Spacer(Modifier.height(6.dp))
                                    Text(issue.title, style = MaterialTheme.typography.titleSmall, maxLines = 2)
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

// ---------------- Integrations / Connected accounts ----------------
@Composable
fun IntegrationsScreen(api: ApiClient, onBack: (() -> Unit)? = null) {
    var loading by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf<String?>(null) }
    var connectors by remember { mutableStateOf<List<Connector>>(emptyList()) }
    var catalog by remember { mutableStateOf<List<ConnectorDef>>(emptyList()) }
    var showAdd by remember { mutableStateOf(false) }
    var preselectedService by remember { mutableStateOf<String?>(null) }
    var editing by remember { mutableStateOf<Connector?>(null) }
    var deleteTarget by remember { mutableStateOf<Connector?>(null) }
    var testingId by remember { mutableStateOf<Int?>(null) }
    val scope = rememberCoroutineScope()
    val snack = remember { SnackbarHostState() }

    fun load() {
        scope.launch {
            loading = true; error = null
            try { val r = api.connectors(); connectors = r.connectors; catalog = r.catalog } catch (e: Exception) { error = e.message }
            loading = false
        }
    }
    LaunchedEffect(Unit) { load() }

    Scaffold(
        topBar = { AppTopBar("Integrations", "Connected accounts & marketplace", onBack = onBack) },
        snackbarHost = { SnackbarHost(snack) },
        floatingActionButton = {
            FloatingActionButton(onClick = { showAdd = true }, modifier = Modifier.semantics { contentDescription = "Connect service" }) {
                Icon(Icons.Filled.Add, contentDescription = "Connect service")
            }
        }
    ) { pad ->
        Box(Modifier.fillMaxSize().padding(pad)) {
            when {
                loading -> LoadingState("Loading integrations…")
                error != null -> ErrorState(error!!) { load() }
                else -> LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    item { SectionTitle("Connected (${connectors.size})") }
                    if (connectors.isEmpty()) {
                        item { EmptyState(Icons.Filled.Link, "Nothing connected yet", "Connect GitHub first — repos, issues and PRs unlock instantly. Tokens are encrypted on the server.", "Connect GitHub") { showAdd = true } }
                    } else {
                        items(connectors, key = { it.id }) { c ->
                            val def = catalog.firstOrNull { it.id == c.service }
                            CardBox {
                                Column {
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        Box(Modifier.size(44.dp).clip(CircleShape).background(MaterialTheme.colorScheme.primaryContainer), contentAlignment = Alignment.Center) {
                                            Text(c.service.take(1).uppercase(), style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.primary)
                                        }
                                        Spacer(Modifier.width(12.dp))
                                        Column(Modifier.weight(1f)) {
                                            Text(c.label.ifBlank { def?.name ?: c.service }, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold, maxLines = 1)
                                            Text("${def?.name ?: c.service} · ${c.mode}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                        }
                                        StatusChip(c.status)
                                    }
                                    if (c.last_error.isNotBlank()) { Spacer(Modifier.height(6.dp)); Text(c.last_error, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error) }
                                    Spacer(Modifier.height(10.dp))
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        Text(if (c.enabled) "Enabled" else "Disabled", style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
                                        Switch(checked = c.enabled, onCheckedChange = { en ->
                                            scope.launch { try { api.updateConnector(c.id, enabled = en); load() } catch (e: Exception) { snack.showSnackbar(e.message ?: "Update failed") } }
                                        })
                                    }
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        Button(onClick = {
                                            testingId = c.id
                                            scope.launch {
                                                try {
                                                    val r = api.testConnector(c.id)
                                                    snack.showSnackbar(if (r.ok == true) "Connected ✓" else (r.error ?: "Test failed — see Integrations"))
                                                } catch (e: Exception) { snack.showSnackbar(e.message ?: "Test failed") }
                                                testingId = null; load()
                                            }
                                        }, enabled = testingId != c.id, modifier = Modifier.weight(1f).heightIn(min = 48.dp), shape = RoundedCornerShape(12.dp)) {
                                            if (testingId == c.id) CircularProgressIndicator(Modifier.size(16.dp), strokeWidth = 2.dp, color = MaterialTheme.colorScheme.onPrimary)
                                            else Icon(Icons.Filled.CheckCircle, contentDescription = null, modifier = Modifier.size(18.dp))
                                            Spacer(Modifier.width(6.dp)); Text("Test")
                                        }
                                        IconButton(onClick = { editing = c }, modifier = Modifier.size(48.dp).semantics { contentDescription = "Edit connection" }) { Icon(Icons.Filled.Edit, contentDescription = "Edit") }
                                        IconButton(onClick = { deleteTarget = c }, modifier = Modifier.size(48.dp).semantics { contentDescription = "Remove connection" }) { Icon(Icons.Filled.DeleteOutline, contentDescription = "Remove", tint = MaterialTheme.colorScheme.error) }
                                    }
                                }
                            }
                        }
                    }
                    item { SectionTitle("Marketplace") }
                    items(catalog.groupBy { it.category }.entries.toList()) { (cat, defs) ->
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text(cat, style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.primary)
                            defs.forEach { def ->
                                CardBox(onClick = { preselectedService = def.id; showAdd = true }) {
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        Box(
                                            Modifier.size(40.dp).clip(RoundedCornerShape(12.dp)).background(MaterialTheme.colorScheme.primaryContainer),
                                            contentAlignment = Alignment.Center
                                        ) {
                                            Text(
                                                def.name.take(2).uppercase(),
                                                style = MaterialTheme.typography.labelLarge,
                                                fontWeight = FontWeight.Bold,
                                                color = MaterialTheme.colorScheme.primary
                                            )
                                        }
                                        Spacer(Modifier.width(12.dp))
                                        Column(Modifier.weight(1f)) {
                                            Row(verticalAlignment = Alignment.CenterVertically) {
                                                Text(def.name, style = MaterialTheme.typography.titleSmall, modifier = Modifier.weight(1f))
                                                if (def.implemented) StatusChip("live")
                                            }
                                            Text(def.note.ifBlank { def.docs }, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 2)
                                        }
                                        Spacer(Modifier.width(8.dp))
                                        Text(def.auth.uppercase(), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
    if (showAdd) AddConnectorSheet(api, catalog, initialService = preselectedService ?: "github", onDismiss = { showAdd = false; preselectedService = null }, onSaved = { showAdd = false; preselectedService = null; load() })
    editing?.let { c -> EditConnectorSheet(api, c, catalog.firstOrNull { it.id == c.service }, onDismiss = { editing = null }, onSaved = { editing = null; load() }) }
    deleteTarget?.let { c ->
        AlertDialog(
            onDismissRequest = { deleteTarget = null },
            title = { Text("Remove connection?") },
            text = { Text("“${c.label}” (${c.service}) will be disconnected and its token removed.") },
            confirmButton = {
                TextButton(onClick = {
                    deleteTarget = null
                    scope.launch { try { api.deleteConnector(c.id); load(); snack.showSnackbar("Removed") } catch (e: Exception) { snack.showSnackbar(e.message ?: "Remove failed") } }
                }, modifier = Modifier.heightIn(min = 48.dp)) { Text("Remove", color = MaterialTheme.colorScheme.error) }
            },
            dismissButton = { TextButton(onClick = { deleteTarget = null }, modifier = Modifier.heightIn(min = 48.dp)) { Text("Cancel") } }
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun AddConnectorSheet(api: ApiClient, catalog: List<ConnectorDef>, initialService: String = "github", onDismiss: () -> Unit, onSaved: () -> Unit) {
    val scope = rememberCoroutineScope()
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val initialDef = catalog.firstOrNull { it.id == initialService }
    var expanded by remember { mutableStateOf(false) }
    var service by remember { mutableStateOf(initialService) }
    var label by remember { mutableStateOf(initialDef?.name ?: initialService.replaceFirstChar { it.uppercase() }) }
    var lastAutoLabel by remember { mutableStateOf(label) }
    var token by remember { mutableStateOf("") }
    var webhookUrl by remember { mutableStateOf("") }
    var showToken by remember { mutableStateOf(false) }
    var mode by remember { mutableStateOf("read-write") }
    var busy by remember { mutableStateOf(false) }
    var localError by remember { mutableStateOf<String?>(null) }
    val def = catalog.firstOrNull { it.id == service }
    val isWebhook = service == "custom-webhook"

    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = sheetState) {
        Column(Modifier.fillMaxWidth().navigationBarsPadding().imePadding().verticalScroll(rememberScrollState()).padding(16.dp)) {
            Text("Connect a service", style = MaterialTheme.typography.titleLarge)
            Spacer(Modifier.height(4.dp))
            Text(
                if (isWebhook) "Enter an HTTPS endpoint. Payloads are signed with HMAC-SHA256 using your optional signing secret."
                else "Use an access token (never your account password). Tokens are encrypted on the server.",
                style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            Spacer(Modifier.height(16.dp))
            ExposedDropdownMenuBox(expanded = expanded, onExpandedChange = { expanded = !expanded }) {
                OutlinedTextField(value = def?.name ?: service, onValueChange = {}, readOnly = true, label = { Text("Service *") }, modifier = Modifier.fillMaxWidth().menuAnchor(), trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded) }, shape = RoundedCornerShape(14.dp))
                androidx.compose.material3.DropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
                    catalog.forEach { d ->
                        DropdownMenuItem(text = { Text(d.name) }, onClick = {
                            service = d.id; expanded = false
                            if (label.isBlank() || label == lastAutoLabel) {
                                label = d.name
                                lastAutoLabel = d.name
                            }
                        })
                    }
                }
            }
            Spacer(Modifier.height(12.dp))
            AppTextField(label, { label = it }, "Connection name", placeholder = "e.g. Work GitHub")
            if (isWebhook) {
                Spacer(Modifier.height(12.dp))
                AppTextField(webhookUrl, { webhookUrl = it }, "Webhook URL (HTTPS) *", placeholder = "https://example.com/webhook")
            }
            Spacer(Modifier.height(12.dp))
            AppTextField(token, { token = it }, if (isWebhook) "Signing secret (optional)" else "Access token *", placeholder = if (isWebhook) "Optional HMAC secret" else "Paste token…", password = !showToken,
                trailingIcon = { IconButton(onClick = { showToken = !showToken }, modifier = Modifier.size(48.dp)) { Icon(if (showToken) Icons.Filled.VisibilityOff else Icons.Filled.Visibility, contentDescription = "Show token") } })
            Spacer(Modifier.height(14.dp))
            Text("Access mode", style = MaterialTheme.typography.titleSmall)
            Row(verticalAlignment = Alignment.CenterVertically) {
                RadioButton(selected = mode == "read-only", onClick = { mode = "read-only" }, modifier = Modifier.size(48.dp))
                Text("Read-only", modifier = Modifier.weight(1f))
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                RadioButton(selected = mode == "read-write", onClick = { mode = "read-write" }, modifier = Modifier.size(48.dp))
                Text("Read & write (push branches / PRs with approval)", modifier = Modifier.weight(1f))
            }
            if (localError != null) { Spacer(Modifier.height(10.dp)); Text(localError!!, color = MaterialTheme.colorScheme.error) }
            Spacer(Modifier.height(18.dp))
            val canSubmit = if (isWebhook) webhookUrl.trim().startsWith("https://") else token.isNotBlank()
            PrimaryButton("Connect", loading = busy, enabled = canSubmit, onClick = {
                busy = true; localError = null
                scope.launch {
                    try {
                        val r = api.addConnector(
                            service,
                            label.trim().ifBlank { def?.name ?: service },
                            token.trim(),
                            "",
                            mode,
                            webhookUrl = if (isWebhook) webhookUrl.trim() else null
                        )
                        if (r.connector != null) onSaved() else { localError = r.error ?: "Could not connect"; busy = false }
                    } catch (e: Exception) { localError = e.message; busy = false }
                }
            })
            Spacer(Modifier.height(10.dp))
            SecondaryButton("Cancel", onClick = { onDismiss() })
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun EditConnectorSheet(api: ApiClient, c: Connector, def: ConnectorDef?, onDismiss: () -> Unit, onSaved: () -> Unit) {
    val scope = rememberCoroutineScope()
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    var label by remember { mutableStateOf(c.label) }
    var token by remember { mutableStateOf("") }
    var mode by remember { mutableStateOf(c.mode) }
    var busy by remember { mutableStateOf(false) }
    var localError by remember { mutableStateOf<String?>(null) }
    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = sheetState) {
        Column(Modifier.fillMaxWidth().navigationBarsPadding().imePadding().verticalScroll(rememberScrollState()).padding(16.dp)) {
            Text("Edit ${def?.name ?: c.service}", style = MaterialTheme.typography.titleLarge)
            Spacer(Modifier.height(14.dp))
            AppTextField(label, { label = it }, "Connection name")
            Spacer(Modifier.height(12.dp))
            AppTextField(token, { token = it }, "New token (optional)", placeholder = "Leave empty to keep current token", password = true)
            Spacer(Modifier.height(12.dp))
            Text("Access mode", style = MaterialTheme.typography.titleSmall)
            Row(verticalAlignment = Alignment.CenterVertically) { RadioButton(mode == "read-only", { mode = "read-only" }, Modifier.size(48.dp)); Text("Read-only", Modifier.weight(1f)) }
            Row(verticalAlignment = Alignment.CenterVertically) { RadioButton(mode == "read-write", { mode = "read-write" }, Modifier.size(48.dp)); Text("Read & write", Modifier.weight(1f)) }
            if (localError != null) { Spacer(Modifier.height(10.dp)); Text(localError!!, color = MaterialTheme.colorScheme.error) }
            Spacer(Modifier.height(18.dp))
            PrimaryButton("Save", loading = busy, onClick = {
                busy = true; localError = null
                scope.launch {
                    try {
                        val r = api.updateConnector(c.id, label = label.trim(), mode = mode, token = token.ifBlank { null })
                        if (r.connector != null) onSaved() else { localError = r.error ?: "Update failed"; busy = false }
                    } catch (e: Exception) { localError = e.message; busy = false }
                }
            })
            Spacer(Modifier.height(10.dp))
            SecondaryButton("Cancel", onClick = { onDismiss() })
        }
    }
}

// ---------------- Usage analytics ----------------
@Composable
fun UsageScreen(api: ApiClient, onBack: (() -> Unit)? = null, onOpenProviders: () -> Unit) {
    var loading by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf<String?>(null) }
    var totals by remember { mutableStateOf<com.multiai.platform.data.UsageTotals?>(null) }
    var byProvider by remember { mutableStateOf<List<com.multiai.platform.data.UsageByProvider>>(emptyList()) }
    var recent by remember { mutableStateOf<List<com.multiai.platform.data.UsageEvent>>(emptyList()) }
    val scope = rememberCoroutineScope()
    fun load() {
        scope.launch {
            loading = true; error = null
            try { val u = api.usage(); totals = u.totals; byProvider = u.byProvider; recent = u.recent } catch (e: Exception) { error = e.message }
            loading = false
        }
    }
    LaunchedEffect(Unit) { load() }
    val maxCost = byProvider.maxOfOrNull { it.cost } ?: 0.0

    Scaffold(topBar = { AppTopBar("Usage & Cost", "Where your dollars go", onBack = onBack) }) { pad ->
        Box(Modifier.fillMaxSize().padding(pad)) {
            when {
                loading -> LoadingState("Loading usage…")
                error != null -> ErrorState(error!!) { load() }
                totals == null -> EmptyState(Icons.Filled.PieChart, "No usage yet", "Send a chat or run an agent task and token + cost analytics appear here.")
                else -> LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    item {
                        CardBox {
                            Column {
                                Text("Total AI spend (estimated)", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                Spacer(Modifier.height(4.dp))
                                Text(formatCost(totals!!.cost), style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold)
                                Spacer(Modifier.height(10.dp))
                                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                    MiniStat(Modifier.weight(1f), formatInt(totals!!.tin), "Input tokens")
                                    MiniStat(Modifier.weight(1f), formatInt(totals!!.tout), "Output tokens")
                                    MiniStat(Modifier.weight(1f), "${totals!!.calls}", "Calls")
                                }
                                Spacer(Modifier.height(12.dp))
                                Text(
                                    "Billing clarity: this app does not charge you per dollar of AI usage. Providers (OpenAI, Anthropic, etc.) bill your own API keys directly — these numbers are estimates from token counts so you can see exactly what each model costs. The built-in provider is covered by the platform.",
                                    style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                        }
                    }
                    item { SectionTitle("Spend by provider / model") }
                    if (byProvider.isEmpty()) item { Text("No model usage recorded yet.", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                    items(byProvider) { b ->
                        CardBox {
                            Column {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Column(Modifier.weight(1f)) {
                                        Text(b.provider, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                                        Text(b.model, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, fontFamily = GeistMono, maxLines = 1)
                                    }
                                    Text(formatCost(b.cost), style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                                }
                                Spacer(Modifier.height(8.dp))
                                Box(Modifier.fillMaxWidth().height(8.dp).clip(RoundedCornerShape(4.dp)).background(MaterialTheme.colorScheme.surfaceVariant)) {
                                    val frac = if (maxCost > 0) (b.cost / maxCost).toFloat().coerceIn(0.02f, 1f) else 0f
                                    Box(Modifier.fillMaxWidth(frac).height(8.dp).clip(RoundedCornerShape(4.dp)).background(MaterialTheme.colorScheme.primary))
                                }
                                Spacer(Modifier.height(6.dp))
                                Text("${formatInt(b.tin + b.tout)} tokens · ${b.calls} calls", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }
                    }
                    item { SectionTitle("Recent events") }
                    if (recent.isEmpty()) item { Text("Nothing yet.", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                    items(recent.take(15)) { e ->
                        CardBox {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Column(Modifier.weight(1f)) {
                                    Text("${e.provider} · ${e.model}", style = MaterialTheme.typography.titleSmall, maxLines = 1)
                                    Text("${formatInt(e.tokens_in + e.tokens_out)} tokens · ${shortDate(e.created_at)}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                                Text(formatCost(e.cost_usd), style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold)
                            }
                        }
                    }
                    item { SecondaryButton("Manage API keys & billing accounts", onClick = { onOpenProviders() }) }
                }
            }
        }
    }
}

@Composable
private fun MiniStat(modifier: Modifier, value: String, label: String) {
    Column(modifier.clip(RoundedCornerShape(12.dp)).background(MaterialTheme.colorScheme.surfaceVariant).padding(10.dp)) {
        Text(value, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
        Text(label, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

// ---------------- Knowledge library ----------------
@Composable
fun KnowledgeScreen(api: ApiClient, onBack: (() -> Unit)? = null, onOpenChat: () -> Unit) {
    var loading by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf<String?>(null) }
    var docs by remember { mutableStateOf<List<Pair<String, String>>>(emptyList()) }
    var showAdd by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val snack = remember { SnackbarHostState() }

    fun load() {
        scope.launch {
            loading = true; error = null
            try {
                val s = api.settings().settings
                val arr = s["knowledge_docs"] as? kotlinx.serialization.json.JsonArray
                docs = arr?.mapNotNull { el ->
                    val o = el as? JsonObject
                    val t = (o?.get("title") as? kotlinx.serialization.json.JsonPrimitive)?.contentOrNull ?: return@mapNotNull null
                    val b = (o?.get("body") as? kotlinx.serialization.json.JsonPrimitive)?.contentOrNull ?: ""
                    t to b
                } ?: emptyList()
            } catch (e: Exception) { error = e.message }
            loading = false
        }
    }
    LaunchedEffect(Unit) { load() }

    Scaffold(
        topBar = { AppTopBar("Knowledge Library", "Saved notes & context", onBack = onBack) },
        snackbarHost = { SnackbarHost(snack) },
        floatingActionButton = {
            FloatingActionButton(onClick = { showAdd = true }, modifier = Modifier.semantics { contentDescription = "Add knowledge doc" }) {
                Icon(Icons.Filled.Add, contentDescription = "Add doc")
            }
        }
    ) { pad ->
        Box(Modifier.fillMaxSize().padding(pad)) {
            when {
                loading -> LoadingState()
                error != null -> ErrorState(error!!) { load() }
                docs.isEmpty() -> EmptyState(Icons.Filled.MenuBook, "Library is empty", "Save project context, prompts and references here. Paste a doc into chat anytime with @-style context.", "Add a doc") { showAdd = true }
                else -> LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    items(docs.withIndex().toList()) { (i, doc) ->
                        CardBox {
                            Column {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Text(doc.first, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
                                    IconButton(onClick = {
                                        scope.launch {
                                            try {
                                                val next = docs.filterIndexed { idx, _ -> idx != i }
                                                saveKnowledge(api, next); docs = next; snack.showSnackbar("Doc removed")
                                            } catch (e: Exception) { snack.showSnackbar(e.message ?: "Remove failed") }
                                        }
                                    }, modifier = Modifier.size(48.dp).semantics { contentDescription = "Remove doc" }) {
                                        Icon(Icons.Filled.DeleteOutline, contentDescription = "Remove", tint = MaterialTheme.colorScheme.error)
                                    }
                                }
                                Text(doc.second, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 6)
                            }
                        }
                    }
                }
            }
        }
    }
    if (showAdd) KnowledgeAddSheet(onDismiss = { showAdd = false }, onSave = { title, body ->
        showAdd = false
        scope.launch {
            try {
                val next = docs + (title to body)
                saveKnowledge(api, next); docs = next; snack.showSnackbar("Saved to library")
            } catch (e: Exception) { snack.showSnackbar(e.message ?: "Save failed") }
        }
    })
}

private suspend fun saveKnowledge(api: ApiClient, docs: List<Pair<String, String>>) {
    val current = runCatching { api.settings().settings }.getOrDefault(JsonObject(emptyMap())).toMutableMap()
    current["knowledge_docs"] = kotlinx.serialization.json.buildJsonArray {
        docs.forEach { (t, b) -> add(buildJsonObject { put("title", t); put("body", b) }) }
    }
    api.saveSettings(JsonObject(current))
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun KnowledgeAddSheet(onDismiss: () -> Unit, onSave: (String, String) -> Unit) {
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    var title by remember { mutableStateOf("") }
    var body by remember { mutableStateOf("") }
    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = sheetState) {
        Column(Modifier.fillMaxWidth().navigationBarsPadding().imePadding().verticalScroll(rememberScrollState()).padding(16.dp)) {
            Text("Add to knowledge library", style = MaterialTheme.typography.titleLarge)
            Spacer(Modifier.height(16.dp))
            AppTextField(title, { title = it }, "Title *", placeholder = "e.g. API conventions")
            Spacer(Modifier.height(12.dp))
            AppTextField(body, { body = it }, "Content *", placeholder = "Paste notes, specs, references…", singleLine = false, minLines = 5)
            Spacer(Modifier.height(18.dp))
            PrimaryButton("Save doc", onClick = { onSave(title.trim(), body.trim()) }, enabled = title.isNotBlank() && body.isNotBlank())
            Spacer(Modifier.height(10.dp))
            SecondaryButton("Cancel", onClick = { onDismiss() })
        }
    }
}

// ---------------- Notifications ----------------
@Composable
fun NotificationsScreen(api: ApiClient, onBack: (() -> Unit)? = null, onOpenUpdates: () -> Unit, onOpenAgents: () -> Unit) {
    var loading by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf<String?>(null) }
    var items by remember { mutableStateOf<List<Triple<androidx.compose.ui.graphics.vector.ImageVector, String, String>>>(emptyList()) }
    val scope = rememberCoroutineScope()
    fun load() {
        scope.launch {
            loading = true; error = null
            try {
                val list = mutableListOf<Triple<androidx.compose.ui.graphics.vector.ImageVector, String, String>>()
                val tasks = api.tasks().tasks
                tasks.filter { it.running }.forEach { list.add(Triple(Icons.Filled.AutoAwesome, "Task running: ${it.title}", "${it.progress}% · ${it.state.phase}")) }
                tasks.filter { it.status == "completed" }.take(3).forEach { list.add(Triple(Icons.Filled.CheckCircle, "Task completed: ${it.title}", shortDate(it.completed_at ?: it.updated_at))) }
                tasks.filter { it.status == "paused" || it.status == "failed" }.take(3).forEach { list.add(Triple(Icons.Filled.AutoAwesome, "Task needs attention: ${it.title}", it.status)) }
                val upd = runCatching { api.updates() }.getOrNull()
                if (upd?.update_available == true) list.add(Triple(Icons.Filled.SystemUpdate, "App update available", "Version ${upd.latest?.version ?: ""} is ready in Update Center"))
                items = list
            } catch (e: Exception) { error = e.message }
            loading = false
        }
    }
    LaunchedEffect(Unit) { load() }
    Scaffold(topBar = { AppTopBar("Notifications", "Live from your workspace", onBack = onBack) }) { pad ->
        Box(Modifier.fillMaxSize().padding(pad)) {
            when {
                loading -> LoadingState()
                error != null -> ErrorState(error!!) { load() }
                items.isEmpty() -> EmptyState(Icons.Filled.Notifications, "All quiet", "Running tasks, completions and app updates will appear here.", "Open Agents") { onOpenAgents() }
                else -> LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    items(items) { (icon, title, sub) ->
                        CardBox {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Box(Modifier.size(44.dp).clip(CircleShape).background(MaterialTheme.colorScheme.primaryContainer), contentAlignment = Alignment.Center) {
                                    Icon(icon, contentDescription = null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(22.dp))
                                }
                                Spacer(Modifier.width(12.dp))
                                Column(Modifier.weight(1f)) {
                                    Text(title, style = MaterialTheme.typography.titleSmall, maxLines = 2)
                                    Text(sub, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                            }
                        }
                    }
                    item { SecondaryButton("Open Update Center", onClick = { onOpenUpdates() }) }
                }
            }
        }
    }
}
