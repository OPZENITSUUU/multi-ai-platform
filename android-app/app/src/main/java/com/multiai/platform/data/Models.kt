package com.multiai.platform.data

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject

@Serializable
data class UserDto(val id: Int = 0, val email: String = "", val name: String = "", val role: String = "user", @SerialName("created_at") val createdAt: String? = null)

@Serializable
data class AuthResponse(val user: UserDto? = null, val token: String? = null, val csrf: String? = null, val error: String? = null)

@Serializable
data class AuthStatusResponse(val hasUsers: Boolean = true)

@Serializable
data class MeResponse(val user: UserDto? = null, val csrf: String? = null, val error: String? = null)

@Serializable
data class HealthResponse(val ok: Boolean = false, val version: String = "", val uptime_s: Int = 0, val time: String = "")

@Serializable
data class ProviderDef(
    val id: String = "", val name: String = "", val type: String = "", val docs: String = "",
    val baseUrl: String = "", val defaultModel: String = "", val keyless: Boolean = false,
    val builtin: Boolean = false, val noModelsEndpoint: Boolean = false,
    val models: List<ModelInfo> = emptyList()
)

@Serializable
data class AgentRole(val id: String = "", val name: String = "", val desc: String = "")

@Serializable
data class ConnectorDef(
    val id: String = "", val name: String = "", val category: String = "", val icon: String = "",
    val auth: String = "", val docs: String = "", val capabilities: List<String> = emptyList(),
    val implemented: Boolean = false, val note: String = ""
)

@Serializable
data class MetaResponse(
    val version: String = "", val providers: List<ProviderDef> = emptyList(),
    val agents: List<AgentRole> = emptyList(), val connectors: List<ConnectorDef> = emptyList()
)

@Serializable
data class ProviderAccount(
    val id: Int = 0, val provider: String = "", val label: String = "", val base_url: String = "",
    val default_model: String = "", val priority: Int = 10, val enabled: Boolean = false,
    val status: String = "untested", val last_error: String = "", val has_key: Boolean = false,
    val key_masked: String = "", val created_at: String = "", val updated_at: String = ""
)

@Serializable
data class ProvidersResponse(val accounts: List<ProviderAccount> = emptyList(), val catalog: List<ProviderDef> = emptyList(), val error: String? = null)

@Serializable
data class ProviderAccountResponse(val account: ProviderAccount? = null, val error: String? = null, val ok: Boolean? = null, val modelCount: Int? = null)

@Serializable
data class ModelsResponse(val models: List<ModelInfo> = emptyList(), val error: String? = null)

@Serializable
data class ModelInfo(val id: String = "", val name: String = "")

@Serializable
data class Conversation(
    val id: Int = 0, val title: String = "", val provider: String = "", val model: String = "",
    val account_id: Int? = null, val system_prompt: String = "", val temperature: Double = 0.7,
    val max_tokens: Int = 4096, val folder: String = "", val project_id: Int? = null,
    val parent_id: Int? = null, val mode: String = "chat",
    val created_at: String = "", val updated_at: String = ""
)

@Serializable
data class Message(
    val id: Int = 0, val conversation_id: Int = 0, val role: String = "", val content: String = "",
    val provider: String = "", val model: String = "", val account_id: Int? = null,
    val tokens_in: Int = 0, val tokens_out: Int = 0, val cost_usd: Double = 0.0,
    val error: String = "", val created_at: String = ""
)

@Serializable
data class ConversationsResponse(val conversations: List<Conversation> = emptyList(), val total: Int = 0, val error: String? = null)

@Serializable
data class ConversationDetailResponse(val conversation: Conversation? = null, val messages: List<Message> = emptyList(), val error: String? = null)

@Serializable
data class ConversationResponse(val conversation: Conversation? = null, val error: String? = null)

@Serializable
data class ChatResponse(val message: Message? = null, val provider: String = "", val model: String = "", val error: String? = null)

