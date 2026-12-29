package com.multiai.platform.data

import android.content.Context
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.withContext
import kotlinx.serialization.SerializationException
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import kotlinx.serialization.json.add
import okhttp3.Cookie
import okhttp3.CookieJar
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.IOException
import java.util.concurrent.TimeUnit

const val DEFAULT_BASE_URL = ""
private const val LEGACY_DEFAULT_BASE_URL = "https://ais-dev-edle6ukop4bane3riq3dij-854170879342.asia-southeast1.run.app"

fun normalizeServerBaseUrl(value: String): String? {
    val trimmed = value.trim()
    if (trimmed.isEmpty()) return null
    val candidate = if (trimmed.contains("://")) trimmed else "https://$trimmed"
    val url = candidate.toHttpUrlOrNull() ?: return null
    if (url.encodedPath != "/" || url.query != null || url.fragment != null || url.username.isNotEmpty() || url.password.isNotEmpty()) return null
    return url.newBuilder().encodedPath("/").build().toString().trimEnd('/')
}

class ApiException(message: String) : Exception(message)

class SessionStore(context: Context) {
    private val prefs = runCatching {
        val masterKey = MasterKey.Builder(context)
            .setKeyScheme(MasterKey.KeyScheme.AES256_GCM).build()
        EncryptedSharedPreferences.create(
            context, "multiai_secure", masterKey,
            EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
            EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
        )
    }.getOrElse { context.getSharedPreferences("multiai_secure_fallback", Context.MODE_PRIVATE) }

    fun baseUrl(): String {
        val saved = prefs.getString("base_url", null)?.trim()?.trimEnd('/')
        if (saved == LEGACY_DEFAULT_BASE_URL) {
            prefs.edit().remove("base_url").apply()
            clearSession()
            return DEFAULT_BASE_URL
        }
        return saved ?: DEFAULT_BASE_URL
    }
    fun setBaseUrl(url: String) {
        val normalized = normalizeServerBaseUrl(url)
            ?: throw IllegalArgumentException("Enter a valid backend origin, such as https://server.example (do not include /api).")
        val previous = baseUrl()
        prefs.edit().putString("base_url", normalized).apply()
        if (previous != normalized) {
            clearSession()
        }
    }
    fun userEmail(): String = prefs.getString("user_email", "") ?: ""
    fun setUserEmail(v: String) { prefs.edit().putString("user_email", v).apply() }
    fun authToken(): String = prefs.getString("auth_token", "") ?: ""
    fun setAuthToken(v: String) { prefs.edit().putString("auth_token", v).apply() }
    fun csrfToken(): String = prefs.getString("csrf_token", "") ?: ""
    fun setCsrfToken(v: String) { prefs.edit().putString("csrf_token", v).apply() }
    fun onboarded(): Boolean = prefs.getBoolean("onboarded", false)
    fun setOnboarded(v: Boolean) { prefs.edit().putBoolean("onboarded", v).apply() }
    fun themeMode(): String = prefs.getString("theme_mode", "system") ?: "system"
    fun setThemeMode(v: String) { prefs.edit().putString("theme_mode", v).apply() }
    fun saveCookiesForHost(host: String, raw: String) { prefs.edit().putString("cookies_$host", raw).apply() }
    fun cookiesForHost(host: String): String = prefs.getString("cookies_$host", "") ?: ""
    fun clearSession() {
        val editor = prefs.edit()
            .remove("auth_token")
            .remove("csrf_token")
            .remove("cookies")
            .remove("user_email")
        prefs.all.keys.filter { it.startsWith("cookies_") }.forEach { editor.remove(it) }
        editor.apply()
    }
}

class HostScopedCookieJar(private val store: SessionStore) : CookieJar {
    private val jar = mutableMapOf<String, MutableList<Cookie>>()

