using System.Text.Json;

namespace Glance.Server;

public sealed record TaskItem(
    string Id,
    string Page,
    JsonElement Title,
    JsonElement Content,
    double Position,
    long CreatedAt,
    long UpdatedAt,
    long? CompletedAt,
    string? ScheduledDate,
    JsonElement? Recurrence,
    string? OwnerPersonId,
    string? OwnerPersonName,
    long? StatusInputAt,
    string? OriginLabel,
    bool SendMarkerVisible,
    bool IsPrivate = false,
    long? HistoryArchivedAt = null,
    string? GroupId = null
);

public sealed record TaskCreateRequest(
    string Page,
    JsonElement Title,
    JsonElement Content,
    double Position,
    JsonElement? ScheduledDate,
    JsonElement? Recurrence,
    string? OwnerPersonId = null,
    string? OriginLabel = null,
    bool IsPrivate = false,
    bool Completed = false
);

public sealed record TaskCreateResponse(
    string TaskId,
    long UpdatedAt,
    long? CompletedAt = null
);

public sealed record TaskUpdateRequest(
    long BaseUpdatedAt,
    JsonElement? Title,
    JsonElement? Content,
    string? Page,
    double? Position,
    [property: System.Text.Json.Serialization.JsonConverter(typeof(ExplicitJsonNullConverter))] JsonElement? ScheduledDate,
    [property: System.Text.Json.Serialization.JsonConverter(typeof(ExplicitJsonNullConverter))] JsonElement? Recurrence,
    bool? IsPrivate = null,
    [property: System.Text.Json.Serialization.JsonConverter(typeof(ExplicitJsonNullConverter))] JsonElement? GroupId = null,
    [property: System.Text.Json.Serialization.JsonIgnore(Condition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull)]
    [property: System.Text.Json.Serialization.JsonConverter(typeof(ExplicitJsonNullConverter))] JsonElement? CompletedAt = null,
    bool DismissSendMarker = false
);

public sealed record TaskUpdateResponse(
    long UpdatedAt,
    bool ExternalUpdate
);

public sealed record TaskBatchUpdateItem(string TaskId, TaskUpdateRequest Update, bool Delete = false);

public sealed class TaskWriteConflictException : Exception
{
    public TaskWriteConflictException(string taskId, long currentUpdatedAt)
        : base("This note changed in another Glance window. Your local text was not overwritten.")
    {
        TaskId = taskId;
        CurrentUpdatedAt = currentUpdatedAt;
    }

    public string TaskId { get; }
    public long CurrentUpdatedAt { get; }
}

public sealed record TaskCompleteRequest(
    bool Completed
);

public sealed record TaskCompleteResponse(
    long? CompletedAt
);

public sealed record TaskRestoreResponse(
    long UpdatedAt
);

public sealed record DashboardResponse(
    IReadOnlyList<TaskItem> NewTasks,
    IReadOnlyList<TaskItem> MainTasks
);

public sealed record ChangeItem(
    string EntityType,
    string EntityId,
    string ChangeType,
    long ChangedAt
);

public sealed record ChangesResponse(
    long LastId,
    IReadOnlyList<ChangeItem> Changes
);

public sealed record SearchResult(
    TaskItem Task,
    IReadOnlyList<string> Matches
);

public sealed record SearchResponse(
    string Query,
    IReadOnlyList<SearchResult> Results
);

public sealed record WarningItem(
    string Id,
    string Message
);

public sealed record WarningsResponse(
    IReadOnlyList<WarningItem> Warnings
);

public sealed record MaintenanceStatus(
    string? LastBackupAt,
    string? LastBackupError,
    string? LastReindexAt,
    string? MirrorBackupError,
    string? BackupVerificationError,
    bool RecoveryMode
);

public sealed record HistoryDayStat(
    string Date,
    int Count,
    int PendingCount = 0
);

public sealed record HistoryGroup(
    string Date,
    IReadOnlyList<TaskItem> Tasks
);

public sealed record HistoryCursor(long CompletedAt, string TaskId);

public sealed record HistoryResponse(
    IReadOnlyList<HistoryDayStat>? Stats,
    IReadOnlyList<HistoryGroup> Groups,
    HistoryCursor? NextCursor
);
