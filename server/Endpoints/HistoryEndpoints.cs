using System.Linq;

namespace Glance.Server;

internal static class HistoryEndpoints
{
    private const int PageSize = 24;

    internal static void Map(WebApplication app)
    {
        app.MapGet("/api/history", async (long? before, string? beforeId, string? taskId, TaskRepository tasks, CancellationToken token) =>
        {
            if (before.HasValue != !string.IsNullOrEmpty(beforeId) || (taskId is not null && before.HasValue))
            {
                return Results.BadRequest(new { message = "Choose one valid History starting point." });
            }

            HistoryCursor? cursor = null;
            if (before.HasValue)
            {
                cursor = new HistoryCursor(before.Value, beforeId!);
            }
            else if (taskId is not null)
            {
                cursor = await tasks.GetHistoryCursorAsync(taskId, token);
                if (cursor is null)
                {
                    return Results.NotFound(new { message = "This task is no longer in History." });
                }
            }

            var completedTasks = await tasks.GetHistoryTasksAsync(token, PageSize + 1, cursor, includeCursor: taskId is not null);
            var stats = before.HasValue ? null : await tasks.GetHistoryStatsAsync(EndpointHelpers.GetHistoryStart(180), token);
            var groups = completedTasks
                .Take(PageSize)
                .GroupBy(task => EndpointHelpers.FormatDate(task.CompletedAt))
                .Select(group => new HistoryGroup(group.Key, group.ToList()))
                .ToList();

            var nextCursor = completedTasks.Count > PageSize
                ? new HistoryCursor(completedTasks[PageSize - 1].CompletedAt!.Value, completedTasks[PageSize - 1].Id)
                : null;
            return Results.Ok(new HistoryResponse(stats, groups, nextCursor));
        });
    }
}