    private fun ensureLoaded(host: String): MutableList<Cookie> {
        return jar.getOrPut(host) {
            val list = mutableListOf<Cookie>()
            val raw = store.cookiesForHost(host)
            if (raw.isNotBlank()) {
                raw.split(";").map { it.trim() }.filter { it.contains("=") }.forEach { pair ->
                    val (n, v) = pair.split("=", limit = 2)
                    runCatching {
                        Cookie.Builder()
                            .name(n.trim())
                            .value(v.trim())
                            .domain(host)
                            .path("/")
                            .build()
                    }.getOrNull()?.let { list.add(it) }
                }
            }
            list
        }
    }

    override fun saveFromResponse(url: HttpUrl, cookies: List<Cookie>) {
        val host = url.host
        val list = ensureLoaded(host)
        val now = System.currentTimeMillis()
        cookies.forEach { c ->
            list.removeAll { it.name == c.name }
            if (c.expiresAt > now) {
                list.add(c)
            }
        }
        val raw = list.joinToString(";") { "${it.name}=${it.value}" }
        store.saveCookiesForHost(host, raw)
    }

    override fun loadForRequest(url: HttpUrl): List<Cookie> {
        val now = System.currentTimeMillis()
        val list = ensureLoaded(url.host)
        val active = list.filter { it.expiresAt > now }
        if (active.size != list.size) {
            list.clear()
            list.addAll(active)
            store.saveCookiesForHost(url.host, list.joinToString(";") { "${it.name}=${it.value}" })
        }
        return active.distinctBy { it.name }
    }

    fun csrfToken(host: String): String? = ensureLoaded(host).firstOrNull { it.name == "csrf" }?.value
    fun clear() { jar.clear() }
}

class ApiClient(val store: SessionStore) {
    val cookieJar = HostScopedCookieJar(store)
    private val client = OkHttpClient.Builder()
        .connectTimeout(20, TimeUnit.SECONDS)
        .readTimeout(180, TimeUnit.SECONDS)
        .writeTimeout(60, TimeUnit.SECONDS)
        .followRedirects(false)
        .followSslRedirects(false)
        .cookieJar(cookieJar)
        .build()

    val json = Json {
        ignoreUnknownKeys = true
        isLenient = true
        coerceInputValues = true
        explicitNulls = false
    }

    private fun base(): String {
        val configured = store.baseUrl()
        if (configured.isBlank()) throw ApiException("Server URL is not configured. Open Server settings and enter your Multi-AI backend address.")
        return normalizeServerBaseUrl(configured)
            ?: throw ApiException("Saved server URL is invalid. Enter the backend origin only, without /api or a page path.")
    }

    private suspend fun execute(request: Request): String = withContext(Dispatchers.IO) {
        try {
            client.newCall(request).execute().use { resp ->
                val body = resp.body?.string() ?: ""
                if (resp.code in 300..399) {
                    throw ApiException("The configured server redirected this API request. Enter your backend origin in Server settings, not a website or sign-in page URL.")
                }
                if (resp.code == 401 && !request.url.encodedPath.contains("/auth/login") && !request.url.encodedPath.contains("/auth/register") && !request.url.encodedPath.contains("/auth/status")) {
                    cookieJar.clear()
                    store.clearSession()
                    AppState.onSessionExpired()
                }
                if (!resp.isSuccessful) {
                    val msg = runCatching {
                        json.decodeFromString<JsonObject>(body)["error"]?.let { it.toString().trim('"') }
                    }.getOrNull() ?: body.take(300).ifBlank { "HTTP ${resp.code}" }
                    throw ApiException(msg)
                }
                body
            }
        } catch (e: ApiException) { throw e }
        catch (e: IOException) { throw ApiException("Network error: ${e.message ?: "cannot reach server"}. Check server URL and internet.") }
    }

    private fun authed(builder: Request.Builder, path: String): Request.Builder {
        builder.header("Accept", "application/json")
        builder.header("X-Requested-With", "fetch")
        val token = store.authToken()
        if (token.isNotBlank()) {
            builder.header("Authorization", "Bearer $token")
        }
        val host = runCatching { java.net.URI(base() + path).host }.getOrNull() ?: ""
        val csrf = store.csrfToken().ifBlank { if (host.isNotBlank()) cookieJar.csrfToken(host).orEmpty() else "" }
        if (csrf.isNotBlank()) {
            builder.header("X-CSRF-Token", csrf)
        }
        return builder
    }

