package com.multiai.platform

import android.app.Application
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Chat
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.Code
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.MoreHoriz
import androidx.compose.material.icons.filled.SmartToy
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import com.multiai.platform.data.ApiClient
import com.multiai.platform.data.AppState
import com.multiai.platform.data.SessionStore
import com.multiai.platform.ui.screens.AgentsScreen
import com.multiai.platform.ui.screens.AgentDetailScreen
import com.multiai.platform.ui.screens.ChatDetailScreen
import com.multiai.platform.ui.screens.ChatListScreen
import com.multiai.platform.ui.screens.CodeEditorScreen
import com.multiai.platform.ui.screens.GitHubScreen
import com.multiai.platform.ui.screens.HomeScreen
import com.multiai.platform.ui.screens.IntegrationsScreen
import com.multiai.platform.ui.screens.KnowledgeScreen
import com.multiai.platform.ui.screens.LoginScreen
import com.multiai.platform.ui.screens.MoreScreen
import com.multiai.platform.ui.screens.NotificationsScreen
import com.multiai.platform.ui.screens.OnboardingScreen
import com.multiai.platform.ui.screens.ProfileScreen
import com.multiai.platform.ui.screens.ProjectDetailScreen
import com.multiai.platform.ui.screens.ProjectsScreen
import com.multiai.platform.ui.screens.ProvidersScreen
import com.multiai.platform.ui.screens.SecuritySettingsScreen
import com.multiai.platform.ui.screens.SettingsScreen
import com.multiai.platform.ui.screens.SplashScreen
import com.multiai.platform.ui.screens.TaskDetailScreen
import com.multiai.platform.ui.screens.TerminalSheet
import com.multiai.platform.ui.screens.UpdateCenterScreen
import com.multiai.platform.ui.screens.UsageScreen
import com.multiai.platform.ui.theme.MultiAITheme
import com.multiai.platform.ui.theme.ThemeMode
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

class MultiAIApp : Application()

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val store = SessionStore(this)
        val api = ApiClient(store)
        setContent {
            var themeModeName by remember { mutableStateOf(store.themeMode()) }
            val mode = when (themeModeName) {
                "light" -> ThemeMode.LIGHT
                "dark" -> ThemeMode.DARK
                else -> ThemeMode.SYSTEM
            }
            MultiAITheme(mode = mode) {
                MultiAIAppRoot(api = api, store = store, themeModeName = themeModeName, onThemeChange = { v ->
                    themeModeName = v; store.setThemeMode(v)
                })
            }
        }
    }
}

private data class Tab(val route: String, val label: String, val icon: androidx.compose.ui.graphics.vector.ImageVector)

