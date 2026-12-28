package com.multiai.platform.data

import android.content.Context
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.withContext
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
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.IOException
import java.util.concurrent.TimeUnit

const val DEFAULT_BASE_URL = "https://8080-icg2t60n4luizs5zx36vi-22f96129.sg1.manus.computer"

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

    fun baseUrl(): String = prefs.getString("base_url", DEFAULT_BASE_URL)?.trimEnd('/') ?: DEFAULT_BASE_URL
    fun setBaseUrl(url: String) { prefs.edit().putString("base_url", url.trim().trimEnd('/')).apply() }
    fun userEmail(): String = prefs.getString("user_email", "") ?: ""
    fun setUserEmail(v: String) { prefs.edit().putString("user_email", v).apply() }
    fun onboarded(): Boolean = prefs.getBoolean("onboarded", false)
    fun setOnboarded(v: Boolean) { prefs.edit().putBoolean("onboarded", v).apply() }
    fun themeMode(): String = prefs.getString("theme_mode", "system") ?: "system"
    fun setThemeMode(v: String) { prefs.edit().putString("theme_mode", v).apply() }
    fun saveCookies(raw: String) { prefs.edit().putString("cookies", raw).apply() }
    fun cookies(): String = prefs.getString("cookies", "") ?: ""
    fun clearSession() { prefs.edit().remove("cookies").remove("user_email").apply() }
}

class MemoryCookieJar(private val store: SessionStore) : CookieJar {
    private val jar = mutableMapOf<String, MutableList<Cookie>>()
    init {
        val raw = store.cookies()
        if (raw.isNotBlank()) {
            raw.split(";").map { it.trim() }.filter { it.contains("=") }.forEach { pair ->
                val (n, v) = pair.split("=", limit = 2)
                val cookie = Cookie.Builder().name(n.trim()).value(v.trim()).domain("placeholder.local").path("/").build()
                jar.getOrPut("placeholder.local") { mutableListOf() }.add(cookie)
            }
        }
    }
    override fun saveFromResponse(url: HttpUrl, cookies: List<Cookie>) {
        val host = url.host
        val list = jar.getOrPut(host) { mutableListOf() }
        cookies.forEach { c -> list.removeAll { it.name == c.name }; list.add(c) }
        persist()
    }
    override fun loadForRequest(url: HttpUrl): List<Cookie> {
        val out = mutableListOf<Cookie>()
        jar[url.host]?.let { out.addAll(it) }
        jar["placeholder.local"]?.filter { c -> url.host == "placeholder.local" || jar[url.host].isNullOrEmpty() }?.let { out.addAll(it) }
        return out.distinctBy { it.name }
    }
    fun csrfToken(): String? {
        val all = jar.values.flatten()
        return all.firstOrNull { it.name == "csrf" }?.value
    }
    fun sessionCookie(): String? = jar.values.flatten().firstOrNull { it.name == "session" }?.value
    fun clear() { jar.clear(); store.saveCookies("") }
    private fun persist() {
        val raw = jar.values.flatten().joinToString(";") { "${it.name}=${it.value}" }
        store.saveCookies(raw)
    }
}

class ApiClient(val store: SessionStore) {
    val cookieJar = MemoryCookieJar(store)
    private val client = OkHttpClient.Builder()
        .connectTimeout(20, TimeUnit.SECONDS)
        .readTimeout(180, TimeUnit.SECONDS)
        .writeTimeout(60, TimeUnit.SECONDS)
        .cookieJar(cookieJar)
        .build()

    val json = Json {
        ignoreUnknownKeys = true
        isLenient = true
        coerceInputValues = true
        explicitNulls = false
    }

    private fun base() = store.baseUrl().trimEnd('/')

