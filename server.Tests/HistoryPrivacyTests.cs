using Glance.Server;
using Microsoft.Data.Sqlite;
using System.Net.Http.Json;
using System.Text.Json;

namespace Glance.Server.Tests;

public sealed class HistoryPrivacyTests
{
    [Fact]
    public async Task ServerStartupArchivesMissedDaysBeforeServingHistory()
    {
        await using var fixture = TestAppFixture.Create();
        var priorDay = EndpointHelpers.GetStartOfToday() - 1;
        var older = await fixture.Tasks.CreateTaskAsync(new(TaskPages.DashboardMain,
            TestAppFixture.CreateTitle("Completed before Glance closed"), TestAppFixture.CreateContent("Keep this"),
            1, null, null, Completed: true), default);
        // Simulate data left on disk by a previous session that missed midnight.
        // Writing via the current update API would archive an earlier completion immediately.
        await using (var connection = new SqliteConnection(fixture.Paths.ConnectionString))
        {
            await connection.OpenAsync();
            await using var command = connection.CreateCommand();
            command.CommandText = "UPDATE tasks SET completed_at = $priorDay WHERE id = $id;";
            command.Parameters.AddWithValue("$priorDay", priorDay);
            command.Parameters.AddWithValue("$id", older.TaskId);
            await command.ExecuteNonQueryAsync();
        }
        Assert.Null(Assert.Single(await fixture.Tasks.GetHistoryTasksAsync(default)).HistoryArchivedAt);

        var today = await fixture.Tasks.CreateTaskAsync(new(TaskPages.DashboardMain,
            TestAppFixture.CreateTitle("Completed today"), TestAppFixture.CreateContent("Keep pending"),
            2, null, null, Completed: true), default);

        await using var server = await ServerHost.StartAsync(fixture.Paths.AppRoot, port: 0, CancellationToken.None);
        try
        {
            using var client = new HttpClient { BaseAddress = new Uri(Assert.Single(server.Urls)) };
            var history = await client.GetFromJsonAsync<HistoryResponse>("/api/history");
            Assert.NotNull(history);
            var tasks = history.Groups.SelectMany(group => group.Tasks).ToArray();
            var archived = Assert.Single(tasks, task => task.Id == older.TaskId);
            Assert.Equal(priorDay, archived.CompletedAt);
            Assert.NotNull(archived.HistoryArchivedAt);
            var pending = Assert.Single(tasks, task => task.Id == today.TaskId);
            Assert.Equal(today.CompletedAt, pending.CompletedAt);
            Assert.Null(pending.HistoryArchivedAt);

            Assert.NotNull(history.Stats);
            Assert.Contains(history.Stats, day => day.Date == EndpointHelpers.FormatDate(priorDay)
                && day.Count == 1 && day.PendingCount == 0);
            Assert.Contains(history.Stats, day => day.Date == EndpointHelpers.FormatDate(today.CompletedAt)
                && day.Count == 1 && day.PendingCount == 1);
        }
        finally
        {
            await server.StopAsync();
        }
    }

    [Fact]
    public async Task HistoryPagesHaveStableBoundariesAndCanStartAtASearchResult()
    {
        await using var app = TestAppFixture.Create();
        var ids = new List<string>();
        for (var index = 0; index < 31; index++)
        {
            var created = await app.Tasks.CreateTaskAsync(new(TaskPages.DashboardNew,
                TestAppFixture.CreateTitle($"Task {index}"), TestAppFixture.CreateContent("Body"), index, null, null), default);
            ids.Add(created.TaskId);
        }

        var completedAt = EndpointHelpers.GetStartOfToday();
        await using (var connection = new SqliteConnection(app.Paths.ConnectionString))
        {
            await connection.OpenAsync();
            await using var command = connection.CreateCommand();
            command.CommandText = "UPDATE tasks SET completed_at = $completedAt;";
            command.Parameters.AddWithValue("$completedAt", completedAt);
            await command.ExecuteNonQueryAsync();
        }

        var expected = ids.OrderDescending(StringComparer.Ordinal).ToArray();
        var first = await app.Tasks.GetHistoryTasksAsync(default, limit: 24);
        Assert.Equal(expected.Take(24), first.Select(task => task.Id));
        var second = await app.Tasks.GetHistoryTasksAsync(default, limit: 24, cursor: new(completedAt, first[^1].Id));
        Assert.Equal(expected.Skip(24), second.Select(task => task.Id));

        var anchor = await app.Tasks.GetHistoryCursorAsync(expected[26], default);
        Assert.Equal(new HistoryCursor(completedAt, expected[26]), anchor);
        var focused = await app.Tasks.GetHistoryTasksAsync(default, limit: 24, cursor: anchor, includeCursor: true);
        Assert.Equal(expected.Skip(26), focused.Select(task => task.Id));
        Assert.Equal(ids.Count, (await app.Tasks.GetHistoryStatsAsync(completedAt, default)).Sum(day => day.Count));

        await app.Tasks.SetCompletionAsync(expected[26], false, default);
        Assert.Null(await app.Tasks.GetHistoryCursorAsync(expected[26], default));
    }

