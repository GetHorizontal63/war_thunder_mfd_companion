using System.Text.Json.Nodes;
using WtMfd.Telemetry;

namespace WtMfd.Tests;

public class MessageLogTests
{
    private static JsonArray Items(params (int Id, string Msg)[] items) =>
        new(items.Select(i => (JsonNode?)new JsonObject { ["id"] = i.Id, ["msg"] = i.Msg }).ToArray());

    [Fact]
    public void Each_feed_has_its_own_cursor()
    {
        var log = new MessageLog();
        log.Accept("event", Items((3, "a")));
        log.Accept("damage", Items((7, "b")));
        log.Accept("chat", Items((2, "c")));

        Assert.Equal((3, 7, 2), (log.LastEvent, log.LastDamage, log.LastChat));
    }

    [Fact]
    public void Raw_localisation_copies_are_dropped_but_still_advance_the_cursor()
    {
        var log = new MessageLog();
        var accepted = log.Accept("damage", Items(
            (1, "Mercury#12 has disconnected from the game."),
            (2, "Mercury#12td! kd?NET_PLAYER_DISCONNECT_FROM_GAME")));

        Assert.Single(accepted);
        Assert.Equal(2, log.LastDamage);
    }

    [Fact]
    public void Entries_are_tagged_with_their_kind()
    {
        var log = new MessageLog();
        Assert.Equal("chat", log.Accept("chat", Items((1, "hi")))[0]["kind"]!.GetValue<string>());
    }

    [Fact]
    public void Reset_rewinds_cursors_and_clears_history()
    {
        var log = new MessageLog();
        log.Accept("damage", Items((40, "old match")));

        log.Reset();

        Assert.Equal(0, log.LastDamage);
        Assert.Empty(log.Snapshot());
    }

    [Fact]
    public void History_is_capped_to_the_newest_entries()
    {
        var log = new MessageLog(capacity: 2);
        log.Accept("chat", Items((1, "a"), (2, "b"), (3, "c")));

        var history = log.Snapshot();
        Assert.Equal(2, history.Count);
        Assert.Equal("b", history[0]!["msg"]!.GetValue<string>());
    }

    [Fact]
    public void Missing_feed_is_ignored() => Assert.Empty(new MessageLog().Accept("event", null));
}