@Composable
private fun MultiAIAppRoot(api: ApiClient, store: SessionStore, themeModeName: String, onThemeChange: (String) -> Unit) {
    val nav = rememberNavController()
    var booted by remember { mutableStateOf(false) }
    var loggedIn by remember { mutableStateOf(false) }
    var serverConfigRevision by remember { mutableStateOf(0) }
    val onboarded = remember { store.onboarded() }
    var showTerminalFor by remember { mutableStateOf<Pair<Int?, String>?>(null) } // projectId, initialCode

    LaunchedEffect(Unit) {
        val ok = withContext(Dispatchers.IO) {
            try { api.me().user != null } catch (_: Exception) { false }
        }
        loggedIn = ok
        booted = true
    }
    val expired by AppState.sessionExpired.collectAsState()
    LaunchedEffect(expired) {
        if (expired > 0 && booted && loggedIn) {
            loggedIn = false
            nav.navigate("login") { popUpTo(0) { inclusive = true }; launchSingleTop = true }
        }
    }

    val backStack by nav.currentBackStackEntryAsState()
    val currentRoute = backStack?.destination?.route ?: ""
    val topLevel = listOf("home", "chatlist", "agents", "projects", "more")
    val showBar = booted && loggedIn && (currentRoute in topLevel || currentRoute.startsWith("chat/") || currentRoute.startsWith("task/") || currentRoute.startsWith("project/"))

    val tabs = listOf(
        Tab("home", "Home", Icons.Filled.Home),
        Tab("chatlist", "Chat", Icons.AutoMirrored.Filled.Chat),
        Tab("agents", "Agents", Icons.Filled.SmartToy),
        Tab("projects", "Projects", Icons.Filled.Code),
        Tab("more", "More", Icons.Filled.MoreHoriz)
    )

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        bottomBar = {
            if (showBar) {
                NavigationBar(containerColor = MaterialTheme.colorScheme.surfaceContainerLow) {
                    tabs.forEach { tab ->
                        val selected = currentRoute == tab.route || (tab.route == "chatlist" && currentRoute.startsWith("chat/")) ||
                            (tab.route == "agents" && currentRoute.startsWith("task/")) ||
                            (tab.route == "projects" && currentRoute.startsWith("project/"))
                        NavigationBarItem(
                            selected = selected,
                            onClick = {
                                nav.navigate(tab.route) {
                                    popUpTo(nav.graph.findStartDestination().id) { saveState = true }
                                    launchSingleTop = true
                                    restoreState = true
                                }
                            },
                            icon = { Icon(tab.icon, contentDescription = tab.label, modifier = Modifier.size(24.dp)) },
                            label = { Text(tab.label) },
                            modifier = Modifier.semantics { contentDescription = tab.label }
                        )
                    }
                }
            }
        }
    ) { innerPad ->
        Box(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background).padding(innerPad)) {
            NavHost(navController = nav, startDestination = "splash") {
                composable("splash") {
                    SplashScreen(onDone = {
                        val dest = when {
                            !onboarded -> "onboarding"
                            loggedIn -> "home"
                            else -> "login"
                        }
                        nav.navigate(dest) { popUpTo("splash") { inclusive = true } }
                    })
                }
                composable("onboarding") {
                    OnboardingScreen(onFinish = {
                        store.setOnboarded(true)
                        nav.navigate(if (loggedIn) "home" else "login") { popUpTo("onboarding") { inclusive = true } }
                    })
                }
                composable("login") {
                    LoginScreen(api, store,
                        onLoggedIn = {
                            loggedIn = true
                            nav.navigate("home") { popUpTo("login") { inclusive = true } }
                        },
                        onOpenSettings = { nav.navigate("settings_login") },
                        serverConfigRevision = serverConfigRevision
                    )
                }
                composable("settings_login") {
                    SettingsScreen(api, store, themeLabel = themeModeName, onThemeChange = onThemeChange,
                        onBack = { nav.popBackStack() }, onOpenSecurity = {}, onOpenUpdates = {},
                        onServerUrlChanged = { serverConfigRevision++ })
                }
                composable("home") {
                    HomeScreen(api,
                        onOpenChat = { id -> if (id == null) nav.navigate("newchat") else nav.navigate("chat/$id") },
                        onOpenAgents = { nav.navigate("agents") },
                        onOpenProviders = { nav.navigate("providers") },
                        onOpenUsage = { nav.navigate("usage") },
                        onOpenProjects = { nav.navigate("projects") }
                    )
                }
                composable("newchat") {
                    BackHandler { nav.popBackStack() }
                    ChatDetailScreen(api, conversationId = -1, onBack = { nav.popBackStack() },
                        onOpenProviders = { nav.navigate("providers") })
                }
                composable("chatlist") {
                    ChatListScreen(api,
                        onOpenChat = { nav.navigate("chat/$it") },
                        onNewChat = { nav.navigate("newchat") }
                    )
                }
                composable("chat/{id}") { entry ->
                    val id = entry.arguments?.getString("id")?.toIntOrNull() ?: -1
                    ChatDetailScreen(api, conversationId = id, onBack = { nav.popBackStack() },
                        onOpenProviders = { nav.navigate("providers") })
                }
                composable("agents") {
                    AgentsScreen(api,
                        onOpenTask = { nav.navigate("task/$it") },
                        onOpenProviders = { nav.navigate("providers") }
                    )
                }
                composable("task/{id}") { entry ->
                    val id = entry.arguments?.getString("id")?.toIntOrNull() ?: 0
                    TaskDetailScreen(api, taskId = id, onBack = { nav.popBackStack() },
                        onOpenProject = { nav.navigate("project/$it") })
                }
                composable("agent/{roleId}") { entry ->
                    val roleId = entry.arguments?.getString("roleId") ?: ""
                    AgentDetailScreen(api, roleId = roleId, onBack = { nav.popBackStack() },
                        onOpenTask = { nav.navigate("task/$it") })
                }
                composable("projects") {
                    ProjectsScreen(api, onOpenProject = { nav.navigate("project/$it") })
                }
                composable("project/{id}") { entry ->
                    val id = entry.arguments?.getString("id")?.toIntOrNull() ?: 0
                    ProjectDetailScreen(api, projectId = id, onBack = { nav.popBackStack() },
                        onOpenFile = { path ->
                            val enc = java.net.URLEncoder.encode(path, "UTF-8")
                            nav.navigate("project/$id/file/$enc")
                        },
                        onOpenTerminal = { showTerminalFor = id to "" }
                    )
                }
                composable("project/{id}/file/{path}") { entry ->
                    val id = entry.arguments?.getString("id")?.toIntOrNull() ?: 0
                    val path = entry.arguments?.getString("path")?.let { java.net.URLDecoder.decode(it, "UTF-8") } ?: ""
                    CodeEditorScreen(api, projectId = id, path = path, onBack = { nav.popBackStack() },
                        onOpenTerminal = { showTerminalFor = id to "" })
                }
                composable("more") {
                    MoreScreen(
                        onProviders = { nav.navigate("providers") },
                        onIntegrations = { nav.navigate("integrations") },
                        onGitHub = { nav.navigate("github") },
                        onUsage = { nav.navigate("usage") },
                        onKnowledge = { nav.navigate("knowledge") },
                        onNotifications = { nav.navigate("notifications") },
                        onSettings = { nav.navigate("settings") },
                        onUpdates = { nav.navigate("updates") },
                        onProfile = { nav.navigate("profile") }
                    )
                }
                composable("providers") {
                    ProvidersScreen(api, onBack = { nav.popBackStack() })
                }
                composable("integrations") {
                    IntegrationsScreen(api, onBack = { nav.popBackStack() })
                }
                composable("github") {
                    GitHubScreen(api, onBack = { nav.popBackStack() }, onOpenIntegrations = { nav.navigate("integrations") })
                }
                composable("usage") {
                    UsageScreen(api, onBack = { nav.popBackStack() }, onOpenProviders = { nav.navigate("providers") })
                }
                composable("knowledge") {
                    KnowledgeScreen(api, onBack = { nav.popBackStack() }, onOpenChat = { nav.navigate("chatlist") })
                }
                composable("notifications") {
                    NotificationsScreen(api, onBack = { nav.popBackStack() },
                        onOpenUpdates = { nav.navigate("updates") }, onOpenAgents = { nav.navigate("agents") })
                }
                composable("profile") {
                    ProfileScreen(api, onBack = { nav.popBackStack() },
                        onLogout = {
                            loggedIn = false
                            nav.navigate("login") { popUpTo(0) { inclusive = true } }
                        },
                        onOpenSecurity = { nav.navigate("security") })
                }
                composable("security") {
                    SecuritySettingsScreen(api, store, onBack = { nav.popBackStack() })
                }
                composable("settings") {
                    SettingsScreen(api, store, themeLabel = themeModeName, onThemeChange = onThemeChange,
                        onBack = { nav.popBackStack() }, onOpenSecurity = { nav.navigate("security") }, onOpenUpdates = { nav.navigate("updates") })
                }
                composable("updates") {
                    UpdateCenterScreen(api, store, onBack = { nav.popBackStack() })
                }
            }
        }
    }

    showTerminalFor?.let { (pid, code) ->
        TerminalSheet(api, projectId = pid, initialCode = code, onDismiss = { showTerminalFor = null })
    }
}
