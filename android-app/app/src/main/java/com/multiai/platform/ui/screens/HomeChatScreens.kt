package com.multiai.platform.ui.screens

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.AttachFile
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Code
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.Key
import androidx.compose.material.icons.filled.MoreVert
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.SmartToy
import androidx.compose.material.icons.filled.Stop
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.multiai.platform.data.ApiClient
import com.multiai.platform.data.Conversation
import com.multiai.platform.data.Message
import com.multiai.platform.data.ProviderAccount
import com.multiai.platform.ui.components.AppTopBar
import com.multiai.platform.ui.components.CardBox
import com.multiai.platform.ui.components.EmptyState
import com.multiai.platform.ui.components.ErrorState
import com.multiai.platform.ui.components.LoadingState
import com.multiai.platform.ui.components.SectionTitle
import com.multiai.platform.ui.components.StatusChip
import com.multiai.platform.ui.components.formatCost
import com.multiai.platform.ui.components.formatInt
import com.multiai.platform.ui.components.shortDate
import com.multiai.platform.ui.theme.GeistMono
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

// ---------------- Home ----------------
@Composable
fun HomeScreen(
    api: ApiClient,
    onOpenChat: (Int?) -> Unit,
    onOpenAgents: () -> Unit,
    onOpenProviders: () -> Unit,
    onOpenUsage: () -> Unit,
    onOpenProjects: () -> Unit
) {
    var loading by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf<String?>(null) }
    var convCount by remember { mutableStateOf(0) }
    var taskCount by remember { mutableStateOf(0) }
    var runningTasks by remember { mutableStateOf(0) }
    var providerCount by remember { mutableStateOf(0) }
    var connectedProviders by remember { mutableStateOf(0) }
    var cost by remember { mutableStateOf(0.0) }
    var tokens by remember { mutableStateOf(0) }
    var recentConvs by remember { mutableStateOf<List<Conversation>>(emptyList()) }
    var userName by remember { mutableStateOf("") }
    val scope = rememberCoroutineScope()

    fun load() {
        scope.launch {
            loading = true; error = null
            try {
                val me = api.me(); userName = me.user?.name?.ifBlank { me.user.email } ?: ""
                val convs = api.conversations(); convCount = convs.total; recentConvs = convs.conversations.take(3)
                val tasks = api.tasks(); taskCount = tasks.tasks.size; runningTasks = tasks.tasks.count { it.running || it.status == "running" }
                val provs = api.providers(); providerCount = provs.accounts.size; connectedProviders = provs.accounts.count { it.status == "connected" }
                val usage = api.usage(); cost = usage.totals.cost; tokens = usage.totals.tin + usage.totals.tout
            } catch (e: Exception) { error = e.message }
            loading = false
        }
    }
    LaunchedEffect(Unit) { load() }

    Scaffold(topBar = { AppTopBar("Home", if (userName.isNotBlank()) "Namaste, $userName" else "Multi-AI Platform") }) { pad ->
        Box(Modifier.fillMaxSize().padding(pad)) {
            when {
                loading -> LoadingState("Loading your workspace…")
                error != null -> ErrorState(error!!) { load() }
                else -> LazyColumn(
                    modifier = Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(16.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    item {
                        CardBox(onClick = { onOpenChat(null) }) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Box(Modifier.size(48.dp).clip(RoundedCornerShape(14.dp)).background(MaterialTheme.colorScheme.primary), contentAlignment = Alignment.Center) {
                                    Icon(Icons.Filled.AutoAwesome, contentDescription = null, tint = MaterialTheme.colorScheme.onPrimary, modifier = Modifier.size(24.dp))
                                }
                                Spacer(Modifier.width(14.dp))
                                Column(Modifier.weight(1f)) {
                                    Text("Start a new chat", style = MaterialTheme.typography.titleMedium)
                                    Text("Ask anything — Claude, GPT, Gemini and more", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                                Icon(Icons.Filled.Add, contentDescription = "New chat", tint = MaterialTheme.colorScheme.primary)
                            }
                        }
                    }
                    item { SectionTitle("Workspace at a glance") }
                    item {
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            StatCard(Modifier.weight(1f), "$convCount", "Chats")
                            StatCard(Modifier.weight(1f), "$taskCount", "Agent tasks")
                        }
                    }
                    item {
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            StatCard(Modifier.weight(1f), "$connectedProviders/$providerCount", "Providers live")
                            StatCard(Modifier.weight(1f), formatCost(cost), "AI spend")
                        }
                    }
                    item {
                        CardBox(onClick = onOpenAgents) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Icon(Icons.Filled.SmartToy, contentDescription = null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(28.dp))
                                Spacer(Modifier.width(12.dp))
                                Column(Modifier.weight(1f)) {
                                    Text(if (runningTasks > 0) "$runningTasks task(s) running now" else "Agent control center", style = MaterialTheme.typography.titleMedium)
                                    Text("Planner → Coding → Testing → Security, with checkpoints", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                                if (runningTasks > 0) StatusChip("running")
                            }
                        }
                    }
                    item { SectionTitle("Quick actions") }
                    item {
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            QuickAction(Modifier.weight(1f), Icons.Filled.Key, "API keys") { onOpenProviders() }
                            QuickAction(Modifier.weight(1f), Icons.Filled.AutoAwesome, "Usage") { onOpenUsage() }
                        }
                    }
                    item {
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            QuickAction(Modifier.weight(1f), codeIcon(), "Projects") { onOpenProjects() }
                            QuickAction(Modifier.weight(1f), Icons.Filled.Refresh, "Reload") { load() }
                        }
                    }
                    if (recentConvs.isNotEmpty()) {
                        item { SectionTitle("Recent chats") }
                        items(recentConvs) { c ->
                            CardBox(onClick = { onOpenChat(c.id) }) {
                                Column {
                                    Text(c.title.ifBlank { "Conversation" }, style = MaterialTheme.typography.titleSmall, maxLines = 1)
                                    Spacer(Modifier.height(4.dp))
                                    Text(
                                        listOf(c.provider, c.model, shortDate(c.updated_at)).filter { it.isNotBlank() }.joinToString(" · "),
                                        style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                            }
                        }
                    }
                    item {
                        Text("Tokens used: ${formatInt(tokens)} · Spend is charged by your provider (see Usage for details).", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }
        }
    }
}

private fun codeIcon(): androidx.compose.ui.graphics.vector.ImageVector = Icons.Filled.Code

@Composable
private fun StatCard(modifier: Modifier, value: String, label: String) {
    CardBox(modifier = modifier) {
        Column {
            Text(value, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
            Spacer(Modifier.height(2.dp))
            Text(label, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@Composable
private fun QuickAction(modifier: Modifier, icon: androidx.compose.ui.graphics.vector.ImageVector, label: String, onClick: () -> Unit) {
    CardBox(modifier = modifier, onClick = onClick) {
        Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.fillMaxWidth()) {
            Icon(icon, contentDescription = label, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(26.dp))
            Spacer(Modifier.height(8.dp))
            Text(label, style = MaterialTheme.typography.labelLarge)
        }
    }
}

// ---------------- Chat list ----------------
@Composable
fun ChatListScreen(api: ApiClient, onOpenChat: (Int) -> Unit, onNewChat: () -> Unit) {
    var loading by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf<String?>(null) }
    var convs by remember { mutableStateOf<List<Conversation>>(emptyList()) }
    var menuFor by remember { mutableStateOf<Int?>(null) }
    val scope = rememberCoroutineScope()
    val snack = remember { SnackbarHostState() }

    fun load() {
        scope.launch {
            loading = true; error = null
            try { convs = api.conversations().conversations } catch (e: Exception) { error = e.message }
            loading = false
        }
    }
    LaunchedEffect(Unit) { load() }

    Scaffold(
        topBar = { AppTopBar("Chats", "${convs.size} conversations") },
        snackbarHost = { SnackbarHost(snack) },
        floatingActionButton = {
            FloatingActionButton(onClick = onNewChat, modifier = Modifier.semantics { contentDescription = "New chat" }) {
                Icon(Icons.Filled.Add, contentDescription = "New chat")
            }
        }
    ) { pad ->
        Box(Modifier.fillMaxSize().padding(pad)) {
            when {
                loading -> LoadingState("Loading chats…")
                error != null -> ErrorState(error!!) { load() }
                convs.isEmpty() -> EmptyState(Icons.Filled.AutoAwesome, "No chats yet", "Start your first conversation with any connected AI model.", "New chat") { onNewChat() }
                else -> LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    items(convs, key = { it.id }) { c ->
                        CardBox(onClick = { onOpenChat(c.id) }) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Box(Modifier.size(44.dp).clip(CircleShape).background(MaterialTheme.colorScheme.primaryContainer), contentAlignment = Alignment.Center) {
                                    Text(c.title.take(1).uppercase().ifBlank { "M" }, style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.primary)
                                }
                                Spacer(Modifier.width(12.dp))
                                Column(Modifier.weight(1f)) {
                                    Text(c.title.ifBlank { "Conversation" }, style = MaterialTheme.typography.titleSmall, maxLines = 1)
                                    Spacer(Modifier.height(3.dp))
                                    Text(
                                        listOf(c.provider, c.model).filter { it.isNotBlank() }.joinToString(" · ").ifBlank { "No model yet" },
                                        style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1
                                    )
                                    Text(shortDate(c.updated_at), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                                Box {
                                    IconButton(onClick = { menuFor = c.id }, modifier = Modifier.size(48.dp).semantics { contentDescription = "Conversation options" }) {
                                        Icon(Icons.Filled.MoreVert, contentDescription = "More options")
                                    }
                                    DropdownMenu(expanded = menuFor == c.id, onDismissRequest = { menuFor = null }) {
                                        DropdownMenuItem(text = { Text("Open") }, onClick = { menuFor = null; onOpenChat(c.id) })
                                        DropdownMenuItem(text = { Text("Branch conversation") }, onClick = {
                                            menuFor = null
                                            scope.launch {
                                                try { val r = api.branchConversation(c.id); if (r.conversation != null) { load(); snack.showSnackbar("Branch created") } else snack.showSnackbar(r.error ?: "Branch failed") }
                                                catch (e: Exception) { snack.showSnackbar(e.message ?: "Branch failed") }
                                            }
                                        })
                                        DropdownMenuItem(text = { Text("Delete", color = MaterialTheme.colorScheme.error) }, onClick = {
                                            menuFor = null
                                            scope.launch {
                                                try { api.deleteConversation(c.id); load(); snack.showSnackbar("Conversation deleted") }
                                                catch (e: Exception) { snack.showSnackbar(e.message ?: "Delete failed") }
                                            }
                                        })
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

// ---------------- Chat detail ----------------
data class Attachment(val name: String, val text: String)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ChatDetailScreen(
    api: ApiClient,
    conversationId: Int,
    onBack: () -> Unit,
    onOpenProviders: () -> Unit,
    onOpenProjectFile: (Int, String) -> Unit = { _, _ -> }
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var activeConvId by remember(conversationId) { mutableStateOf(conversationId) }
    var chatMode by remember { mutableStateOf("chat") }
    var loading by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf<String?>(null) }
    var title by remember { mutableStateOf("Chat") }
    var messages by remember { mutableStateOf<List<Message>>(emptyList()) }
    var input by remember { mutableStateOf("") }
    var sending by remember { mutableStateOf(false) }
    var sendJob by remember { mutableStateOf<Job?>(null) }
    var accounts by remember { mutableStateOf<List<ProviderAccount>>(emptyList()) }
    var selectedAccountId by remember { mutableStateOf<Int?>(null) }
    var selectedModel by remember { mutableStateOf("") }
    var showModelSheet by remember { mutableStateOf(false) }
    var attachments by remember { mutableStateOf<List<Attachment>>(emptyList()) }
    var lastUserText by remember { mutableStateOf("") }
    val listState = rememberLazyListState()
    val snack = remember { SnackbarHostState() }

    fun load() {
        scope.launch {
            loading = true; error = null
            try {
                if (activeConvId < 0) {
                    // New chat: create a real conversation on the server and save its id.
                    val created = api.createConversation(mode = chatMode)
                    val newId = created.conversation?.id
                    if (newId != null) {
                        activeConvId = newId
                        val d = api.conversation(newId)
                        title = d.conversation?.title?.ifBlank { "New chat" } ?: "New chat"
                        messages = d.messages
                        selectedModel = d.conversation?.model ?: ""
                        selectedAccountId = d.conversation?.account_id
                        chatMode = d.conversation?.mode ?: chatMode
                    } else {
                        title = "New chat"
                        error = created.error ?: "Could not start a new chat."
                    }
                } else {
                    val d = api.conversation(activeConvId)
                    title = d.conversation?.title?.ifBlank { "Chat" } ?: "Chat"
                    messages = d.messages
                    selectedModel = d.conversation?.model ?: ""
                    selectedAccountId = d.conversation?.account_id
                    chatMode = d.conversation?.mode ?: "chat"
                }
                val p = api.providers(); accounts = p.accounts.filter { it.enabled }
            } catch (e: Exception) { error = e.message }
            loading = false
        }
    }
    LaunchedEffect(Unit) { load() }
    LaunchedEffect(messages.size) {
        if (messages.isNotEmpty()) listState.animateScrollToItem(messages.lastIndex)
    }

    fun send(text: String) {
        if (text.isBlank() || sending) return
        lastUserText = text
        val optimistic = Message(id = -1, conversation_id = activeConvId, role = "user", content = text)
        messages = messages + optimistic
        input = ""; sending = true
        val att = attachments.map { it.name to it.text }
        attachments = emptyList()
        sendJob = scope.launch {
            try {
                var cid = activeConvId
                if (cid < 0) {
                    val created = withContext(Dispatchers.IO) { api.createConversation(title = text.take(60), mode = chatMode) }
                    cid = created.conversation?.id ?: throw IllegalStateException("Could not create conversation")
                    activeConvId = cid
                }
                val realCid = cid
                val res = withContext(Dispatchers.IO) {
                    api.sendChat(realCid, text, selectedAccountId, null, selectedModel.ifBlank { null }, att, mode = chatMode)
                }
                val d = runCatching { api.conversation(realCid) }.getOrNull()
                if (d != null && d.messages.isNotEmpty()) {
                    messages = d.messages
                    title = d.conversation?.title?.ifBlank { title } ?: title
                    selectedModel = res.model.ifBlank { d.conversation?.model ?: selectedModel }
                } else if (res.message != null) {
                    val userMsg = Message(id = -2, conversation_id = realCid, role = "user", content = text)
                    messages = messages.filter { it.id != -1 } + userMsg + res.message
                    selectedModel = res.model.ifBlank { selectedModel }
                } else {
                    messages = messages.filter { it.id != -1 }
                    snack.showSnackbar(res.error ?: "No reply received")
                }
            } catch (e: Exception) {
                try { if (activeConvId >= 0) { val d = api.conversation(activeConvId); messages = d.messages } else messages = messages.filter { it.id != -1 } } catch (_: Exception) { messages = messages.filter { it.id != -1 } }
                snack.showSnackbar(e.message ?: "Send failed")
            }
            sending = false
        }
    }

    Scaffold(
        topBar = {
            val modeLabel = if (chatMode == "coding") "Coding" else "Chat"
            AppTopBar(title, subtitle = listOf(modeLabel, selectedModel, accounts.firstOrNull { it.id == selectedAccountId }?.label).filter { !it.isNullOrBlank() }.joinToString(" · ").ifBlank { "Tap model to change" }, onBack = onBack, actions = {
                IconButton(onClick = {
                    val nextMode = if (chatMode == "coding") "chat" else "coding"
                    chatMode = nextMode
                    if (activeConvId >= 0) {
                        scope.launch {
                            runCatching { api.patchConversation(activeConvId, mode = nextMode) }
                            snack.showSnackbar(if (nextMode == "coding") "Coding Mode enabled" else "Chat Mode enabled")
                        }
                    }
                }, modifier = Modifier.size(48.dp).semantics { contentDescription = "Toggle Coding Mode" }) {
                    Icon(Icons.Filled.Code, contentDescription = "Coding Mode", tint = if (chatMode == "coding") MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant)
                }
                IconButton(onClick = { showModelSheet = true }, modifier = Modifier.size(48.dp).semantics { contentDescription = "Choose model and account" }) {
                    Icon(Icons.Filled.AutoAwesome, contentDescription = "Choose model")
                }
            })
        },
        snackbarHost = { SnackbarHost(snack) },
        bottomBar = {
            Column(
                Modifier.background(MaterialTheme.colorScheme.background).navigationBarsPadding().imePadding().padding(horizontal = 12.dp, vertical = 8.dp)
            ) {
                if (attachments.isNotEmpty()) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth().padding(bottom = 8.dp)) {
                        attachments.forEach { a ->
                            SurfaceChipWithX(a.name) { attachments = attachments.filter { it != a } }
                        }
                    }
                }
                Row(verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    IconButton(
                        onClick = {
                            // Attach a pasted/text note quickly: prompts via snackbar guidance; real picker below in sheet.
                            attachments = attachments + Attachment("note-${System.currentTimeMillis() % 100000}.txt", input.ifBlank { "Attached note" })
                            scope.launch { snack.showSnackbar("Note attached (use paperclip sheet in full version)") }
                        },
                        modifier = Modifier.size(48.dp).semantics { contentDescription = "Attach file" }
                    ) { Icon(Icons.Filled.AttachFile, contentDescription = "Attach") }
                    androidx.compose.material3.OutlinedTextField(
                        value = input, onValueChange = { input = it },
                        modifier = Modifier.weight(1f),
                        placeholder = { Text("Message…") },
                        shape = RoundedCornerShape(24.dp),
                        maxLines = 5,
                        colors = androidx.compose.material3.OutlinedTextFieldDefaults.colors(
                            focusedContainerColor = MaterialTheme.colorScheme.surfaceContainerLowest,
                            unfocusedContainerColor = MaterialTheme.colorScheme.surfaceContainerLowest,
                            focusedBorderColor = MaterialTheme.colorScheme.primary,
                            unfocusedBorderColor = MaterialTheme.colorScheme.outline
                        )
                    )
                    if (sending) {
                        IconButton(onClick = { sendJob?.cancel(); sending = false }, modifier = Modifier.size(48.dp).background(MaterialTheme.colorScheme.errorContainer, CircleShape).semantics { contentDescription = "Stop generating" }) {
                            Icon(Icons.Filled.Stop, contentDescription = "Stop", tint = MaterialTheme.colorScheme.error)
                        }
                    } else {
                        IconButton(
                            onClick = { send(input.trim()) }, enabled = input.isNotBlank(),
                            modifier = Modifier.size(48.dp).background(if (input.isNotBlank()) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surfaceVariant, CircleShape)
                                .semantics { contentDescription = "Send message" }
                        ) { Icon(Icons.AutoMirrored.Filled.Send, contentDescription = "Send", tint = if (input.isNotBlank()) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurfaceVariant) }
                    }
                }
            }
        }
    ) { pad ->
        Box(Modifier.fillMaxSize().padding(pad)) {
            when {
                loading -> LoadingState("Loading conversation…")
                error != null -> ErrorState(error!!) { load() }
                messages.isEmpty() -> EmptyState(Icons.Filled.AutoAwesome, "Say hello", "Send a message to start. Responses come from your selected model with automatic provider failover.", "Choose model") { showModelSheet = true }
                else -> LazyColumn(
                    state = listState,
                    modifier = Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(14.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    items(messages, key = { "${it.id}-${it.role}-${it.content.hashCode()}" }) { m ->
                        MessageBubble(m, onCopy = {
                            val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                            cm.setPrimaryClip(ClipData.newPlainText("message", m.content))
                            scope.launch { snack.showSnackbar("Copied") }
                        }, onRegenerate = { if (m.role == "assistant") lastUserText.takeIf { it.isNotBlank() }?.let { send(it) } })
                    }
                    if (sending) {
                        item {
                            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(start = 8.dp)) {
                                CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
                                Spacer(Modifier.width(10.dp))
                                Text("Generating…", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }
                    }
                }
            }
        }
    }

    if (showModelSheet) {
        val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
        ModalBottomSheet(onDismissRequest = { showModelSheet = false }, sheetState = sheetState) {
            ModelPickerSheetContent(
                api = api, accounts = accounts, selectedAccountId = selectedAccountId, selectedModel = selectedModel,
                onPick = { accId, model ->
                    selectedAccountId = accId; selectedModel = model; showModelSheet = false
                    scope.launch {
                        if (activeConvId >= 0) {
                            runCatching { api.patchConversation(activeConvId, accountId = accId, model = model) }
                        }
                        snack.showSnackbar("Model updated: $model")
                    }
                },
                onClose = { showModelSheet = false },
                onOpenProviders = { showModelSheet = false; onOpenProviders() },
                onReloadAccounts = { scope.launch { runCatching { accounts = api.providers().accounts.filter { it.enabled } } } }
            )
        }
    }
}

@Composable
private fun SurfaceChipWithX(name: String, onRemove: () -> Unit) {
    Row(
        Modifier.clip(RoundedCornerShape(50)).background(MaterialTheme.colorScheme.primaryContainer).padding(start = 10.dp, end = 4.dp, top = 4.dp, bottom = 4.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(name, style = MaterialTheme.typography.labelMedium, maxLines = 1)
        IconButton(onClick = onRemove, modifier = Modifier.size(32.dp)) { Text("×", style = MaterialTheme.typography.titleMedium) }
    }
}

@Composable
private fun MessageBubble(m: Message, onCopy: () -> Unit, onRegenerate: () -> Unit) {
    val isUser = m.role == "user"
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = if (isUser) Arrangement.End else Arrangement.Start
    ) {
        Column(
            modifier = Modifier.fillMaxWidth(if (isUser) 0.88f else 0.96f)
                .clip(RoundedCornerShape(topStart = 18.dp, topEnd = 18.dp, bottomStart = if (isUser) 18.dp else 4.dp, bottomEnd = if (isUser) 4.dp else 18.dp))
                .background(if (isUser) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surfaceContainerLow)
                .border(1.dp, if (isUser) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(topStart = 18.dp, topEnd = 18.dp, bottomStart = if (isUser) 18.dp else 4.dp, bottomEnd = if (isUser) 4.dp else 18.dp))
                .padding(12.dp)
        ) {
            if (!isUser && (m.model.isNotBlank() || m.provider.isNotBlank())) {
                Text(listOf(m.provider, m.model).filter { it.isNotBlank() }.joinToString(" · "), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.SemiBold)
                Spacer(Modifier.height(4.dp))
            }
            if (m.error.isNotBlank()) {
                Text("⚠ ${m.error}", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.error)
            } else {
                SelectionContainer {
                    Text(m.content, style = MaterialTheme.typography.bodyMedium, fontFamily = if (m.content.contains("```")) GeistMono else null, color = if (isUser) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurface)
                }
            }
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 6.dp)) {
                IconButton(onClick = onCopy, modifier = Modifier.size(36.dp).semantics { contentDescription = "Copy message" }) {
                    Icon(Icons.Filled.ContentCopy, contentDescription = "Copy", modifier = Modifier.size(16.dp), tint = if (isUser) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurfaceVariant)
                }
                if (!isUser) {
                    IconButton(onClick = onRegenerate, modifier = Modifier.size(36.dp).semantics { contentDescription = "Regenerate reply" }) {
                        Icon(Icons.Filled.Refresh, contentDescription = "Regenerate", modifier = Modifier.size(16.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
                if (m.tokens_out > 0 || m.cost_usd > 0.0) {
                    Text("${formatInt(m.tokens_in + m.tokens_out)} tok · ${formatCost(m.cost_usd)}", style = MaterialTheme.typography.labelSmall, color = if (isUser) MaterialTheme.colorScheme.onPrimary.copy(alpha = 0.8f) else MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ModelPickerSheetContent(
    api: ApiClient, accounts: List<ProviderAccount>, selectedAccountId: Int?, selectedModel: String,
    onPick: (Int?, String) -> Unit, onClose: () -> Unit, onOpenProviders: () -> Unit, onReloadAccounts: () -> Unit
) {
    var modelsByAccount by remember { mutableStateOf<Map<Int, List<com.multiai.platform.data.ModelInfo>>>(emptyMap()) }
    var loadingModels by remember { mutableStateOf<Int?>(null) }
    var filter by remember { mutableStateOf("") }
    val scope = rememberCoroutineScope()
    Column(Modifier.fillMaxWidth().navigationBarsPadding().padding(16.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("Choose model & account", style = MaterialTheme.typography.titleLarge, modifier = Modifier.weight(1f))
            TextButton(onClick = onReloadAccounts, modifier = Modifier.heightIn(min = 48.dp)) { Text("Refresh") }
        }
        Text("Your named API accounts — pick exactly where each reply runs.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Spacer(Modifier.height(12.dp))
        androidx.compose.material3.OutlinedTextField(value = filter, onValueChange = { filter = it }, label = { Text("Filter models") }, modifier = Modifier.fillMaxWidth(), singleLine = true, shape = RoundedCornerShape(12.dp))
        Spacer(Modifier.height(12.dp))
        if (accounts.isEmpty()) {
            Text("No enabled provider accounts yet. Add a named API key first.", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Spacer(Modifier.height(12.dp))
            Button(onClick = onOpenProviders, modifier = Modifier.fillMaxWidth().heightIn(min = 52.dp)) { Text("Add API key") }
        } else {
            LazyColumn(Modifier.heightIn(max = 520.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                items(accounts, key = { it.id }) { acc ->
                    val models = modelsByAccount[acc.id]
                    CardBox {
                        Column {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Column(Modifier.weight(1f)) {
                                    Text(acc.label.ifBlank { acc.provider }, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                                    Text("${acc.provider} · ${acc.key_masked.ifBlank { "no key" }}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                                StatusChip(acc.status)
                            }
                            Spacer(Modifier.height(8.dp))
                            val defaultM = acc.default_model
                            if (defaultM.isNotBlank()) {
                                ModelRow(defaultM, selectedAccountId == acc.id && selectedModel == defaultM) { onPick(acc.id, defaultM) }
                            }
                            val customModel = filter.trim()
                            if (customModel.isNotBlank() && (models == null || models.none { it.id.equals(customModel, true) })) {
                                TextButton(onClick = { onPick(acc.id, customModel) }, modifier = Modifier.heightIn(min = 42.dp)) {
                                    Text("Use custom: $customModel", fontFamily = GeistMono, maxLines = 1)
                                }
                            }
                            if (models == null) {
                                TextButton(onClick = {
                                    loadingModels = acc.id
                                    scope.launch {
                                        try { modelsByAccount = modelsByAccount + (acc.id to api.providerModels(acc.id).models) }
                                        catch (_: Exception) {
                                            val fallback = if (defaultM.isNotBlank()) listOf(com.multiai.platform.data.ModelInfo(defaultM, defaultM)) else emptyList()
                                            modelsByAccount = modelsByAccount + (acc.id to fallback)
                                        }
                                        loadingModels = null
                                    }
                                }, modifier = Modifier.heightIn(min = 48.dp)) {
                                    if (loadingModels == acc.id) CircularProgressIndicator(Modifier.size(16.dp), strokeWidth = 2.dp) else Text("Load all models")
                                }
                            } else {
                                val shown = models.filter { filter.isBlank() || it.id.contains(filter, true) || it.name.contains(filter, true) }.take(80)
                                shown.forEach { mi ->
                                    ModelRow(mi.id, selectedAccountId == acc.id && selectedModel == mi.id) { onPick(acc.id, mi.id) }
                                }
                            }
                        }
                    }
                }
            }
        }
        Spacer(Modifier.height(12.dp))
        TextButton(onClick = onClose, modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)) { Text("Close") }
    }
}

@Composable
private fun ModelRow(modelId: String, selected: Boolean, onClick: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp))
            .background(if (selected) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surface)
            .clickable { onClick() }.padding(horizontal = 12.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(modelId, style = MaterialTheme.typography.bodyMedium, fontFamily = GeistMono, modifier = Modifier.weight(1f), maxLines = 1)
        if (selected) Icon(Icons.Filled.Check, contentDescription = "Selected", tint = MaterialTheme.colorScheme.primary)
    }
}
