package com.multiai.platform.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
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
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.border
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.ChatBubbleOutline
import androidx.compose.material.icons.filled.Code
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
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
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.multiai.platform.data.ApiClient
import com.multiai.platform.data.SessionStore
import com.multiai.platform.ui.components.AppTextField
import com.multiai.platform.ui.components.PrimaryButton
import com.multiai.platform.ui.components.SecondaryButton
import com.multiai.platform.ui.theme.PrimaryAmber
import com.multiai.platform.ui.theme.PrimaryDeep
import com.multiai.platform.ui.theme.PrimaryLight
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

@Composable
fun SplashScreen(onDone: () -> Unit) {
    LaunchedEffect(Unit) { delay(1000); onDone() }
    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(
                Brush.linearGradient(
                    listOf(
                        MaterialTheme.colorScheme.background,
                        MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.45f)
                    )
                )
            )
            .padding(32.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        Box(
            Modifier
                .size(88.dp)
                .clip(RoundedCornerShape(26.dp))
                .background(Brush.linearGradient(listOf(PrimaryAmber, PrimaryLight, PrimaryDeep))),
            contentAlignment = Alignment.Center
        ) {
            Icon(Icons.Filled.AutoAwesome, contentDescription = null, tint = Color.White, modifier = Modifier.size(44.dp))
        }
        Spacer(Modifier.height(20.dp))
        Text("Multi-AI Platform", style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold)
        Spacer(Modifier.height(6.dp))
        Text("Chat · Coding Mode · Agents · Projects", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

data class OnboardingPage(val icon: androidx.compose.ui.graphics.vector.ImageVector, val title: String, val body: String)

@Composable
fun OnboardingScreen(onFinish: () -> Unit) {
    val pages = listOf(
        OnboardingPage(Icons.Filled.ChatBubbleOutline, "All your AI, one chat", "Switch between OpenAI, Claude, Gemini, DeepSeek and your own keys — with automatic failover when a provider is busy."),
        OnboardingPage(Icons.Filled.AutoAwesome, "Agent teams that work for you", "Planner, Coding, Research, Testing and Security agents collaborate on tasks with checkpoints and handoffs."),
        OnboardingPage(Icons.Filled.Code, "Code on the go", "Open projects, edit files and run checks from your phone. Push branches and pull requests to GitHub with your approval.")
    )
    var page by remember { mutableStateOf(0) }
    Column(
        modifier = Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background).padding(24.dp)
    ) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
            TextButton(onClick = onFinish, modifier = Modifier.heightIn(min = 48.dp)) { Text("Skip") }
        }
        Spacer(Modifier.weight(1f))
        val p = pages[page]
        Box(
            Modifier.size(84.dp).clip(RoundedCornerShape(26.dp)).background(MaterialTheme.colorScheme.primaryContainer).align(Alignment.CenterHorizontally),
            contentAlignment = Alignment.Center
        ) { Icon(p.icon, contentDescription = null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(40.dp)) }
        Spacer(Modifier.height(24.dp))
        Text(p.title, style = MaterialTheme.typography.headlineSmall, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
        Spacer(Modifier.height(10.dp))
        Text(p.body, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth().padding(horizontal = 8.dp))
        Spacer(Modifier.weight(1f))
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center) {
            pages.indices.forEach { i ->
                Box(
                    Modifier.height(8.dp).width(if (i == page) 28.dp else 8.dp)
                        .clip(RoundedCornerShape(4.dp))
                        .background(if (i == page) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outline)
                )
                if (i < pages.lastIndex) Spacer(Modifier.width(6.dp))
            }
        }
        Spacer(Modifier.height(20.dp))
        PrimaryButton(if (page == pages.lastIndex) "Get started" else "Next", onClick = {
            if (page == pages.lastIndex) onFinish() else page++
        })
    }
}