    suspend fun get(path: String): String {
        val req = authed(Request.Builder().url(base() + path), path).build()
        return execute(req)
    }

    suspend fun post(path: String, bodyObj: JsonObject): String {
        val body = json.encodeToString(bodyObj).toRequestBody("application/json".toMediaType())
        val req = authed(Request.Builder().url(base() + path).post(body), path).build()
        return execute(req)
    }

    suspend fun put(path: String, bodyObj: JsonObject): String {
        val body = json.encodeToString(bodyObj).toRequestBody("application/json".toMediaType())
        val req = authed(Request.Builder().url(base() + path).put(body), path).build()
        return execute(req)
    }

    suspend fun patch(path: String, bodyObj: JsonObject): String {
        val body = json.encodeToString(bodyObj).toRequestBody("application/json".toMediaType())
        val req = authed(Request.Builder().url(base() + path).patch(body), path).build()
        return execute(req)
    }

    suspend fun delete(path: String, bodyObj: JsonObject? = null): String {
        val b = Request.Builder().url(base() + path)
        if (bodyObj != null) {
            b.delete(json.encodeToString(bodyObj).toRequestBody("application/json".toMediaType()))
        } else b.delete()
        return execute(authed(b, path).build())
    }

    // ---- typed helpers ----
    suspend fun authStatus(): AuthStatusResponse = json.decodeFromString<AuthStatusResponse>(get("/api/auth/status"))
    suspend fun login(email: String, password: String): AuthResponse {
        cookieJar.clear()
        store.clearSession()
        val body = buildJsonObject { put("email", email.trim().lowercase()); put("password", password) }
        val res = json.decodeFromString<AuthResponse>(post("/api/auth/login", body))
        res.token?.takeIf { it.isNotBlank() }?.let { store.setAuthToken(it) }
        res.csrf?.takeIf { it.isNotBlank() }?.let { store.setCsrfToken(it) }
        return res
    }
    suspend fun register(email: String, password: String, name: String): AuthResponse {
        cookieJar.clear()
        store.clearSession()
        val body = buildJsonObject { put("email", email.trim().lowercase()); put("password", password); put("name", name.trim()) }
        val res = json.decodeFromString<AuthResponse>(post("/api/auth/register", body))
        res.token?.takeIf { it.isNotBlank() }?.let { store.setAuthToken(it) }
        res.csrf?.takeIf { it.isNotBlank() }?.let { store.setCsrfToken(it) }
        return res
    }
    suspend fun me(): MeResponse {
        val res = json.decodeFromString<MeResponse>(get("/api/auth/me"))
        res.csrf?.takeIf { it.isNotBlank() }?.let { store.setCsrfToken(it) }
        return res
    }
    suspend fun logout() {
        runCatching { post("/api/auth/logout", JsonObject(emptyMap())) }
        cookieJar.clear()
        store.clearSession()
    }
    suspend fun healthAt(serverUrl: String): HealthResponse {
        val normalized = normalizeServerBaseUrl(serverUrl)
            ?: throw ApiException("Enter a valid backend origin, such as https://server.example, without /api or a page path.")
        val request = Request.Builder()
            .url("$normalized/api/health")
            .header("Accept", "application/json")
            .get()
            .build()
        return try {
            json.decodeFromString<HealthResponse>(execute(request))
        } catch (e: ApiException) {
            throw e
        } catch (e: SerializationException) {
            throw ApiException("The server responded, but it did not return a valid Multi-AI API health response. Check that this is your backend origin.")
        }
    }
    suspend fun health(): HealthResponse = healthAt(base())
    suspend fun meta(): MetaResponse = json.decodeFromString<MetaResponse>(get("/api/meta"))
    suspend fun settings(): SettingsResponse = json.decodeFromString<SettingsResponse>(get("/api/settings"))
    suspend fun saveSettings(obj: JsonObject) { put("/api/settings", buildJsonObject { put("settings", obj) }) }