@Serializable
data class Project(
    val id: Int = 0, val name: String = "", val description: String = "",
    val file_count: Int = 0, val created_at: String = "", val updated_at: String = ""
)

@Serializable
data class ProjectFileMeta(
    val id: Int = 0, val path: String = "", val language: String = "",
    val updated_at: String = "", val size: Int = 0
)

@Serializable
data class ProjectFile(
    val id: Int = 0, val project_id: Int = 0, val path: String = "", val content: String = "",
    val language: String = "", val created_at: String = "", val updated_at: String = ""
)

@Serializable
data class ProjectsResponse(val projects: List<Project> = emptyList(), val error: String? = null)

@Serializable
data class ProjectDetailResponse(val project: Project? = null, val files: List<ProjectFileMeta> = emptyList(), val error: String? = null)

@Serializable
data class ProjectResponse(val project: Project? = null, val error: String? = null)

@Serializable
data class FilesResponse(val files: List<ProjectFile> = emptyList(), val file: ProjectFile? = null, val error: String? = null)

@Serializable
data class FileSaveResponse(val file: ProjectFileMeta? = null, val error: String? = null)

@Serializable
data class SearchResult(val path: String = "", val preview: String = "")

@Serializable
data class SearchResponse(val results: List<SearchResult> = emptyList(), val error: String? = null)

@Serializable
data class CheckIssue(val line: Int = 0, val level: String = "", val message: String = "")

@Serializable
data class CheckResponse(val ok: Boolean = false, val issues: List<CheckIssue> = emptyList(), val lines: Int = 0, val note: String = "", val error: String? = null)

@Serializable
data class TaskConfig(
    val maxCostUsd: Double = 5.0, val maxTokens: Int = 200000, val maxHandoffs: Int = 10,
    val allowFailover: Boolean = true, val preferredProvider: String = "", val preferredModel: String = ""
)

@Serializable
data class TaskStep(val title: String = "", val detail: String = "")

@Serializable
data class TaskState(
    val steps: List<TaskStep> = emptyList(), val completed: List<String> = emptyList(),
    val discoveries: List<String> = emptyList(), val errors: List<String> = emptyList(),
    val handoffs: Int = 0, val tokens_used: Int = 0, val cost_usd: Double = 0.0,
    val files_changed: List<String> = emptyList(), val phase: String = "",
    val pause_reason: String = ""
)

@Serializable
data class Task(
    val id: Int = 0, val project_id: Int? = null, val title: String = "", val objective: String = "",
    val instructions: String = "", val status: String = "pending", val assigned_provider: String = "",
    val assigned_model: String = "", val account_id: Int? = null, val config: TaskConfig = TaskConfig(),
    val state: TaskState = TaskState(), val progress: Int = 0, val running: Boolean = false,
    val created_at: String = "", val updated_at: String = "", val completed_at: String? = null
)

@Serializable
data class TasksResponse(val tasks: List<Task> = emptyList(), val error: String? = null)

@Serializable
data class TaskResponse(val task: Task? = null, val error: String? = null, val ok: Boolean? = null, val message: String? = null)

@Serializable
data class Checkpoint(
    val id: Int = 0, val task_id: Int = 0, val seq: Int = 0, val reason: String = "",
    val summary: String = "", val files_json: String = "[]", val created_at: String = ""
)

@Serializable
data class Handoff(
    val id: Int = 0, val task_id: Int = 0, val from_provider: String = "", val from_model: String = "",
    val to_provider: String = "", val to_model: String = "", val reason: String = "",
    val summary: String = "", val created_at: String = ""
)

@Serializable
data class AgentRun(
    val id: Int = 0, val task_id: Int = 0, val agent_role: String = "", val provider: String = "",
    val model: String = "", val account_id: Int? = null, val status: String = "",
    val detail: String = "", val started_at: String = "", val ended_at: String? = null
)

@Serializable
data class TaskDetailResponse(
    val task: Task? = null, val checkpoints: List<Checkpoint> = emptyList(),
    val handoffs: List<Handoff> = emptyList(), val runs: List<AgentRun> = emptyList(), val error: String? = null
)

