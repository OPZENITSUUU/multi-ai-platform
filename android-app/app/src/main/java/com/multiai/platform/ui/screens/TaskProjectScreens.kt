package com.multiai.platform.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.material.icons.automirrored.filled.List
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Code
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.Folder
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Save
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Stop
import androidx.compose.material.icons.filled.Terminal
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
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
import com.multiai.platform.data.AgentRun
import com.multiai.platform.data.ApiClient
import com.multiai.platform.data.Checkpoint
import com.multiai.platform.data.Handoff
import com.multiai.platform.data.Project
import com.multiai.platform.data.ProjectFileMeta
import com.multiai.platform.data.Task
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
import com.multiai.platform.ui.theme.GeistMono
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

// ---------------- Task detail / monitor ----------------
@Composable
fun TaskDetailScreen(api: ApiClient, taskId: Int, onBack: () -> Unit, onOpenProject: (Int) -> Unit) {
    var loading by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf<String?>(null) }
    var task by remember { mutableStateOf<Task?>(null) }
    var checkpoints by remember { mutableStateOf<List<Checkpoint>>(emptyList()) }
    var handoffs by remember { mutableStateOf<List<Handoff>>(emptyList()) }
    var runs by remember { mutableStateOf<List<AgentRun>>(emptyList()) }
    var busy by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val snack = remember { SnackbarHostState() }

    fun load() {
        scope.launch {
            try {
                val d = api.task(taskId)
                task = d.task; checkpoints = d.checkpoints; handoffs = d.handoffs; runs = d.runs
                error = null
            } catch (e: Exception) { error = e.message }
            loading = false
        }
    }
    LaunchedEffect(Unit) { load() }
    LaunchedEffect(task?.running) {
        if (task?.running == true) {
            while (true) {
                delay(4000)
                try {
                    val d = api.task(taskId); task = d.task; checkpoints = d.checkpoints; handoffs = d.handoffs; runs = d.runs
                } catch (_: Exception) {}
                if (task?.running != true) break
            }
        }
    }

    Scaffold(
        topBar = { AppTopBar(task?.title ?: "Task", task?.status, onBack = onBack) },
        snackbarHost = { SnackbarHost(snack) }
    ) { pad ->
        Box(Modifier.fillMaxSize().padding(pad)) {
            val t = task
            when {
                loading -> LoadingState("Loading task…")
                error != null && t == null -> ErrorState(error!!) { load() }
                t == null -> ErrorState("Task not found") { load() }
                else -> LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    item {
                        CardBox {
                            Column {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Text(t.title, style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
                                    StatusChip(t.status)
                                }
                                if (t.objective.isNotBlank()) {
                                    Spacer(Modifier.height(8.dp))
                                    Text(t.objective, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                                Spacer(Modifier.height(12.dp))
                                LinearProgressIndicator(progress = { t.progress / 100f }, modifier = Modifier.fillMaxWidth().height(8.dp).clip(RoundedCornerShape(4.dp)))
                                Spacer(Modifier.height(8.dp))
                                Text("${t.progress}% complete · ${t.state.completed.size} of ${t.state.steps.size} steps done", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                Spacer(Modifier.height(10.dp))
                                StatLine("Provider", listOf(t.assigned_provider, t.assigned_model).filter { it.isNotBlank() }.joinToString(" / ").ifBlank { "—" })
                                StatLine("Phase", t.state.phase.ifBlank { "—" })
                                StatLine("Tokens used", formatInt(t.state.tokens_used))
                                StatLine("Cost so far", "${formatCost(t.state.cost_usd)} of ${formatCost(t.config.maxCostUsd)} budget")
                                StatLine("Handoffs", "${t.state.handoffs}")
                                StatLine("Files changed", t.state.files_changed.joinToString(", ").ifBlank { "—" })
                                StatLine("Updated", shortDate(t.updated_at))
                                if (t.status != "completed") {
                                    Spacer(Modifier.height(14.dp))
                                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                        Button(onClick = {
                                            busy = true
                                            scope.launch {
                                                try { val r = api.runTask(t.id); snack.showSnackbar(r.message ?: "Task started"); load() }
                                                catch (e: Exception) { snack.showSnackbar(e.message ?: "Run failed") }
                                                busy = false
                                            }
                                        }, enabled = !busy, modifier = Modifier.weight(1f).heightIn(min = 52.dp), shape = RoundedCornerShape(14.dp)) {
                                            if (busy) CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp, color = MaterialTheme.colorScheme.onPrimary)
                                            else Icon(Icons.Filled.PlayArrow, contentDescription = null)
                                            Spacer(Modifier.width(6.dp)); Text(if (t.running) "Resume" else "Run task")
                                        }
                                        if (t.running) {
                                            Button(onClick = {
                                                scope.launch {
                                                    try { api.cancelTask(t.id); snack.showSnackbar("Cancel requested"); load() }
                                                    catch (e: Exception) { snack.showSnackbar(e.message ?: "Cancel failed") }
                                                }
                                            }, modifier = Modifier.weight(1f).heightIn(min = 52.dp), shape = RoundedCornerShape(14.dp),
                                                colors = androidx.compose.material3.ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.errorContainer, contentColor = MaterialTheme.colorScheme.error)) {
                                                Icon(Icons.Filled.Stop, contentDescription = null); Spacer(Modifier.width(6.dp)); Text("Cancel")
                                            }
                                        }
                                    }
                                }
                                if (t.project_id != null) {
                                    Spacer(Modifier.height(10.dp))
                                    SecondaryButton("Open linked project", onClick = { onOpenProject(t.project_id) })
                                }
                            }
                        }
                    }
                    if (t.state.steps.isNotEmpty()) {
                        item { SectionTitle("Plan (${t.state.completed.size}/${t.state.steps.size})") }
                        items(t.state.steps.withIndex().toList(), key = { it.index }) { (idx, step) ->
                            val done = t.state.completed.any { it == step.title }
                            CardBox {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Box(Modifier.size(36.dp).clip(CircleShape).background(if (done) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surfaceVariant), contentAlignment = Alignment.Center) {
                                        if (done) Icon(Icons.Filled.Check, contentDescription = "Done", tint = MaterialTheme.colorScheme.onPrimary, modifier = Modifier.size(18.dp))
                                        else Text("${idx + 1}", style = MaterialTheme.typography.labelMedium)
                                    }
                                    Spacer(Modifier.width(12.dp))
                                    Column(Modifier.weight(1f)) {
                                        Text(step.title, style = MaterialTheme.typography.titleSmall)
                                        if (step.detail.isNotBlank()) Text(step.detail, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    }
                                }
                            }
                        }
                    }
                    if (runs.isNotEmpty()) {
                        item { SectionTitle("Agent runs") }
                        items(runs.take(20)) { r ->
                            CardBox {
                                Column {
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        Text(r.agent_role.replaceFirstChar { it.uppercase() } + " Agent", style = MaterialTheme.typography.titleSmall, modifier = Modifier.weight(1f))
                                        StatusChip(r.status)
                                    }
                                    Text(listOf(r.provider, r.model).filter { it.isNotBlank() }.joinToString(" · "), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, fontFamily = GeistMono)
                                    if (r.detail.isNotBlank()) Text(r.detail, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 3)
                                    Text(shortDate(r.started_at), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                            }
                        }
                    }
                    if (checkpoints.isNotEmpty()) {
                        item { SectionTitle("Checkpoints") }
                        items(checkpoints) { c ->
                            CardBox {
                                Column {
                                    Row {
                                        Text("#${c.seq} ${c.reason}", style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.primary, modifier = Modifier.weight(1f))
                                        Text(shortDate(c.created_at), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    }
                                    Spacer(Modifier.height(4.dp))
                                    Text(c.summary, style = MaterialTheme.typography.bodyMedium)
                                    val files = c.files_json.replace("[", "").replace("]", "").replace("\"", "")
                                    if (files.isNotBlank()) Text("Files: $files", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, fontFamily = GeistMono)
                                }
                            }
                        }
                    }
                    if (handoffs.isNotEmpty()) {
                        item { SectionTitle("Handoffs") }
                        items(handoffs) { h ->
                            CardBox {
                                Column {
                                    Text("${h.from_provider}/${h.from_model} → ${h.to_provider}/${h.to_model}", style = MaterialTheme.typography.titleSmall, fontFamily = GeistMono)
                                    if (h.reason.isNotBlank()) Text(h.reason, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
                                    if (h.summary.isNotBlank()) Text(h.summary, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                            }
                        }
                    }
                    if (t.state.errors.isNotEmpty()) {
                        item { SectionTitle("Errors") }
                        items(t.state.errors) { e -> CardBox { Text(e, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodyMedium) } }
                    }
                    if (t.state.discoveries.isNotEmpty()) {
                        item { SectionTitle("Discoveries") }
                        items(t.state.discoveries) { d -> CardBox { Text(d, style = MaterialTheme.typography.bodyMedium) } }
                    }
                }
            }
        }
    }
}

@Composable
private fun StatLine(label: String, value: String) {
    Row(Modifier.fillMaxWidth().padding(vertical = 3.dp)) {
        Text(label, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.width(110.dp))
        Text(value, style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.Medium)
    }
}

// ---------------- Projects ----------------
@Composable
fun ProjectsScreen(api: ApiClient, onOpenProject: (Int) -> Unit) {
    var loading by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf<String?>(null) }
    var projects by remember { mutableStateOf<List<Project>>(emptyList()) }
    var showNew by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val snack = remember { SnackbarHostState() }

    fun load() {
        scope.launch {
            loading = true; error = null
            try { projects = api.projects().projects } catch (e: Exception) { error = e.message }
            loading = false
        }
    }
    LaunchedEffect(Unit) { load() }

    Scaffold(
        topBar = { AppTopBar("Projects", "Coding workspace") },
        snackbarHost = { SnackbarHost(snack) },
        floatingActionButton = {
            FloatingActionButton(onClick = { showNew = true }, modifier = Modifier.semantics { contentDescription = "New project" }) {
                Icon(Icons.Filled.Add, contentDescription = "New project")
            }
        }
    ) { pad ->
        Box(Modifier.fillMaxSize().padding(pad)) {
            when {
                loading -> LoadingState("Loading projects…")
                error != null -> ErrorState(error!!) { load() }
                projects.isEmpty() -> EmptyState(Icons.Filled.Folder, "No projects yet", "Create a project, add files, and let agents build inside it.", "New project") { showNew = true }
                else -> LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    items(projects, key = { it.id }) { p ->
                        CardBox(onClick = { onOpenProject(p.id) }) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Box(Modifier.size(48.dp).clip(RoundedCornerShape(14.dp)).background(MaterialTheme.colorScheme.primaryContainer), contentAlignment = Alignment.Center) {
                                    Icon(Icons.Filled.Code, contentDescription = null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(24.dp))
                                }
                                Spacer(Modifier.width(12.dp))
                                Column(Modifier.weight(1f)) {
                                    Text(p.name, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold, maxLines = 1)
                                    if (p.description.isNotBlank()) Text(p.description, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 2)
                                    Text("${p.file_count} files · ${shortDate(p.updated_at)}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                            }
                        }
                    }
                }
            }
        }
    }
    if (showNew) {
        NewProjectSheet(api, onDismiss = { showNew = false }, onCreated = { id -> showNew = false; load(); if (id != null) onOpenProject(id) })
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun NewProjectSheet(api: ApiClient, onDismiss: () -> Unit, onCreated: (Int?) -> Unit) {
    val scope = rememberCoroutineScope()
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    var name by remember { mutableStateOf("") }
    var desc by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var localError by remember { mutableStateOf<String?>(null) }
    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = sheetState) {
        Column(Modifier.fillMaxWidth().navigationBarsPadding().imePadding().verticalScroll(rememberScrollState()).padding(16.dp)) {
            Text("New project", style = MaterialTheme.typography.titleLarge)
            Spacer(Modifier.height(16.dp))
            AppTextField(name, { name = it }, "Project name *", placeholder = "my-app")
            Spacer(Modifier.height(12.dp))
            AppTextField(desc, { desc = it }, "Description", placeholder = "What are you building?", singleLine = false, minLines = 2)
            if (localError != null) { Spacer(Modifier.height(10.dp)); Text(localError!!, color = MaterialTheme.colorScheme.error) }
            Spacer(Modifier.height(18.dp))
            PrimaryButton("Create project", loading = busy, enabled = name.isNotBlank(), onClick = {
                busy = true; localError = null
                scope.launch {
                    try {
                        val r = api.createProject(name.trim(), desc.trim())
                        if (r.project != null) onCreated(r.project.id) else { localError = r.error ?: "Could not create"; busy = false }
                    } catch (e: Exception) { localError = e.message; busy = false }
                }
            })
            Spacer(Modifier.height(10.dp))
            SecondaryButton("Cancel", onClick = { onDismiss() })
        }
    }
}

// ---------------- Project detail / file explorer ----------------
@Composable
fun ProjectDetailScreen(api: ApiClient, projectId: Int, onBack: () -> Unit, onOpenFile: (String) -> Unit, onOpenTerminal: () -> Unit) {
    var loading by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf<String?>(null) }
    var project by remember { mutableStateOf<Project?>(null) }
    var files by remember { mutableStateOf<List<ProjectFileMeta>>(emptyList()) }
    var query by remember { mutableStateOf("") }
    var showNewFile by remember { mutableStateOf(false) }
    var deleteTarget by remember { mutableStateOf<ProjectFileMeta?>(null) }
    val scope = rememberCoroutineScope()
    val snack = remember { SnackbarHostState() }

    fun load() {
        scope.launch {
            loading = true; error = null
            try {
                val d = api.project(projectId); project = d.project; files = d.files
            } catch (e: Exception) { error = e.message }
            loading = false
        }
    }
    LaunchedEffect(Unit) { load() }

    val shown = files.filter { query.isBlank() || it.path.contains(query, true) }

    Scaffold(
        topBar = {
            AppTopBar(project?.name ?: "Project", project?.description?.ifBlank { null }, onBack = onBack, actions = {
                IconButton(onClick = onOpenTerminal, modifier = Modifier.size(48.dp).semantics { contentDescription = "Open terminal checks" }) {
                    Icon(Icons.Filled.Terminal, contentDescription = "Terminal")
                }
            })
        },
        snackbarHost = { SnackbarHost(snack) },
        floatingActionButton = {
            FloatingActionButton(onClick = { showNewFile = true }, modifier = Modifier.semantics { contentDescription = "New file" }) {
                Icon(Icons.Filled.Add, contentDescription = "New file")
            }
        }
    ) { pad ->
        Box(Modifier.fillMaxSize().padding(pad)) {
            when {
                loading -> LoadingState("Loading files…")
                error != null -> ErrorState(error!!) { load() }
                else -> Column(Modifier.fillMaxSize()) {
                    OutlinedTextField(
                        value = query, onValueChange = { query = it },
                        modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 10.dp),
                        placeholder = { Text("Search files…") },
                        leadingIcon = { Icon(Icons.Filled.Search, contentDescription = null) },
                        singleLine = true, shape = RoundedCornerShape(14.dp)
                    )
                    if (shown.isEmpty()) {
                        EmptyState(Icons.Filled.Folder, "No files", "Add your first file with + , or let an agent task write into this project.", "New file") { showNewFile = true }
                    } else {
                        LazyColumn(contentPadding = PaddingValues(horizontal = 16.dp, vertical = 4.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            items(shown, key = { it.path }) { f ->
                                CardBox(onClick = { onOpenFile(f.path) }) {
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        Icon(Icons.Filled.Code, contentDescription = null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(22.dp))
                                        Spacer(Modifier.width(10.dp))
                                        Column(Modifier.weight(1f)) {
                                            Text(f.path, style = MaterialTheme.typography.bodyMedium, fontFamily = GeistMono, maxLines = 1)
                                            Text("${f.language.ifBlank { "text" }} · ${formatInt(f.size)} chars · ${shortDate(f.updated_at)}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                        }
                                        IconButton(onClick = { deleteTarget = f }, modifier = Modifier.size(48.dp).semantics { contentDescription = "Delete file" }) {
                                            Icon(Icons.Filled.DeleteOutline, contentDescription = "Delete", tint = MaterialTheme.colorScheme.error)
                                        }
                                    }
                                }
                            }
                            item { Spacer(Modifier.height(72.dp)) }
                        }
                    }
                }
            }
        }
    }

    if (showNewFile) {
        NewFileSheet(api, projectId, onDismiss = { showNewFile = false }, onCreated = { path -> showNewFile = false; load(); onOpenFile(path) })
    }
    deleteTarget?.let { f ->
        AlertDialog(
            onDismissRequest = { deleteTarget = null },
            title = { Text("Delete file?") },
            text = { Text("${f.path} will be removed from this project.") },
            confirmButton = {
                TextButton(onClick = {
                    deleteTarget = null
                    scope.launch {
                        try { api.deleteFile(projectId, f.path); load(); snack.showSnackbar("File deleted") }
                        catch (e: Exception) { snack.showSnackbar(e.message ?: "Delete failed") }
                    }
                }, modifier = Modifier.heightIn(min = 48.dp)) { Text("Delete", color = MaterialTheme.colorScheme.error) }
            },
            dismissButton = { TextButton(onClick = { deleteTarget = null }, modifier = Modifier.heightIn(min = 48.dp)) { Text("Cancel") } }
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun NewFileSheet(api: ApiClient, projectId: Int, onDismiss: () -> Unit, onCreated: (String) -> Unit) {
    val scope = rememberCoroutineScope()
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    var path by remember { mutableStateOf("") }
    var content by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var localError by remember { mutableStateOf<String?>(null) }
    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = sheetState) {
        Column(Modifier.fillMaxWidth().navigationBarsPadding().imePadding().verticalScroll(rememberScrollState()).padding(16.dp)) {
            Text("New file", style = MaterialTheme.typography.titleLarge)
            Spacer(Modifier.height(16.dp))
            AppTextField(path, { path = it }, "File path *", placeholder = "src/main.js")
            Spacer(Modifier.height(12.dp))
            AppTextField(content, { content = it }, "Initial content", singleLine = false, minLines = 4)
            if (localError != null) { Spacer(Modifier.height(10.dp)); Text(localError!!, color = MaterialTheme.colorScheme.error) }
            Spacer(Modifier.height(18.dp))
            PrimaryButton("Create file", loading = busy, enabled = path.isNotBlank(), onClick = {
                busy = true; localError = null
                scope.launch {
                    try {
                        val r = api.saveFile(projectId, path.trim(), content)
                        if (r.file != null) onCreated(r.file.path) else { localError = r.error ?: "Could not create"; busy = false }
                    } catch (e: Exception) { localError = e.message; busy = false }
                }
            })
            Spacer(Modifier.height(10.dp))
            SecondaryButton("Cancel", onClick = { onDismiss() })
        }
    }
}

// ---------------- Code editor ----------------
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CodeEditorScreen(api: ApiClient, projectId: Int, path: String, onBack: () -> Unit, onOpenTerminal: () -> Unit) {
    var loading by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf<String?>(null) }
    var content by remember { mutableStateOf("") }
    var original by remember { mutableStateOf("") }
    var language by remember { mutableStateOf("") }
    var saving by remember { mutableStateOf(false) }
    var checking by remember { mutableStateOf(false) }
    var checkSummary by remember { mutableStateOf<String?>(null) }
    var showDiff by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val snack = remember { SnackbarHostState() }
    val dirty = content != original

    fun load() {
        scope.launch {
            loading = true; error = null
            try {
                val f = api.projectFile(projectId, path).file
                if (f != null) { content = f.content; original = f.content; language = f.language }
                else error = "File not found"
            } catch (e: Exception) { error = e.message }
            loading = false
        }
    }
    LaunchedEffect(Unit) { load() }

    Scaffold(
        topBar = {
            AppTopBar(path.substringAfterLast("/"), if (dirty) "Unsaved changes" else language.ifBlank { "Editor" }, onBack = onBack, actions = {
                IconButton(onClick = {
                    checking = true
                    scope.launch {
                        try {
                            val r = api.checkCode(content, language.ifBlank { "text" })
                            checkSummary = if (r.ok) "✓ ${r.issues.size} info note(s) · ${r.lines} lines" else "✗ ${r.issues.count { it.level == "error" }} error(s)"
                            onOpenTerminal()
                        } catch (e: Exception) { snack.showSnackbar(e.message ?: "Check failed") }
                        checking = false
                    }
                }, modifier = Modifier.size(48.dp).semantics { contentDescription = "Run checks" }) {
                    if (checking) CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.dp) else Icon(Icons.Filled.PlayArrow, contentDescription = "Run checks")
                }
                IconButton(onClick = {
                    saving = true
                    scope.launch {
                        try {
                            val r = api.saveFile(projectId, path, content)
                            if (r.file != null) { original = content; snack.showSnackbar("Saved ✓") } else snack.showSnackbar(r.error ?: "Save failed")
                        } catch (e: Exception) { snack.showSnackbar(e.message ?: "Save failed") }
                        saving = false
                    }
                }, enabled = dirty && !saving, modifier = Modifier.size(48.dp).semantics { contentDescription = "Save file" }) {
                    if (saving) CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.dp) else Icon(Icons.Filled.Save, contentDescription = "Save")
                }
            })
        },
        snackbarHost = { SnackbarHost(snack) }
    ) { pad ->
        Box(Modifier.fillMaxSize().padding(pad)) {
            when {
                loading -> LoadingState("Opening file…")
                error != null -> ErrorState(error!!) { load() }
                else -> Column(Modifier.fillMaxSize()) {
                    Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        TextButton(onClick = { showDiff = true }, modifier = Modifier.heightIn(min = 48.dp)) { Icon(Icons.AutoMirrored.Filled.List, contentDescription = null, modifier = Modifier.size(18.dp)); Spacer(Modifier.width(6.dp)); Text("View changes") }
                        if (checkSummary != null) Text(checkSummary!!, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.align(Alignment.CenterVertically))
                    }
                    OutlinedTextField(
                        value = content, onValueChange = { content = it },
                        modifier = Modifier.fillMaxSize().padding(horizontal = 12.dp, vertical = 4.dp),
                        textStyle = MaterialTheme.typography.bodyMedium.copy(fontFamily = GeistMono, fontSize = MaterialTheme.typography.bodyMedium.fontSize),
                        shape = RoundedCornerShape(14.dp),
                        colors = androidx.compose.material3.OutlinedTextFieldDefaults.colors(
                            focusedContainerColor = MaterialTheme.colorScheme.surfaceContainerLowest,
                            unfocusedContainerColor = MaterialTheme.colorScheme.surfaceContainerLowest
                        )
                    )
                }
            }
        }
    }

    if (showDiff) {
        val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
        ModalBottomSheet(onDismissRequest = { showDiff = false }, sheetState = sheetState) {
            Column(Modifier.fillMaxWidth().navigationBarsPadding().padding(16.dp)) {
                Text("Changes vs saved version", style = MaterialTheme.typography.titleLarge)
                Spacer(Modifier.height(12.dp))
                Box(Modifier.fillMaxWidth().heightIn(max = 420.dp).clip(RoundedCornerShape(12.dp)).background(MaterialTheme.colorScheme.surfaceContainerLow).border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(12.dp)).verticalScroll(rememberScrollState()).padding(12.dp)) {
                    Text(
                        if (!dirty) "No unsaved changes." else diffPreview(original, content),
                        style = MaterialTheme.typography.bodySmall, fontFamily = GeistMono
                    )
                }
                Spacer(Modifier.height(14.dp))
                SecondaryButton("Close", onClick = { showDiff = false })
            }
        }
    }
}