    private suspend fun execute(request: Request): String = withContext(Dispatchers.IO) {
        try {
            client.newCall(request).execute().use { resp ->
                val body = resp.body?.string() ?: ""
                if (resp.code == 401 && !request.url.encodedPath.contains("/auth/login") && !request.url.encodedPath.contains("/auth/register")) {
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

    private fun authed(builder: Request.Builder, method: String): Request.Builder {
        builder.header("Accept", "application/json")
        cookieJar.csrfToken()?.let { builder.header("X-CSRF-Token", it) }
        cookieJar.sessionCookie()?.let { builder.header("Cookie", "session=${it}; csrf=${cookieJar.csrfToken() ?: ""}") }
        return builder
    }

    suspend fun get(path: String): String {
        val req = authed(Request.Builder().url(base() + path), "GET").build()
        return execute(req)
    }

    suspend fun post(path: String, bodyObj: JsonObject): String {
        val body = json.encodeToString(bodyObj).toRequestBody("application/json".toMediaType())
        val req = authed(Request.Builder().url(base() + path).post(body), "POST").build()
        return execute(req)
    }

    suspend fun put(path: String, bodyObj: JsonObject): String {
        val body = json.encodeToString(bodyObj).toRequestBody("application/json".toMediaType())
        val req = authed(Request.Builder().url(base() + path).put(body), "PUT").build()
        return execute(req)
    }

    suspend fun patch(path: String, bodyObj: JsonObject): String {
        val body = json.encodeToString(bodyObj).toRequestBody("application/json".toMediaType())
        val req = authed(Request.Builder().url(base() + path).patch(body), "PATCH").build()
        return execute(req)
    }

    suspend fun delete(path: String, bodyObj: JsonObject? = null): String {
        val b = Request.Builder().url(base() + path)
        if (bodyObj != null) {
            b.delete(json.encodeToString(bodyObj).toRequestBody("application/json".toMediaType()))
        } else b.delete()
        return execute(authed(b, "DELETE").build())
    }

    // ---- typed helpers ----
    suspend fun login(email: String, password: String): AuthResponse {
        val body = buildJsonObject { put("email", email); put("password", password) }
        return json.decodeFromString<AuthResponse>(post("/api/auth/login", body))
    }
    suspend fun register(email: String, password: String, name: String): AuthResponse {
        val body = buildJsonObject { put("email", email); put("password", password); put("name", name) }
        return json.decodeFromString<AuthResponse>(post("/api/auth/register", body))
    }
    suspend fun me(): MeResponse = json.decodeFromString<MeResponse>(get("/api/auth/me"))
    suspend fun logout() { runCatching { post("/api/auth/logout", JsonObject(emptyMap())) }; cookieJar.clear(); store.clearSession() }
    suspend fun health(): HealthResponse = json.decodeFromString<HealthResponse>(get("/api/health"))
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
    suspend fun createConversation(title: String = "New conversation", provider: String = "", model: String = "", accountId: Int? = null, systemPrompt: String = "", projectId: Int? = null): ConversationResponse {
        val body = buildJsonObject {
            put("title", title); if (provider.isNotBlank()) put("provider", provider)
            if (model.isNotBlank()) put("model", model); if (accountId != null) put("accountId", accountId)
            if (systemPrompt.isNotBlank()) put("systemPrompt", systemPrompt); if (projectId != null) put("projectId", projectId)
        }
        return json.decodeFromString<ConversationResponse>(post("/api/conversations", body))
    }
    suspend fun patchConversation(id: Int, title: String? = null, provider: String? = null, model: String? = null, accountId: Int? = null, systemPrompt: String? = null): ConversationResponse {
        val body = buildJsonObject {
            title?.let { put("title", it) }; provider?.let { put("provider", it) }
            model?.let { put("model", it) }; accountId?.let { put("accountId", it) }
            systemPrompt?.let { put("systemPrompt", it) }
        }
        return json.decodeFromString<ConversationResponse>(patch("/api/conversations/$id", body))
    }
    suspend fun deleteConversation(id: Int): OkResponse = json.decodeFromString<OkResponse>(delete("/api/conversations/$id"))
    suspend fun branchConversation(id: Int): ConversationResponse = json.decodeFromString<ConversationResponse>(post("/api/conversations/$id/branch", JsonObject(emptyMap())))
    suspend fun sendChat(conversationId: Int, content: String, accountId: Int? = null, provider: String? = null, model: String? = null, attachments: List<Pair<String, String>> = emptyList()): ChatResponse {
        val body = buildJsonObject {
            put("conversationId", conversationId); put("content", content)
            accountId?.let { put("accountId", it) }; provider?.let { put("provider", it) }; model?.let { put("model", it) }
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
    suspend fun addConnector(service: String, label: String, token: String, scopes: String, mode: String): ConnectorResponse {
        val body = buildJsonObject {
            put("service", service); put("label", label); put("token", token)
            if (scopes.isNotBlank()) put("scopes", scopes); put("mode", mode)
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
    suspend fun githubTree(repo: String): TreeResponse =
        json.decodeFromString<TreeResponse>(get("/api/github/tree?repo=${java.net.URLEncoder.encode(repo, "UTF-8")}"))

    suspend fun updates(): UpdatesResponse = json.decodeFromString<UpdatesResponse>(get("/api/updates"))
    suspend fun checkUpdates(): UpdatesResponse = json.decodeFromString<UpdatesResponse>(post("/api/updates/check", JsonObject(emptyMap())))
    suspend fun applyUpdate(version: String): OkResponse {
        val body = buildJsonObject { put("version", version) }
        return json.decodeFromString<OkResponse>(post("/api/updates/apply", body))
    }
}

/** Lightweight app-wide state (session expiry signal + snackbar-free simple state). */
object AppState {
    private val _sessionExpired = MutableStateFlow(0)
    val sessionExpired: StateFlow<Int> = _sessionExpired
    fun onSessionExpired() { _sessionExpired.value += 1 }
}