@Serializable
data class UsageTotals(val tin: Int = 0, val tout: Int = 0, val cost: Double = 0.0, val calls: Int = 0)

@Serializable
data class UsageByProvider(val provider: String = "", val model: String = "", val tin: Int = 0, val tout: Int = 0, val cost: Double = 0.0, val calls: Int = 0)

@Serializable
data class UsageEvent(
    val id: Int = 0, val provider: String = "", val model: String = "", val account_id: Int? = null,
    val task_id: Int? = null, val tokens_in: Int = 0, val tokens_out: Int = 0,
    val cost_usd: Double = 0.0, val created_at: String = ""
)

@Serializable
data class UsageResponse(val totals: UsageTotals = UsageTotals(), val byProvider: List<UsageByProvider> = emptyList(), val recent: List<UsageEvent> = emptyList(), val error: String? = null)

@Serializable
data class Connector(
    val id: Int = 0, val service: String = "", val label: String = "", val scopes: String = "",
    val mode: String = "read-write", val enabled: Boolean = false, val status: String = "untested",
    val last_error: String = "", val has_credentials: Boolean = false,
    val meta: JsonObject = JsonObject(emptyMap()), val created_at: String = "", val updated_at: String = ""
)

@Serializable
data class ConnectorsResponse(val connectors: List<Connector> = emptyList(), val catalog: List<ConnectorDef> = emptyList(), val error: String? = null)

@Serializable
data class ConnectorResponse(val connector: Connector? = null, val error: String? = null, val ok: Boolean? = null, val detail: JsonElement? = null)

@Serializable
data class GitHubRepo(
    val id: Long = 0, val full_name: String = "", val name: String = "", val private: Boolean = false,
    val default_branch: String = "", val description: String = "", val updated_at: String = ""
)

@Serializable
data class GitHubReposResponse(val repos: List<GitHubRepo> = emptyList(), val error: String? = null)

@Serializable
data class GitHubIssue(
    val number: Int = 0, val title: String = "", val state: String = "",
    val html_url: String = "", val pull_request: Boolean = false
)

@Serializable
data class GitHubIssuesResponse(val issues: List<GitHubIssue> = emptyList(), val error: String? = null)

@Serializable
data class GitHubCommit(
    val sha: String = "", val message: String = "", val author: String? = null, val date: String? = null
)

@Serializable
data class GitHubCommitsResponse(val commits: List<GitHubCommit> = emptyList(), val error: String? = null)

@Serializable
data class GitHubRun(
    val id: Long = 0, val name: String = "", val status: String = "", val conclusion: String? = null,
    val head_branch: String = "", val html_url: String = "", val created_at: String = ""
)

@Serializable
data class GitHubRunsResponse(val runs: List<GitHubRun> = emptyList(), val error: String? = null)

@Serializable
data class Release(
    val id: Int = 0, val version: String = "", val notes: String = "", val mandatory: Int = 0,
    val checksum: String = "", val published_at: String = ""
)

@Serializable
data class UpdateHistory(
    val id: Int = 0, val from_version: String = "", val to_version: String = "",
    val status: String = "", val created_at: String = ""
)

@Serializable
data class UpdatesResponse(
    val current_version: String = "", val latest: Release? = null, val update_available: Boolean = false,
    val releases: List<Release> = emptyList(), val history: List<UpdateHistory> = emptyList(), val error: String? = null
)

@Serializable
data class OkResponse(val ok: Boolean = false, val error: String? = null, val message: String? = null)

@Serializable
data class SettingsResponse(val settings: JsonObject = JsonObject(emptyMap()), val error: String? = null)

@Serializable
data class GitHubTreeEntry(val path: String = "", val sha: String = "", val size: Int = 0)

@Serializable
data class TreeResponse(val files: List<GitHubTreeEntry> = emptyList(), val error: String? = null)

@Serializable
data class GitHubFileResponse(val file: JsonObject? = null, val error: String? = null)