    suspend fun providers(): ProvidersResponse = json.decodeFromString<ProvidersResponse>(get("/api/providers"))
    suspend fun addProvider(provider: String, label: String, apiKey: String, baseUrl: String, defaultModel: String): ProviderAccountResponse {
        val body = buildJsonObject {
            put("provider", provider); put("label", label)
            if (apiKey.isNotBlank()) put("apiKey", apiKey)
            if (baseUrl.isNotBlank()) put("baseUrl", baseUrl)
            if (defaultModel.isNotBlank()) put("defaultModel", defaultModel)
            put("priority", 10); put("enabled", true)
        }
        return json.decodeFromString<ProviderAccountResponse>(post("/api/providers", body))
    }
    suspend fun updateProvider(id: Int, label: String? = null, enabled: Boolean? = null, apiKey: String? = null, defaultModel: String? = null): ProviderAccountResponse {
        val body = buildJsonObject {
            label?.let { put("label", it) }; enabled?.let { put("enabled", it) }
            apiKey?.let { if (it.isNotBlank()) put("apiKey", it) }; defaultModel?.let { put("defaultModel", it) }
        }
        return json.decodeFromString<ProviderAccountResponse>(patch("/api/providers/$id", body))
    }
    suspend fun deleteProvider(id: Int): OkResponse = json.decodeFromString<OkResponse>(delete("/api/providers/$id"))
    suspend fun testProvider(id: Int): ProviderAccountResponse =
        json.decodeFromString<ProviderAccountResponse>(post("/api/providers/$id/test", JsonObject(emptyMap())))
    suspend fun providerModels(id: Int): ModelsResponse = json.decodeFromString<ModelsResponse>(get("/api/providers/$id/models"))
    suspend fun ensureBuiltin(): ProviderAccountResponse =
        json.decodeFromString<ProviderAccountResponse>(post("/api/providers/builtin/ensure", JsonObject(emptyMap())))

    suspend fun conversations(): ConversationsResponse = json.decodeFromString<ConversationsResponse>(get("/api/conversations?limit=100"))
    suspend fun conversation(id: Int): ConversationDetailResponse = json.decodeFromString<ConversationDetailResponse>(get("/api/conversations/$id"))
    suspend fun createConversation(
        title: String = "New conversation",
        provider: String = "",
        model: String = "",
        accountId: Int? = null,
        systemPrompt: String = "",
        projectId: Int? = null,
        mode: String = "chat"
    ): ConversationResponse {
        val body = buildJsonObject {
            put("title", title)
            put("mode", mode)
            if (provider.isNotBlank()) put("provider", provider)
            if (model.isNotBlank()) put("model", model)
            if (accountId != null) put("accountId", accountId)
            if (systemPrompt.isNotBlank()) put("systemPrompt", systemPrompt)
            if (projectId != null) put("projectId", projectId)
        }
        return json.decodeFromString<ConversationResponse>(post("/api/conversations", body))
    }
    suspend fun patchConversation(id: Int, title: String? = null, provider: String? = null, model: String? = null, accountId: Int? = null, systemPrompt: String? = null, mode: String? = null): ConversationResponse {
        val body = buildJsonObject {
            title?.let { put("title", it) }; provider?.let { put("provider", it) }
            model?.let { put("model", it) }; accountId?.let { put("accountId", it) }
            systemPrompt?.let { put("systemPrompt", it) }; mode?.let { put("mode", it) }
        }
        return json.decodeFromString<ConversationResponse>(patch("/api/conversations/$id", body))
    }
    suspend fun deleteConversation(id: Int): OkResponse = json.decodeFromString<OkResponse>(delete("/api/conversations/$id"))
    suspend fun branchConversation(id: Int): ConversationResponse = json.decodeFromString<ConversationResponse>(post("/api/conversations/$id/branch", JsonObject(emptyMap())))
    suspend fun sendChat(
        conversationId: Int,
        content: String,
        accountId: Int? = null,
        provider: String? = null,
        model: String? = null,
        attachments: List<Pair<String, String>> = emptyList(),
        mode: String = "chat",
        language: String = "",
        projectId: Int? = null
    ): ChatResponse {
        val body = buildJsonObject {
            put("conversationId", conversationId)
            put("content", content)
            put("mode", mode)
            if (language.isNotBlank()) put("language", language)
            projectId?.let { put("projectId", it) }
            accountId?.let { put("accountId", it) }
            provider?.let { put("provider", it) }
            model?.let { put("model", it) }
            if (attachments.isNotEmpty()) putJsonArray("attachments") {
                attachments.forEach { (n, t) -> add(buildJsonObject { put("name", n); put("text", t) }) }
            }
        }
        return json.decodeFromString<ChatResponse>(post("/api/chat", body))
    }

