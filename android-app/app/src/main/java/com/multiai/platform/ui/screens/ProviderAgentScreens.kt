package com.multiai.platform.ui.screens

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
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AssistChip
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.Key
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.SmartToy
import androidx.compose.material.icons.filled.Stop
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
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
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
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.multiai.platform.data.AgentRole
import com.multiai.platform.data.ApiClient
import com.multiai.platform.data.ProviderAccount
import com.multiai.platform.data.ProviderDef
import com.multiai.platform.data.Task
import com.multiai.platform.ui.components.AppTextField
import com.multiai.platform.ui.components.AppTopBar
import com.multiai.platform.ui.components.CardBox
import com.multiai.platform.ui.components.EmptyState
import com.multiai.platform.ui.components.ErrorState
import com.multiai.platform.ui.components.LoadingState
import com.multiai.platform.ui.components.PrimaryButton
import com.multiai.platform.ui.components.SectionTitle
import com.multiai.platform.ui.components.SecondaryButton
import com.multiai.platform.ui.components.StatusChip
import com.multiai.platform.ui.components.formatCost
import com.multiai.platform.ui.components.formatInt
import com.multiai.platform.ui.components.shortDate
import com.multiai.platform.ui.theme.GeistMono
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

// ---------------- Providers / API Accounts ----------------
@Composable
fun ProvidersScreen(api: ApiClient, onBack: (() -> Unit)? = null) {
    var loading by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf<String?>(null) }
    var accounts by remember { mutableStateOf<List<ProviderAccount>>(emptyList()) }
    var catalog by remember { mutableStateOf<List<ProviderDef>>(emptyList()) }
    var showAdd by remember { mutableStateOf(false) }
    var editing by remember { mutableStateOf<ProviderAccount?>(null) }
    var testingId by remember { mutableStateOf<Int?>(null) }
    var deleteTarget by remember { mutableStateOf<ProviderAccount?>(null) }
    val scope = rememberCoroutineScope()
    val snack = remember { SnackbarHostState() }

    fun load() {
        scope.launch {
            loading = true; error = null
            try {
                val r = api.providers(); accounts = r.accounts; catalog = r.catalog
            } catch (e: Exception) { error = e.message }
            loading = false
        }
    }
    LaunchedEffect(Unit) { load() }

    Scaffold(
        topBar = { AppTopBar("AI Providers & API Keys", "Named accounts — keys stay in the encrypted server vault", onBack = onBack) },
        snackbarHost = { SnackbarHost(snack) },
        floatingActionButton = {
            FloatingActionButton(onClick = { showAdd = true }, modifier = Modifier.semantics { contentDescription = "Add API account" }) {
                Icon(Icons.Filled.Add, contentDescription = "Add API account")
            }
        }
    ) { pad ->
        Box(Modifier.fillMaxSize().padding(pad)) {
            when {
                loading -> LoadingState("Loading providers…")
                error != null -> ErrorState(error!!) { load() }
                else -> LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    item {
                        CardBox {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Icon(Icons.Filled.Key, contentDescription = null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(28.dp))
                                Spacer(Modifier.width(12.dp))
                                Column(Modifier.weight(1f)) {
                                    Text("Add any third-party API key with your own name", style = MaterialTheme.typography.titleSmall)
                                    Text("e.g. “My OpenRouter (backup)” — you’ll see this name everywhere in chat, agents and usage.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                            }
                        }
                    }
                    item { SectionTitle("Your accounts (${accounts.size})") }
                    if (accounts.isEmpty()) {
                        item { EmptyState(Icons.Filled.Key, "No API accounts yet", "Tap + to add your first named API key. OpenAI, Claude, Gemini, DeepSeek, Groq and custom endpoints are supported.", "Add API key") { showAdd = true } }
                    } else {
                        items(accounts, key = { it.id }) { acc ->
                            ProviderAccountCard(
                                acc = acc, testing = testingId == acc.id,
                                onTest = {
                                    testingId = acc.id
                                    scope.launch {
                                        try {
                                            val r = api.testProvider(acc.id)
                                            snack.showSnackbar(if (r.ok == true) "Connected ✓ ${r.modelCount ?: ""} models" else (r.error ?: "Test failed"))
                                        } catch (e: Exception) { snack.showSnackbar(e.message ?: "Test failed") }
                                        testingId = null; load()
                                    }
                                },
                                onEdit = { editing = acc },
                                onDelete = { deleteTarget = acc },
                                onToggle = { en ->
                                    scope.launch {
                                        try { api.updateProvider(acc.id, enabled = en); load() }
                                        catch (e: Exception) { snack.showSnackbar(e.message ?: "Update failed") }
                                    }
                                }
                            )
                        }
                    }
                    item { SectionTitle("Supported providers") }
                    items(catalog.filter { it.id != "builtin" }) { def ->
                        CardBox {
                            Column {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Text(def.name, style = MaterialTheme.typography.titleSmall, modifier = Modifier.weight(1f))
                                    if (def.keyless) StatusChip("keyless")
                                    else if (def.models.isNotEmpty()) Text("${def.models.size} models", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary)
                                }
                                if (def.defaultModel.isNotBlank()) Text("Default model: ${def.defaultModel}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, fontFamily = GeistMono)
                                if (def.docs.isNotBlank()) Text(def.docs, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 2)
                            }
                        }
                    }
                }
            }
        }
    }

    if (showAdd) {
        AddProviderSheet(api, catalog, onDismiss = { showAdd = false }, onSaved = { showAdd = false; load(); scope.launch { snack.showSnackbar("API account saved") } }, snack = snack)
    }
    editing?.let { acc ->
        EditProviderSheet(api, acc, onDismiss = { editing = null }, onSaved = { editing = null; load() }, snack = snack)
    }
    deleteTarget?.let { acc ->
        AlertDialog(
            onDismissRequest = { deleteTarget = null },
            title = { Text("Delete account?") },
            text = { Text("“${acc.label}” (${acc.provider}) and its stored key will be removed from the vault. This cannot be undone.") },
            confirmButton = {
                TextButton(onClick = {
                    val id = acc.id; deleteTarget = null
                    scope.launch {
                        try { api.deleteProvider(id); load(); snack.showSnackbar("Account deleted") }
                        catch (e: Exception) { snack.showSnackbar(e.message ?: "Delete failed") }
                    }
                }, modifier = Modifier.heightIn(min = 48.dp)) { Text("Delete", color = MaterialTheme.colorScheme.error) }
            },
            dismissButton = { TextButton(onClick = { deleteTarget = null }, modifier = Modifier.heightIn(min = 48.dp)) { Text("Cancel") } }
        )
    }
}