    [Fact]
    public async Task Migration006AddsDefaultsWithoutChangingExistingDocumentsOrDates()
    {
        await using var app = TestAppFixture.Create();
        var created = await app.Tasks.CreateTaskAsync(new(TaskPages.DashboardNew, TestAppFixture.CreateTitle("Legacy KEEP"),
            TestAppFixture.CreateContent("Legacy body KEEP"), 1, null, null), default);
        await app.Tasks.SetCompletionAsync(created.TaskId, true, default);
        var before = Assert.Single(await app.Tasks.GetHistoryTasksAsync(default));
        await using (var connection = new SqliteConnection(app.Paths.ConnectionString))
        {
            await connection.OpenAsync();
            await using var command = connection.CreateCommand();
            command.CommandText = "ALTER TABLE tasks DROP COLUMN group_id; ALTER TABLE tasks DROP COLUMN is_private; ALTER TABLE tasks DROP COLUMN history_archived_at; INSERT OR IGNORE INTO schema_migrations VALUES(5, 0); DELETE FROM schema_migrations WHERE version >= 6;";
            await command.ExecuteNonQueryAsync();
        }
        new DatabaseInitializer(app.Paths, Microsoft.Extensions.Logging.Abstractions.NullLogger<DatabaseInitializer>.Instance).Initialize();
        Assert.Equal(7, await app.Meta.GetSchemaVersionAsync(default));
        var after = Assert.Single(await app.Tasks.GetHistoryTasksAsync(default));
        Assert.Equal(before.Title.GetRawText(), after.Title.GetRawText());
        Assert.Equal(before.Content.GetRawText(), after.Content.GetRawText());
        Assert.Equal(before.CompletedAt, after.CompletedAt);
        Assert.False(after.IsPrivate); Assert.Null(after.HistoryArchivedAt);
        Assert.Null(after.GroupId);
    }