private fun diffPreview(old: String, new: String): String {
    val o = old.lines(); val n = new.lines()
    val sb = StringBuilder()
    val max = maxOf(o.size, n.size)
    var shown = 0
    for (i in 0 until max) {
        val a = o.getOrNull(i); val b = n.getOrNull(i)
        when {
            a == b -> { if (shown < 60) { sb.append("  ").append(b).append("\n"); shown++ } }
            a != null && b != null -> { sb.append("- ").append(a).append("\n+ ").append(b).append("\n"); shown += 2 }
            a != null -> { sb.append("- ").append(a).append("\n"); shown++ }
            b != null -> { sb.append("+ ").append(b).append("\n"); shown++ }
        }
        if (shown > 120) { sb.append("… (truncated)\n"); break }
    }
    return sb.toString().ifBlank { "(empty)" }
}

// ---------------- Terminal / checks ----------------
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TerminalSheet(api: ApiClient, projectId: Int?, initialCode: String = "", initialLanguage: String = "javascript", onDismiss: () -> Unit) {
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val scope = rememberCoroutineScope()
    var code by remember { mutableStateOf(initialCode) }
    var lang by remember { mutableStateOf(initialLanguage) }
    var running by remember { mutableStateOf(false) }
    var output by remember { mutableStateOf("Static checks run on the server. Untrusted code is never executed there — run tests in your own sandbox or CI.\n") }
    var issues by remember { mutableStateOf<List<com.multiai.platform.data.CheckIssue>>(emptyList()) }

    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = sheetState) {
        Column(Modifier.fillMaxWidth().navigationBarsPadding().imePadding().verticalScroll(rememberScrollState()).padding(16.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Filled.Terminal, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                Spacer(Modifier.width(10.dp))
                Text("Terminal · Code checks", style = MaterialTheme.typography.titleLarge, modifier = Modifier.weight(1f))
                IconButton(onClick = onDismiss, modifier = Modifier.size(48.dp)) { Icon(Icons.Filled.Close, contentDescription = "Close terminal") }
            }
            Spacer(Modifier.height(10.dp))
            AppTextField(code, { code = it }, "Code to check", placeholder = "Paste code here…", singleLine = false, minLines = 4)
            Spacer(Modifier.height(10.dp))
            AppTextField(lang, { lang = it }, "Language", placeholder = "javascript")
            Spacer(Modifier.height(14.dp))
            PrimaryButton(if (running) "Checking…" else "Run checks", loading = running, enabled = code.isNotBlank(), onClick = {
                running = true
                scope.launch {
                    try {
                        val r = api.checkCode(code, lang.ifBlank { "text" })
                        issues = r.issues
                        output = "${if (r.ok) "✓ OK" else "✗ Issues found"} · ${r.lines} lines\n${r.note}\n" +
                            r.issues.joinToString("\n") { "${it.level.uppercase()} line ${it.line}: ${it.message}" }.ifBlank { "No issues detected." }
                    } catch (e: Exception) { output = "Error: ${e.message}" }
                    running = false
                }
            })
            Spacer(Modifier.height(14.dp))
            Box(
                Modifier.fillMaxWidth().heightIn(max = 300.dp).clip(RoundedCornerShape(12.dp))
                    .background(MaterialTheme.colorScheme.surfaceContainerLowest)
                    .border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(12.dp))
                    .verticalScroll(rememberScrollState()).horizontalScroll(rememberScrollState()).padding(12.dp)
            ) {
                Text(output, style = MaterialTheme.typography.bodySmall, fontFamily = GeistMono)
            }
            if (issues.isNotEmpty()) {
                Spacer(Modifier.height(8.dp))
                Text("${issues.size} finding(s)", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
}