@Composable
private fun ProviderAccountCard(acc: ProviderAccount, testing: Boolean, onTest: () -> Unit, onEdit: () -> Unit, onDelete: () -> Unit, onToggle: (Boolean) -> Unit) {
    CardBox {
        Column {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(44.dp).clip(CircleShape).background(MaterialTheme.colorScheme.primaryContainer), contentAlignment = Alignment.Center) {
                    Icon(Icons.Filled.Key, contentDescription = null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(22.dp))
                }
                Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) {
                    Text(acc.label.ifBlank { acc.provider }, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold, maxLines = 1)
                    Text("${acc.provider} · ${acc.key_masked.ifBlank { if (acc.has_key) "key stored" else "no key" }}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    if (acc.default_model.isNotBlank()) Text(acc.default_model, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, fontFamily = GeistMono, maxLines = 1)
                }
                StatusChip(acc.status)
            }
            if (acc.last_error.isNotBlank()) {
                Spacer(Modifier.height(8.dp))
                Text(acc.last_error, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
            }
            Spacer(Modifier.height(10.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(if (acc.enabled) "Enabled" else "Disabled", style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
                Switch(checked = acc.enabled, onCheckedChange = onToggle, modifier = Modifier.semantics { contentDescription = "Enable account" })
            }
            Spacer(Modifier.height(8.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(onClick = onTest, enabled = !testing, modifier = Modifier.weight(1f).heightIn(min = 48.dp), shape = RoundedCornerShape(12.dp)) {
                    if (testing) CircularProgressIndicator(Modifier.size(16.dp), strokeWidth = 2.dp, color = MaterialTheme.colorScheme.onPrimary) else Icon(Icons.Filled.CheckCircle, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp)); Text("Test")
                }
                IconButton(onClick = onEdit, modifier = Modifier.size(48.dp).semantics { contentDescription = "Edit account" }) { Icon(Icons.Filled.Edit, contentDescription = "Edit") }
                IconButton(onClick = onDelete, modifier = Modifier.size(48.dp).semantics { contentDescription = "Delete account" }) { Icon(Icons.Filled.DeleteOutline, contentDescription = "Delete", tint = MaterialTheme.colorScheme.error) }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun AddProviderSheet(api: ApiClient, catalog: List<ProviderDef>, onDismiss: () -> Unit, onSaved: () -> Unit, snack: SnackbarHostState) {
    val scope = rememberCoroutineScope()
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    var expanded by remember { mutableStateOf(false) }
    var providerId by remember { mutableStateOf("") }
    var label by remember { mutableStateOf("") }
    var lastAutoLabel by remember { mutableStateOf("") }
    var apiKey by remember { mutableStateOf("") }
    var showKey by remember { mutableStateOf(false) }
    var baseUrl by remember { mutableStateOf("") }
    var model by remember { mutableStateOf("") }
    var lastAutoModel by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var localError by remember { mutableStateOf<String?>(null) }
    val selectableCatalog = remember(catalog) { catalog.filter { it.id != "builtin" } }
    val def = selectableCatalog.firstOrNull { it.id == providerId }

    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = sheetState) {
        Column(
            Modifier
                .fillMaxWidth()
                .navigationBarsPadding()
                .imePadding()
                .verticalScroll(rememberScrollState())
                .padding(16.dp)
        ) {
            Text("Add API account", style = MaterialTheme.typography.titleLarge)
            Spacer(Modifier.height(4.dp))
            Text("Give this key your own name — it’s how you’ll recognise it in chat, agents and usage reports. The key itself is encrypted on the server and never shown again.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Spacer(Modifier.height(16.dp))
            ExposedDropdownMenuBox(expanded = expanded, onExpandedChange = { expanded = !expanded }) {
                OutlinedTextField(
                    value = def?.name ?: providerId, onValueChange = {}, readOnly = true,
                    label = { Text("Provider *") }, modifier = Modifier.fillMaxWidth().menuAnchor(),
                    trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = expanded) },
                    shape = RoundedCornerShape(14.dp)
                )
                androidx.compose.material3.DropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
                    selectableCatalog.forEach { d ->
                        DropdownMenuItem(text = { Text(d.name) }, onClick = {
                            providerId = d.id; expanded = false
                            if (label.isBlank() || label == lastAutoLabel) {
                                label = d.name
                                lastAutoLabel = d.name
                            }
                            if (model.isBlank() || model == lastAutoModel) {
                                model = d.defaultModel
                                lastAutoModel = d.defaultModel
                            }
                        })
                    }
                }
            }
            Spacer(Modifier.height(12.dp))
            AppTextField(label, { label = it }, "Account name *", placeholder = "e.g. My OpenRouter (backup)")
            Spacer(Modifier.height(12.dp))
            if (def?.keyless != true) {
                AppTextField(
                    apiKey, { apiKey = it }, if (providerId == "ollama") "API key (optional)" else "API key *",
                    placeholder = "Paste your key…", password = !showKey,
                    trailingIcon = {
                        IconButton(onClick = { showKey = !showKey }, modifier = Modifier.size(48.dp)) {
                            Icon(if (showKey) Icons.Filled.VisibilityOff else Icons.Filled.Visibility, contentDescription = "Show key")
                        }
                    }
                )
                Spacer(Modifier.height(12.dp))
            }
            AppTextField(baseUrl, { baseUrl = it }, "Base URL (optional)", placeholder = def?.baseUrl?.ifBlank { "https://api.example.com/v1" } ?: "https://api.example.com/v1")
            Spacer(Modifier.height(12.dp))
            AppTextField(model, { model = it }, "Default model", placeholder = def?.defaultModel ?: "model-id")
            if (def != null && def.models.isNotEmpty()) {
                Spacer(Modifier.height(8.dp))
                Row(
                    Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    def.models.take(10).forEach { mi ->
                        AssistChip(
                            onClick = { model = mi.id; lastAutoModel = "" },
                            label = { Text(mi.id, maxLines = 1, fontFamily = GeistMono, style = MaterialTheme.typography.labelSmall) }
                        )
                    }
                }
            }
            if (localError != null) {
                Spacer(Modifier.height(10.dp))
                Text(localError!!, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodyMedium)
            }
            Spacer(Modifier.height(18.dp))
            PrimaryButton("Save account", enabled = providerId.isNotBlank() && label.isNotBlank() && (def?.keyless == true || apiKey.isNotBlank() || providerId == "ollama"), loading = busy, onClick = {
                busy = true; localError = null
                scope.launch {
                    try {
                        val r = api.addProvider(providerId, label.trim(), apiKey.trim(), baseUrl.trim(), model.trim())
                        if (r.account != null) onSaved() else { localError = r.error ?: "Could not save. Check the key and try again."; busy = false }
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
private fun EditProviderSheet(api: ApiClient, acc: ProviderAccount, onDismiss: () -> Unit, onSaved: () -> Unit, snack: SnackbarHostState) {
    val scope = rememberCoroutineScope()
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    var label by remember { mutableStateOf(acc.label) }
    var newKey by remember { mutableStateOf("") }
    var showKey by remember { mutableStateOf(false) }
    var model by remember { mutableStateOf(acc.default_model) }
    var busy by remember { mutableStateOf(false) }
    var localError by remember { mutableStateOf<String?>(null) }

    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = sheetState) {
        Column(Modifier.fillMaxWidth().navigationBarsPadding().imePadding().verticalScroll(rememberScrollState()).padding(16.dp)) {
            Text("Edit “${acc.label}”", style = MaterialTheme.typography.titleLarge)
            Spacer(Modifier.height(4.dp))
            Text("${acc.provider} · current key: ${acc.key_masked.ifBlank { "none" }}. Leave the key field empty to keep the existing key.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Spacer(Modifier.height(16.dp))
            AppTextField(label, { label = it }, "Account name")
            Spacer(Modifier.height(12.dp))
            AppTextField(newKey, { newKey = it }, "New API key (optional)", placeholder = "Leave empty to keep current key", password = !showKey,
                trailingIcon = {
                    IconButton(onClick = { showKey = !showKey }, modifier = Modifier.size(48.dp)) {
                        Icon(if (showKey) Icons.Filled.VisibilityOff else Icons.Filled.Visibility, contentDescription = "Show key")
                    }
                })
            Spacer(Modifier.height(12.dp))
            AppTextField(model, { model = it }, "Default model")
            if (localError != null) { Spacer(Modifier.height(10.dp)); Text(localError!!, color = MaterialTheme.colorScheme.error) }
            Spacer(Modifier.height(18.dp))
            PrimaryButton("Save changes", loading = busy, enabled = label.isNotBlank(), onClick = {
                busy = true; localError = null
                scope.launch {
                    try {
                        val r = api.updateProvider(acc.id, label = label.trim(), apiKey = newKey.ifBlank { null }, defaultModel = model.trim())
                        if (r.account != null) onSaved() else { localError = r.error ?: "Update failed"; busy = false }
                    } catch (e: Exception) { localError = e.message; busy = false }
                }
            })
            Spacer(Modifier.height(10.dp))
            SecondaryButton("Cancel", onClick = { onDismiss() })
        }
    }
}

// ---------------- Agents ----------------
@Composable
fun AgentsScreen(api: ApiClient, onOpenTask: (Int) -> Unit, onOpenProviders: () -> Unit) {
    var loading by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf<String?>(null) }
    var roles by remember { mutableStateOf<List<AgentRole>>(emptyList()) }
    var tasks by remember { mutableStateOf<List<Task>>(emptyList()) }
    var showNew by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val snack = remember { SnackbarHostState() }

    fun load() {
        scope.launch {
            loading = true; error = null
            try {
                roles = api.meta().agents
                tasks = api.tasks().tasks
            } catch (e: Exception) { error = e.message }
            loading = false
        }
    }
    LaunchedEffect(Unit) { load() }
    // Poll while any task is running
    LaunchedEffect(tasks.any { it.running }) {
        if (tasks.any { it.running }) {
            while (true) {
                delay(5000)
                try { tasks = api.tasks().tasks } catch (_: Exception) {}
                if (tasks.none { it.running }) break
            }
        }
    }

    Scaffold(
        topBar = { AppTopBar("Agents", "Multi-agent control center") },
        snackbarHost = { SnackbarHost(snack) },
        floatingActionButton = {
            FloatingActionButton(onClick = { showNew = true }, modifier = Modifier.semantics { contentDescription = "New agent task" }) {
                Icon(Icons.Filled.Add, contentDescription = "New task")
            }
        }
    ) { pad ->
        Box(Modifier.fillMaxSize().padding(pad)) {
            when {
                loading -> LoadingState("Loading agents…")
                error != null -> ErrorState(error!!) { load() }
                else -> LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    item { SectionTitle("Agent team") }
                    items(roles.chunked(2)) { row ->
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            row.forEach { role ->
                                CardBox(modifier = Modifier.weight(1f)) {
                                    Column {
                                        Icon(Icons.Filled.SmartToy, contentDescription = null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(26.dp))
                                        Spacer(Modifier.height(8.dp))
                                        Text(role.name, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                                        Spacer(Modifier.height(4.dp))
                                        Text(role.desc, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    }
                                }
                            }
                            if (row.size == 1) Spacer(Modifier.weight(1f))
                        }
                    }
                    item { SectionTitle("Tasks (${tasks.size})") }
                    if (tasks.isEmpty()) {
                        item { EmptyState(Icons.Filled.SmartToy, "No tasks yet", "Create a task and the agent team will plan, code, test and review it — with checkpoints you can resume from.", "New task") { showNew = true } }
                    } else {
                        items(tasks, key = { it.id }) { t ->
                            TaskCard(api, t, snack, onOpen = { onOpenTask(t.id) }, onChanged = { load() })
                        }
                    }
                }
            }
        }
    }
    if (showNew) {
        NewTaskSheet(api, onDismiss = { showNew = false }, onCreated = { id -> showNew = false; load(); if (id != null) onOpenTask(id) }, snack = snack)
    }
}

@Composable
private fun TaskCard(api: ApiClient, t: Task, snack: SnackbarHostState, onOpen: () -> Unit, onChanged: () -> Unit) {
    val scope = rememberCoroutineScope()
    var busy by remember { mutableStateOf(false) }
    CardBox(onClick = onOpen) {
        Column {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(t.title.ifBlank { "Untitled task" }, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold, maxLines = 2)
                    Spacer(Modifier.height(3.dp))
                    Text(listOf(t.assigned_provider, t.assigned_model).filter { it.isNotBlank() }.joinToString(" · ").ifBlank { shortDate(t.created_at) }, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1)
                }
                StatusChip(t.status)
            }
            Spacer(Modifier.height(10.dp))
            LinearProgressIndicator(progress = { t.progress / 100f }, modifier = Modifier.fillMaxWidth().height(6.dp).clip(RoundedCornerShape(3.dp)))
            Spacer(Modifier.height(6.dp))
            Row {
                Text("${t.progress}% · ${t.state.completed.size}/${t.state.steps.size} steps", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.weight(1f))
                Text("${formatCost(t.state.cost_usd)} · ${formatInt(t.state.tokens_used)} tok", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            if (t.state.phase.isNotBlank()) {
                Spacer(Modifier.height(4.dp))
                Text("Phase: ${t.state.phase} · Handoffs: ${t.state.handoffs}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            Spacer(Modifier.height(10.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (t.status == "completed") {
                    Text("Completed ✓", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.primary)
                } else {
                    Button(onClick = {
                        busy = true
                        scope.launch {
                            try { val r = api.runTask(t.id); snack.showSnackbar(r.message ?: "Task ${if (t.running) "resumed" else "started"}"); onChanged() }
                            catch (e: Exception) { snack.showSnackbar(e.message ?: "Run failed") }
                            busy = false
                        }
                    }, enabled = !busy, modifier = Modifier.weight(1f).heightIn(min = 48.dp), shape = RoundedCornerShape(12.dp)) {
                        if (busy) CircularProgressIndicator(Modifier.size(16.dp), strokeWidth = 2.dp, color = MaterialTheme.colorScheme.onPrimary)
                        else Icon(Icons.Filled.PlayArrow, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(6.dp)); Text(if (t.running) "Resume" else "Run")
                    }
                    if (t.running || t.status == "running") {
                        Button(onClick = {
                            scope.launch {
                                try { api.cancelTask(t.id); snack.showSnackbar("Cancel requested"); onChanged() }
                                catch (e: Exception) { snack.showSnackbar(e.message ?: "Cancel failed") }
                            }
                        }, modifier = Modifier.weight(1f).heightIn(min = 48.dp), shape = RoundedCornerShape(12.dp),
                            colors = androidx.compose.material3.ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.errorContainer, contentColor = MaterialTheme.colorScheme.error)) {
                            Icon(Icons.Filled.Stop, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp)); Text("Cancel")
                        }
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun NewTaskSheet(api: ApiClient, onDismiss: () -> Unit, onCreated: (Int?) -> Unit, snack: SnackbarHostState) {
    val scope = rememberCoroutineScope()
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    var title by remember { mutableStateOf("") }
    var objective by remember { mutableStateOf("") }
    var instructions by remember { mutableStateOf("") }
    var budget by remember { mutableStateOf("5") }
    var busy by remember { mutableStateOf(false) }
    var localError by remember { mutableStateOf<String?>(null) }

    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = sheetState) {
        Column(Modifier.fillMaxWidth().navigationBarsPadding().imePadding().verticalScroll(rememberScrollState()).padding(16.dp)) {
            Text("New agent task", style = MaterialTheme.typography.titleLarge)
            Spacer(Modifier.height(4.dp))
            Text("The team plans first, then executes step by step with checkpoints and automatic provider handoff on failure.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Spacer(Modifier.height(16.dp))
            AppTextField(title, { title = it }, "Task title *", placeholder = "e.g. Build a landing page")
            Spacer(Modifier.height(12.dp))
            AppTextField(objective, { objective = it }, "Objective *", placeholder = "What should be achieved?", singleLine = false, minLines = 3)
            Spacer(Modifier.height(12.dp))
            AppTextField(instructions, { instructions = it }, "Instructions (optional)", placeholder = "Constraints, files, style…", singleLine = false, minLines = 2)
            Spacer(Modifier.height(12.dp))
            AppTextField(budget, { budget = it.filter { c -> c.isDigit() || c == '.' } }, "Max budget (USD)", placeholder = "5.00", keyboardType = androidx.compose.ui.text.input.KeyboardType.Decimal)
            if (localError != null) { Spacer(Modifier.height(10.dp)); Text(localError!!, color = MaterialTheme.colorScheme.error) }
            Spacer(Modifier.height(18.dp))
            PrimaryButton("Create & open task", loading = busy, enabled = title.isNotBlank() && objective.isNotBlank(), onClick = {
                busy = true; localError = null
                scope.launch {
                    try {
                        val r = api.createTask(title.trim(), objective.trim(), instructions.trim(), null, budget.toDoubleOrNull() ?: 5.0)
                        if (r.task != null) onCreated(r.task.id) else { localError = r.error ?: "Could not create task"; busy = false }
                    } catch (e: Exception) { localError = e.message; busy = false }
                }
            })
            Spacer(Modifier.height(10.dp))
            SecondaryButton("Cancel", onClick = { onDismiss() })
        }
    }
}

@Composable
fun AgentDetailScreen(api: ApiClient, roleId: String, onBack: () -> Unit, onOpenTask: (Int) -> Unit) {
    var role by remember { mutableStateOf<AgentRole?>(null) }
    var tasks by remember { mutableStateOf<List<Task>>(emptyList()) }
    var loading by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    LaunchedEffect(Unit) {
        try {
            role = api.meta().agents.firstOrNull { it.id == roleId }
            tasks = api.tasks().tasks
        } catch (e: Exception) { error = e.message }
        loading = false
    }
    Scaffold(topBar = { AppTopBar(role?.name ?: "Agent", role?.desc, onBack = onBack) }) { pad ->
        Box(Modifier.fillMaxSize().padding(pad)) {
            when {
                loading -> LoadingState()
                error != null -> ErrorState(error!!)
                else -> LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    item {
                        CardBox {
                            Column {
                                Icon(Icons.Filled.SmartToy, contentDescription = null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(36.dp))
                                Spacer(Modifier.height(10.dp))
                                Text(role?.name ?: roleId, style = MaterialTheme.typography.titleMedium)
                                Spacer(Modifier.height(4.dp))
                                Text(role?.desc ?: "", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                Spacer(Modifier.height(8.dp))
                                Text("Runs inside agent tasks. Provider and model are chosen per task with failover handoffs; every run is checkpointed so work can resume safely.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }
                    }
                    item { SectionTitle("Recent tasks using the team") }
                    if (tasks.isEmpty()) item { Text("No tasks yet. Create one from the Agents tab.", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                    items(tasks.take(10)) { t ->
                        CardBox(onClick = { onOpenTask(t.id) }) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Column(Modifier.weight(1f)) {
                                    Text(t.title, style = MaterialTheme.typography.titleSmall, maxLines = 1)
                                    Text("${t.status} · ${t.progress}%", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                                StatusChip(t.status)
                            }
                        }
                    }
                }
            }
        }
    }
}