    [Fact]
    public async Task ArchivingPreservesCompletionDaysAndPrivateDataAndIsIdempotent()
    {
        await using var app = TestAppFixture.Create();
        var person = await app.People.CreatePersonAsync("Person", default);
        var start = EndpointHelpers.GetStartOfToday();
        var ids = new List<string>();
        foreach (var page in new[] { TaskPages.DashboardNew, TaskPages.DashboardMain, TaskPages.PeopleMain })
        {
            foreach (var completed in new long?[] { start - 1000, start + 1000, null })
            {
                var created = await app.Tasks.CreateTaskAsync(new(page, TestAppFixture.CreateTitle("Public title"),
                    TestAppFixture.CreateContent("Private KEEP"), ids.Count + 1, null, null,
                    page == TaskPages.PeopleMain ? person.Id : null, IsPrivate: true), default);
                ids.Add(created.TaskId);
                await using var connection = new SqliteConnection(app.Paths.ConnectionString);
                await connection.OpenAsync();
                await using var command = connection.CreateCommand();
                command.CommandText = "UPDATE tasks SET completed_at = $completed WHERE id = $id";
                command.Parameters.AddWithValue("$id", created.TaskId);
                command.Parameters.AddWithValue("$completed", completed is null ? DBNull.Value : completed.Value);
                await command.ExecuteNonQueryAsync();
            }
        }
        var before = await app.Tasks.GetHistoryStatsAsync(start - 86400000, default);
        Assert.All(before, day => Assert.Equal(3, day.PendingCount));
        Assert.Equal(3, await app.Tasks.ArchivePreviousCompletionsAsync(start, default));
        var afterRollover = await app.Tasks.GetHistoryStatsAsync(start - 86400000, default);
        Assert.Equal(before.Select(day => (day.Date, day.Count)), afterRollover.Select(day => (day.Date, day.Count)));
        Assert.Equal(new[] { 0, 3 }, afterRollover.Select(day => day.PendingCount));
        Assert.Equal(0, await app.Tasks.ArchivePreviousCompletionsAsync(start, default));
        Assert.Equal(3, await app.Tasks.MoveCompletedToHistoryAsync(default));
        Assert.Equal(0, await app.Tasks.MoveCompletedToHistoryAsync(default));
        var afterManualMove = await app.Tasks.GetHistoryStatsAsync(start - 86400000, default);
        Assert.Equal(before.Select(day => day with { PendingCount = 0 }), afterManualMove);
        var history = await app.Tasks.GetHistoryTasksAsync(default);
        Assert.Equal(6, history.Count);
        Assert.All(history, task => {
            Assert.True(task.IsPrivate);
            Assert.NotNull(task.HistoryArchivedAt);
            Assert.Contains("Private KEEP", task.Content.GetRawText());
            Assert.Contains(task.CompletedAt, new long?[] { start - 1000, start + 1000 });
        });
        Assert.Single(await app.Tasks.GetTasksByPageAsync(TaskPages.DashboardNew, start, default));
        Assert.Single(await app.Tasks.GetTasksByPageAsync(TaskPages.DashboardMain, start, default));
        Assert.Single(await app.Tasks.GetPersonTasksAsync(person.Id, start, default));
        var pastNotes = await app.Tasks.GetPersonTasksAsync(person.Id, start, default, past: true);
        Assert.Equal(new long?[] { start + 1000, start - 1000 }, pastNotes.Select(task => task.CompletedAt));
        Assert.All(pastNotes, task => Assert.True(task.IsPrivate));
        Assert.Empty(await app.Tasks.GetPersonTasksAsync("another-person", start, default, past: true));
        var archived = history.First(task => task.OwnerPersonId == person.Id);
        var recheck = await app.Tasks.SetCompletionAsync(archived.Id, true, default);
        Assert.Equal(archived.CompletedAt, recheck!.CompletedAt);
        Assert.Single(await app.Tasks.GetPersonTasksAsync(person.Id, start, default));
        await app.Tasks.SetCompletionAsync(archived.Id, false, default);
        var restored = Assert.Single(await app.Tasks.GetPersonTasksAsync(person.Id, start, default), task => task.Id == archived.Id);
        Assert.Null(restored.HistoryArchivedAt);
        Assert.True(restored.IsPrivate);
        Assert.Equal(5, (await app.Tasks.GetHistoryStatsAsync(start - 86400000, default)).Sum(day => day.Count));
    }