@Composable
fun LoginScreen(api: ApiClient, store: SessionStore, onLoggedIn: () -> Unit, onOpenSettings: () -> Unit, serverConfigRevision: Int = 0) {
    var email by remember { mutableStateOf(store.userEmail()) }
    var password by remember { mutableStateOf("") }
    var name by remember { mutableStateOf("") }
    var isRegister by remember { mutableStateOf(false) }
    var firstRun by remember { mutableStateOf(false) }
    var showPw by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var serverStatus by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    val configuredServer = remember(serverConfigRevision) { store.baseUrl() }

    LaunchedEffect(configuredServer) {
        if (configuredServer.isBlank()) {
            serverStatus = "Server URL is not configured. Open Server settings and enter the address of your Multi-AI backend before signing in or creating an account."
        } else {
            serverStatus = null
            try {
                val status = api.authStatus()
                firstRun = !status.hasUsers
                if (!status.hasUsers) isRegister = true
            } catch (e: Exception) {
                serverStatus = e.message ?: "Could not contact the configured server. Check Server settings and test the connection."
            }
        }
    }

    val validForm = configuredServer.isNotBlank() && email.trim().contains("@") &&
        (if (isRegister) (password.length >= 10 && name.isNotBlank()) else password.isNotEmpty())

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(
                Brush.verticalGradient(
                    listOf(
                        MaterialTheme.colorScheme.background,
                        MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.25f)
                    )
                )
            )
            .statusBarsPadding()
            .navigationBarsPadding()
            .imePadding()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 24.dp, vertical = 20.dp)
    ) {
        Spacer(Modifier.height(8.dp))
        Box(
            Modifier
                .size(64.dp)
                .clip(RoundedCornerShape(20.dp))
                .background(Brush.linearGradient(listOf(PrimaryAmber, PrimaryLight, PrimaryDeep))),
            contentAlignment = Alignment.Center
        ) { Icon(Icons.Filled.AutoAwesome, contentDescription = null, tint = Color.White, modifier = Modifier.size(32.dp)) }
        Spacer(Modifier.height(16.dp))
        Text(if (isRegister) "Create your account" else "Welcome back", style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold)
        Spacer(Modifier.height(6.dp))
        Text(
            if (isRegister) "Create your workspace account (the first user becomes admin)."
            else "Sign in to your Multi-AI workspace.",
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        if (serverStatus != null) {
            Spacer(Modifier.height(12.dp))
            Box(
                Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .background(if (configuredServer.isBlank()) MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.55f) else MaterialTheme.colorScheme.errorContainer.copy(alpha = 0.55f))
                    .padding(horizontal = 12.dp, vertical = 10.dp)
            ) {
                Text(serverStatus!!, style = MaterialTheme.typography.bodySmall, color = if (configuredServer.isBlank()) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.error)
            }
        }
        if (firstRun && isRegister) {
            Spacer(Modifier.height(12.dp))
            Box(
                Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .background(MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.55f))
                    .border(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.4f), RoundedCornerShape(12.dp))
                    .padding(horizontal = 12.dp, vertical = 10.dp)
            ) {
                Text(
                    "No accounts exist on this server yet. Create the first admin account to get started.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurface
                )
            }
        }
        Spacer(Modifier.height(20.dp))
        if (isRegister) {
            AppTextField(name, { name = it }, "Full name", placeholder = "Your name")
            Spacer(Modifier.height(14.dp))
        }
        AppTextField(email, { email = it }, "Email", placeholder = "you@example.com", keyboardType = KeyboardType.Email)
        Spacer(Modifier.height(14.dp))
        AppTextField(
            password, { password = it }, "Password",
            placeholder = if (isRegister) "At least 10 characters" else "Enter your password",
            password = !showPw,
            keyboardType = KeyboardType.Password,
            supportingText = if (isRegister) "${password.length} / 10+ characters${if (password.length >= 10) " ✓" else ""}" else null,
            trailingIcon = {
                IconButton(onClick = { showPw = !showPw }, modifier = Modifier.size(48.dp)) {
                    Icon(if (showPw) Icons.Filled.VisibilityOff else Icons.Filled.Visibility, contentDescription = if (showPw) "Hide password" else "Show password")
                }
            }
        )
        if (error != null) {
            Spacer(Modifier.height(12.dp))
            Box(
                Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .background(MaterialTheme.colorScheme.errorContainer.copy(alpha = 0.55f))
                    .padding(horizontal = 12.dp, vertical = 10.dp)
            ) {
                Text(error!!, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
            }
        }
        Spacer(Modifier.height(20.dp))
        PrimaryButton(
            text = if (isRegister) "Create account" else "Sign in",
            loading = busy,
            enabled = validForm && !busy,
            onClick = {
                busy = true
                error = null
                scope.launch {
                    try {
                        val res = if (isRegister) {
                            api.register(email.trim(), password, name.trim())
                        } else {
                            api.login(email.trim(), password)
                        }
                        if (res.user != null) {
                            store.setUserEmail(res.user.email)
                            busy = false
                            onLoggedIn()
                        } else {
                            busy = false
                            error = res.error ?: "Sign-in failed. Please try again."
                        }
                    } catch (e: Exception) {
                        busy = false
                        error = e.message ?: "Could not sign in."
                    }
                }
            }
        )
        Spacer(Modifier.height(8.dp))
        Row(
            Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.Center,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                if (isRegister) "Already have an account?" else "New here?",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            TextButton(onClick = { isRegister = !isRegister; error = null }, modifier = Modifier.heightIn(min = 48.dp)) {
                Text(if (isRegister) "Sign in" else "Create account", fontWeight = FontWeight.SemiBold)
            }
        }
        Spacer(Modifier.height(4.dp))
        SecondaryButton(if (configuredServer.isBlank()) "Configure server" else "Server settings", onClick = onOpenSettings)
        Spacer(Modifier.height(10.dp))
        Text(
            "Server: ${if (configuredServer.isBlank()) "not configured" else configuredServer.removePrefix("https://").removePrefix("http://")}",
            style = MaterialTheme.typography.labelSmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            textAlign = TextAlign.Center,
            maxLines = 1,
            modifier = Modifier.fillMaxWidth()
        )
        Spacer(Modifier.height(8.dp))
        Text(
            "Your API keys are stored encrypted on the server vault — never in this app, never in logs.",
            style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, textAlign = TextAlign.Center,
            modifier = Modifier.fillMaxWidth()
        )
    }
}