    suspend fun projects(): ProjectsResponse = json.decodeFromString<ProjectsResponse>(get("/api/projects?limit=100"))
    suspend fun project(id: Int): ProjectDetailResponse = json.decodeFromString<ProjectDetailResponse>(get("/api/projects/$id"))
    suspend fun createProject(name: String, description: String): ProjectResponse {
        val body = buildJsonObject { put("name", name); put("description", description) }
        return json.decodeFromString<ProjectResponse>(post("/api/projects", body))
    }
    suspend fun deleteProject(id: Int): OkResponse = json.decodeFromString<OkResponse>(delete("/api/projects/$id"))
    suspend fun projectFiles(id: Int): FilesResponse = json.decodeFromString<FilesResponse>(get("/api/projects/$id/files"))
    suspend fun projectFile(id: Int, path: String): FilesResponse {
        val enc = java.net.URLEncoder.encode(path, "UTF-8")
        return json.decodeFromString<FilesResponse>(get("/api/projects/$id/files?path=$enc"))
    }
    suspend fun saveFile(id: Int, path: String, content: String): FileSaveResponse {
        val body = buildJsonObject { put("path", path); put("content", content) }
        return json.decodeFromString<FileSaveResponse>(put("/api/projects/$id/files", body))
    }
    suspend fun deleteFile(id: Int, path: String): OkResponse {
        val body = buildJsonObject { put("path", path) }
        return json.decodeFromString<OkResponse>(delete("/api/projects/$id/files", body))
    }
    suspend fun searchProject(id: Int, q: String): SearchResponse {
        val enc = java.net.URLEncoder.encode(q, "UTF-8")
        return json.decodeFromString<SearchResponse>(get("/api/projects/$id/search?q=$enc"))
    }
    suspend fun checkCode(code: String, language: String): CheckResponse {
        val body = buildJsonObject { put("code", code); put("language", language) }
        return json.decodeFromString<CheckResponse>(post("/api/workspace/check", body))
    }

    suspend fun tasks(): TasksResponse = json.decodeFromString<TasksResponse>(get("/api/tasks?limit=100"))
    suspend fun task(id: Int): TaskDetailResponse = json.decodeFromString<TaskDetailResponse>(get("/api/tasks/$id"))
    suspend fun createTask(title: String, objective: String, instructions: String, projectId: Int?, maxCost: Double): TaskResponse {
        val body = buildJsonObject {
            put("title", title); put("objective", objective); put("instructions", instructions)
            projectId?.let { put("projectId", it) }
            put("config", buildJsonObject { put("maxCostUsd", maxCost); put("maxTokens", 200000); put("maxHandoffs", 10); put("allowFailover", true) })
        }
        return json.decodeFromString<TaskResponse>(post("/api/tasks", body))
    }
    suspend fun runTask(id: Int): OkResponse = json.decodeFromString<OkResponse>(post("/api/tasks/$id/run", JsonObject(emptyMap())))
    suspend fun cancelTask(id: Int): OkResponse = json.decodeFromString<OkResponse>(post("/api/tasks/$id/cancel", JsonObject(emptyMap())))
    suspend fun deleteTask(id: Int): OkResponse = json.decodeFromString<OkResponse>(delete("/api/tasks/$id"))