    [Fact]
    public async Task EditingAndReopeningCompletedPersonNotesPreserveOwnershipAndClearArchiveOnReopen()
    {
        await using var app = TestAppFixture.Create();
        var person = await app.People.CreatePersonAsync("Person", default);
        var start = EndpointHelpers.GetStartOfToday();
        var created = await app.Tasks.CreateTaskAsync(new(TaskPages.PeopleMain, TestAppFixture.CreateTitle("Old note"),
            TestAppFixture.CreateContent("Original body"), 1, null, null, person.Id, IsPrivate: true), default);

        var earlierCompletion = JsonSerializer.SerializeToElement(start - 1000);
        var stamped = await app.Tasks.UpdateTaskAsync(created.TaskId,
            new(created.UpdatedAt, null, null, null, null, null, null, CompletedAt: earlierCompletion), default);
        var archived = Assert.Single(await app.Tasks.GetPersonTasksAsync(person.Id, start, default, past: true));
        Assert.NotNull(stamped);
        Assert.NotNull(archived.HistoryArchivedAt);

        var revisedBody = TestAppFixture.CreateContent("Original body with a follow-up");
        var edited = await app.Tasks.UpdateTaskAsync(created.TaskId,
            new(archived.UpdatedAt, TestAppFixture.CreateTitle("Revised note"), revisedBody, null, null, null, null), default);
        var inHistory = Assert.Single(await app.Tasks.GetHistoryTasksAsync(default));
        Assert.NotNull(edited);
        Assert.Equal(archived.CompletedAt, inHistory.CompletedAt);
        Assert.Equal(archived.HistoryArchivedAt, inHistory.HistoryArchivedAt);
        Assert.Equal(person.Id, inHistory.OwnerPersonId);
        Assert.Equal(archived.Position, inHistory.Position);
        Assert.True(inHistory.IsPrivate);
        Assert.Equal(revisedBody.GetRawText(), inHistory.Content.GetRawText());

        var noCompletion = JsonSerializer.SerializeToElement<object?>(null);
        await Assert.ThrowsAsync<TaskWriteConflictException>(() => app.Tasks.UpdateTaskAsync(created.TaskId,
            new(archived.UpdatedAt, null, null, null, null, null, null, CompletedAt: noCompletion), default));
        await app.Tasks.UpdateTaskAsync(created.TaskId,
            new(inHistory.UpdatedAt, null, null, null, null, null, null, CompletedAt: noCompletion), default);
        var reopened = Assert.Single(await app.Tasks.GetPersonTasksAsync(person.Id, start, default));
        Assert.Equal(created.TaskId, reopened.Id);
        Assert.Null(reopened.CompletedAt);
        Assert.Null(reopened.HistoryArchivedAt);
        Assert.Equal(revisedBody.GetRawText(), reopened.Content.GetRawText());
        Assert.Empty(await app.Tasks.GetPersonTasksAsync(person.Id, start, default, past: true));
    }

    [Theory]
    [InlineData("2026-03-29T15:00:00+03:00", "2026-03-29T00:00:00+02:00")]
    [InlineData("2026-10-25T15:00:00+02:00", "2026-10-25T00:00:00+03:00")]
    public void DayBoundaryUsesOffsetAtMidnight(string current, string expected)
    {
        var zone = TimeZoneInfo.FindSystemTimeZoneById("Europe/Helsinki");
        Assert.Equal(DateTimeOffset.Parse(expected).ToUnixTimeMilliseconds(),
            EndpointHelpers.GetDayStart(DateTimeOffset.Parse(current), zone, 0));
        var historical = TimeZoneInfo.ConvertTime(DateTimeOffset.Parse(current), zone).Date.AddDays(-179);
        Assert.Equal(new DateTimeOffset(historical, zone.GetUtcOffset(historical)).ToUnixTimeMilliseconds(),
            EndpointHelpers.GetDayStart(DateTimeOffset.Parse(current), zone, -179));
    }

    [Fact]
    public async Task PrivacySurvivesPartialUpdatesDeleteRestoreAndRecurringGeneration()
    {
        await using var app = TestAppFixture.Create();
        using var recurrence = System.Text.Json.JsonDocument.Parse("""{"type":"weekly","weekdays":[1]}""");
        var created = await app.Tasks.CreateTaskAsync(new(TaskPages.DashboardMain, TestAppFixture.CreateTitle("Private recurrence"),
            TestAppFixture.CreateContent("KEEP"), 1, null, recurrence.RootElement.Clone(), IsPrivate: true), default);
        var update = await app.Tasks.UpdateTaskAsync(created.TaskId, new(created.UpdatedAt, TestAppFixture.CreateTitle("Changed"), null, null, null, null, null), default);
        Assert.NotNull(update);
        Assert.True(Assert.Single(await app.Tasks.GetTasksByPageAsync(TaskPages.DashboardMain, 0, default)).IsPrivate);
        Assert.True(await app.Tasks.GenerateRecurringTasksAsync(new DateTime(2026, 10, 26), default) > 0);
        Assert.All(await app.Tasks.GetTasksByPageAsync(TaskPages.DashboardMain, 0, default), task => Assert.True(task.IsPrivate));
        await app.Tasks.DeleteTaskAsync(created.TaskId, default);
        await app.Tasks.RestoreTaskAsync(created.TaskId, default);
        Assert.True(Assert.Single(await app.Tasks.GetTasksByPageAsync(TaskPages.DashboardMain, 0, default), task => task.Id == created.TaskId).IsPrivate);
    }
}
