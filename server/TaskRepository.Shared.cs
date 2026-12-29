using System.Text.Json;
using Microsoft.Data.Sqlite;

namespace Glance.Server;

public sealed partial class TaskRepository
{
    private static async Task InsertTaskAsync(
        SqliteConnection connection,
        SqliteTransaction transaction,
        string id,
        string page,
        string titleText,
        string titleJson,
        string contentJson,
        double position,
        long now,
        string? scheduledDate,
        string? recurrenceJson,
        string? ownerPersonId,
        long? statusInputAt,
        string? originLabel,
        bool isPrivate = false,
        long? completedAt = null)
    {
        await using var command = connection.CreateCommand();
        command.Transaction = transaction;
        command.CommandText = """
            INSERT INTO tasks (id, page, title, title_json, content_json, position, created_at, updated_at, scheduled_date, recurrence_json, owner_person_id, status_input_at, origin_label, is_private, completed_at)
            VALUES ($id, $page, $title, $titleJson, $content, $position, $createdAt, $updatedAt, $scheduledDate, $recurrenceJson, $ownerPersonId, $statusInputAt, $originLabel, $isPrivate, $completedAt);
            """;
        command.Parameters.AddWithValue("$id", id);
        command.Parameters.AddWithValue("$page", page);
        command.Parameters.AddWithValue("$title", titleText);
        command.Parameters.AddWithValue("$titleJson", titleJson);
        command.Parameters.AddWithValue("$content", contentJson);
        command.Parameters.AddWithValue("$position", position);
        command.Parameters.AddWithValue("$createdAt", now);
        command.Parameters.AddWithValue("$updatedAt", now);
        command.Parameters.AddWithValue("$scheduledDate", (object?)scheduledDate ?? DBNull.Value);
        command.Parameters.AddWithValue("$recurrenceJson", (object?)recurrenceJson ?? DBNull.Value);
        command.Parameters.AddWithValue("$ownerPersonId", (object?)ownerPersonId ?? DBNull.Value);
        command.Parameters.AddWithValue("$statusInputAt", (object?)statusInputAt ?? DBNull.Value);
        command.Parameters.AddWithValue("$originLabel", (object?)originLabel ?? DBNull.Value);
        command.Parameters.AddWithValue("$isPrivate", isPrivate ? 1 : 0);
        command.Parameters.AddWithValue("$completedAt", (object?)completedAt ?? DBNull.Value);
        await command.ExecuteNonQueryAsync();
    }

    private static async Task<bool> InsertGeneratedTaskAsync(
        SqliteConnection connection,
        SqliteTransaction transaction,
        string id,
        string page,
        string titleText,
        string titleJson,
        string contentJson,
        double position,
        long now,
        string scheduledDate, bool isPrivate = false)
    {
        await using var command = connection.CreateCommand();
        command.Transaction = transaction;
        command.CommandText = """
            INSERT OR IGNORE INTO tasks (id, page, title, title_json, content_json, position, created_at, updated_at, scheduled_date, recurrence_json, is_private)
            VALUES ($id, $page, $title, $titleJson, $content, $position, $createdAt, $updatedAt, $scheduledDate, NULL, $isPrivate);
            """;
        command.Parameters.AddWithValue("$id", id);
        command.Parameters.AddWithValue("$page", page);
        command.Parameters.AddWithValue("$title", titleText);
        command.Parameters.AddWithValue("$titleJson", titleJson);
        command.Parameters.AddWithValue("$content", contentJson);
        command.Parameters.AddWithValue("$position", position);
        command.Parameters.AddWithValue("$createdAt", now);
        command.Parameters.AddWithValue("$updatedAt", now);
        command.Parameters.AddWithValue("$scheduledDate", scheduledDate);
        command.Parameters.AddWithValue("$isPrivate", isPrivate ? 1 : 0);
        var rows = await command.ExecuteNonQueryAsync();
        return rows > 0;
    }