    suspend fun usage(): UsageResponse = json.decodeFromString<UsageResponse>(get("/api/usage"))

    suspend fun connectors(): ConnectorsResponse = json.decodeFromString<ConnectorsResponse>(get("/api/connectors"))
    suspend fun addConnector(service: String, label: String, token: String, scopes: String, mode: String, webhookUrl: String? = null): ConnectorResponse {
        val body = buildJsonObject {
            put("service", service); put("label", label)
            if (token.isNotBlank()) put("token", token)
            if (scopes.isNotBlank()) put("scopes", scopes)
            put("mode", mode)
            if (!webhookUrl.isNullOrBlank()) put("webhookUrl", webhookUrl.trim())
        }
        return json.decodeFromString<ConnectorResponse>(post("/api/connectors", body))
    }
    suspend fun updateConnector(id: Int, label: String? = null, enabled: Boolean? = null, mode: String? = null, token: String? = null): ConnectorResponse {
        val body = buildJsonObject {
            label?.let { put("label", it) }; enabled?.let { put("enabled", it) }; mode?.let { put("mode", it) }
            token?.let { if (it.isNotBlank()) put("token", it) }
        }
        return json.decodeFromString<ConnectorResponse>(patch("/api/connectors/$id", body))
    }
    suspend fun deleteConnector(id: Int): OkResponse = json.decodeFromString<OkResponse>(delete("/api/connectors/$id"))
    suspend fun testConnector(id: Int): ConnectorResponse = json.decodeFromString<ConnectorResponse>(post("/api/connectors/$id/test", JsonObject(emptyMap())))

    suspend fun githubRepos(): GitHubReposResponse = json.decodeFromString<GitHubReposResponse>(get("/api/github/repos"))
    suspend fun githubIssues(repo: String? = null): GitHubIssuesResponse {
        val path = if (repo.isNullOrBlank()) "/api/github/issues" else "/api/github/issues?repo=${java.net.URLEncoder.encode(repo, "UTF-8")}"
        return json.decodeFromString<GitHubIssuesResponse>(get(path))
    }
    suspend fun githubCommits(repo: String): GitHubCommitsResponse =
        json.decodeFromString<GitHubCommitsResponse>(get("/api/github/commits?repo=${java.net.URLEncoder.encode(repo, "UTF-8")}"))
    suspend fun githubActions(repo: String): GitHubRunsResponse =
        json.decodeFromString<GitHubRunsResponse>(get("/api/github/actions?repo=${java.net.URLEncoder.encode(repo, "UTF-8")}"))
    suspend fun githubRerunAction(repo: String, runId: Long): OkResponse {
        val body = buildJsonObject { put("repo", repo); put("runId", runId) }
        return json.decodeFromString<OkResponse>(post("/api/github/actions/rerun", body))
    }
    suspend fun githubTree(repo: String): TreeResponse =
        json.decodeFromString<TreeResponse>(get("/api/github/tree?repo=${java.net.URLEncoder.encode(repo, "UTF-8")}"))

    suspend fun updates(): UpdatesResponse = json.decodeFromString<UpdatesResponse>(get("/api/updates"))
    suspend fun checkUpdates(): UpdatesResponse = json.decodeFromString<UpdatesResponse>(post("/api/updates/check", JsonObject(emptyMap())))
    suspend fun applyUpdate(version: String): OkResponse {
        val body = buildJsonObject { put("version", version) }
        return json.decodeFromString<OkResponse>(post("/api/updates/apply", body))
    }
}

/** Lightweight app-wide state (session expiry signal). */
object AppState {
    private val _sessionExpired = MutableStateFlow(0)
    val sessionExpired: StateFlow<Int> = _sessionExpired
    fun onSessionExpired() { _sessionExpired.value += 1 }
}