    private static async Task<int> UpdateTaskAsync(
        SqliteConnection connection,
        SqliteTransaction transaction,
        string id,
        string page,
        string titleText,
        string titleJson,
        string contentJson,
        double position,
        long now,
        string? scheduledDate,
        string? recurrenceJson,
        long? statusInputAt,
        long baseUpdatedAt,
        bool isPrivate,
        string? groupId,
        long? completedAt,
        bool dismissSendMarker)
    {
        await using var command = connection.CreateCommand();
        command.Transaction = transaction;
        command.CommandText = """
            UPDATE tasks
            SET page = $page,
                title = $title,
                title_json = $titleJson,
                content_json = $content,
                position = $position,
                scheduled_date = $scheduledDate,
                recurrence_json = $recurrenceJson,
                status_input_at = $statusInputAt,
                is_private = $isPrivate,
                group_id = $groupId,
                completed_at = $completedAt,
                history_archived_at = CASE
                    WHEN $completedAt IS NULL THEN NULL
                    WHEN $completedAt < $startOfToday THEN COALESCE(history_archived_at, $updatedAt)
                    ELSE history_archived_at END,
                send_marker_dismissed_at = CASE WHEN $dismissSendMarker THEN $updatedAt ELSE send_marker_dismissed_at END,
                updated_at = $updatedAt
            WHERE id = $id
              AND deleted_at IS NULL
              AND updated_at = $baseUpdatedAt;
            """;
        command.Parameters.AddWithValue("$page", page);
        command.Parameters.AddWithValue("$title", titleText);
        command.Parameters.AddWithValue("$titleJson", titleJson);
        command.Parameters.AddWithValue("$content", contentJson);
        command.Parameters.AddWithValue("$position", position);
        command.Parameters.AddWithValue("$scheduledDate", (object?)scheduledDate ?? DBNull.Value);
        command.Parameters.AddWithValue("$recurrenceJson", (object?)recurrenceJson ?? DBNull.Value);
        command.Parameters.AddWithValue("$statusInputAt", (object?)statusInputAt ?? DBNull.Value);
        command.Parameters.AddWithValue("$updatedAt", now);
        command.Parameters.AddWithValue("$id", id);
        command.Parameters.AddWithValue("$baseUpdatedAt", baseUpdatedAt);
        command.Parameters.AddWithValue("$isPrivate", isPrivate ? 1 : 0);
        command.Parameters.AddWithValue("$groupId", (object?)groupId ?? DBNull.Value);
        command.Parameters.AddWithValue("$completedAt", (object?)completedAt ?? DBNull.Value);
        command.Parameters.AddWithValue("$startOfToday", EndpointHelpers.GetStartOfToday());
        command.Parameters.AddWithValue("$dismissSendMarker", dismissSendMarker);
        return await command.ExecuteNonQueryAsync();
    }

    private static async Task InsertChangeAsync(
        SqliteConnection connection,
        SqliteTransaction transaction,
        string taskId,
        string changeType,
        long changedAt)
    {
        await using var command = connection.CreateCommand();
        command.Transaction = transaction;
        command.CommandText = """
            INSERT INTO changes (entity_type, entity_id, change_type, changed_at)
            VALUES ('task', $id, $type, $changedAt);
            """;
        command.Parameters.AddWithValue("$id", taskId);
        command.Parameters.AddWithValue("$type", changeType);
        command.Parameters.AddWithValue("$changedAt", changedAt);
        await command.ExecuteNonQueryAsync();
    }

    private static async Task<TaskRow?> GetTaskRowAsync(SqliteConnection connection, string taskId, CancellationToken cancellationToken, SqliteTransaction? transaction = null)
    {
        await using var command = connection.CreateCommand();
        command.Transaction = transaction;
        command.CommandText = """
            SELECT id, page, title, title_json, content_json, position, updated_at, scheduled_date, recurrence_json, owner_person_id, is_private, group_id, completed_at
            FROM tasks
            WHERE id = $id
              AND deleted_at IS NULL;
            """;
        command.Parameters.AddWithValue("$id", taskId);

        await using var reader = await command.ExecuteReaderAsync(cancellationToken);
        if (!await reader.ReadAsync(cancellationToken))
        {
            return null;
        }

        return new TaskRow(
            reader.GetString(0),
            reader.GetString(1),
            reader.GetString(2),
            reader.IsDBNull(3) ? null : reader.GetString(3),
            reader.GetString(4),
            reader.GetDouble(5),
            reader.GetInt64(6),
            reader.IsDBNull(7) ? null : reader.GetString(7),
            reader.IsDBNull(8) ? null : reader.GetString(8),
            reader.IsDBNull(9) ? null : reader.GetString(9),
            reader.GetInt64(10) != 0,
            reader.IsDBNull(11) ? null : reader.GetString(11),
            reader.IsDBNull(12) ? null : reader.GetInt64(12)
        );
    }

    private static async Task<bool> TaskExistsAsync(SqliteConnection connection, string taskId, CancellationToken cancellationToken)
    {
        await using var command = connection.CreateCommand();
        command.CommandText = "SELECT 1 FROM tasks WHERE id = $id AND deleted_at IS NULL;";
        command.Parameters.AddWithValue("$id", taskId);
        var result = await command.ExecuteScalarAsync(cancellationToken);
        return result != null;
    }

    private static TaskItem ReadTask(SqliteDataReader reader)
    {
        var titleJson = reader.IsDBNull(3) ? null : reader.GetString(3);
        var contentJson = reader.GetString(4);
        var title = ParseTitleJson(titleJson, reader.GetString(2));
        using var doc = JsonDocument.Parse(contentJson);
        var content = doc.RootElement.Clone();
        var scheduledDate = reader.IsDBNull(9) ? null : reader.GetString(9);
        var recurrenceJson = reader.IsDBNull(10) ? null : reader.GetString(10);
        JsonElement? recurrence = null;
        if (!string.IsNullOrWhiteSpace(recurrenceJson))
        {
            using var recurrenceDoc = JsonDocument.Parse(recurrenceJson);
            recurrence = recurrenceDoc.RootElement.Clone();
        }

        return new TaskItem(
            reader.GetString(0),
            reader.GetString(1),
            title,
            content,
            reader.GetDouble(5),
            reader.GetInt64(6),
            reader.GetInt64(7),
            reader.IsDBNull(8) ? null : reader.GetInt64(8),
            scheduledDate,
            recurrence,
            reader.IsDBNull(11) ? null : reader.GetString(11),
            reader.IsDBNull(12) ? null : reader.GetString(12),
            reader.IsDBNull(13) ? null : reader.GetInt64(13),
            reader.IsDBNull(14) ? null : reader.GetString(14),
            reader.GetInt64(15) != 0,
            reader.GetInt64(16) != 0,
            reader.IsDBNull(17) ? null : reader.GetInt64(17),
            reader.IsDBNull(18) ? null : reader.GetString(18)
        );
    }

    private sealed record TaskRow(
        string Id,
        string Page,
        string TitleText,
        string? TitleJson,
        string ContentJson,
        double Position,
        long UpdatedAt,
        string? ScheduledDate,
        string? RecurrenceJson,
        string? OwnerPersonId,
        bool IsPrivate,
        string? GroupId,
        long? CompletedAt
    );

    private static JsonElement ParseTitleJson(string? titleJson, string fallbackText)
    {
        if (!string.IsNullOrWhiteSpace(titleJson))
        {
            using var doc = JsonDocument.Parse(titleJson);
            return doc.RootElement.Clone();
        }

        var fallback = new
        {
            type = "doc",
            content = new[]
            {
                new
                {
                    type = "paragraph",
                    content = string.IsNullOrWhiteSpace(fallbackText)
                        ? Array.Empty<object>()
                        : new[] { new { type = "text", text = fallbackText } }
                }
            }
        };
        var json = JsonSerializer.Serialize(fallback);
        using var fallbackDoc = JsonDocument.Parse(json);
        return fallbackDoc.RootElement.Clone();
    }

    private static string? NormalizeScheduledDate(string? scheduledDate)
    {
        if (string.IsNullOrWhiteSpace(scheduledDate))
        {
            return null;
        }
        return scheduledDate.Trim();
    }

    private static string? ParseScheduledDate(JsonElement element)
    {
        return element.ValueKind switch
        {
            JsonValueKind.String => element.GetString(),
            JsonValueKind.Null => null,
            JsonValueKind.Undefined => null,
            _ => null
        };
    }

    private static string? NormalizeRecurrenceJson(JsonElement? recurrence)
    {
        if (!recurrence.HasValue)
        {
            return null;
        }
        if (recurrence.Value.ValueKind == JsonValueKind.Null || recurrence.Value.ValueKind == JsonValueKind.Undefined)
        {
            return null;
        }
        return recurrence.Value.GetRawText();
    }
}
