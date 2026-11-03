using System.Collections.Concurrent;
using System.Text.Json.Nodes;
using System.Threading.Channels;

namespace WtMfd.Telemetry;

public readonly record struct SseMessage(string Event, string Data);

/// <summary>
/// One poller for the game no matter how many screens are open. The game's own map page polls at
/// 2 Hz, so everything but flight data stays at that rate.
/// </summary>
public sealed class TelemetryHub(IGameSource source, AppOptions options, MessageLog log, ILogger<TelemetryHub> logger)
    : BackgroundService
{
    private static readonly TimeSpan SlowInterval = TimeSpan.FromMilliseconds(500);
    private static readonly TimeSpan OfflineInterval = TimeSpan.FromSeconds(1);

    private readonly ConcurrentDictionary<Guid, Channel<SseMessage>> _clients = new();
    private readonly SemaphoreSlim _mapImageGate = new(1, 1);

    private JsonNode? _state;
    private JsonNode? _indicators;
    private string? _latestSlow;
    private bool _mapValid;
    private int? _mapGeneration;
    private GameImage? _cachedMapImage;

    protected override Task ExecuteAsync(CancellationToken stoppingToken) =>
        Task.WhenAll(KeepRunning(RunFastLoop, stoppingToken), KeepRunning(RunSlowLoop, stoppingToken));

    // The API is undocumented, so a surprising value must cost one poll rather than stop the app.
    private async Task KeepRunning(Func<CancellationToken, Task> loop, CancellationToken ct)
    {
        while (!ct.IsCancellationRequested)
        {
            try
            {
                await loop(ct);
            }
            catch (OperationCanceledException) when (ct.IsCancellationRequested)
            {
                return;
            }
            catch (Exception e)
            {
                logger.LogWarning(e, "Telemetry poll failed");
                await Delay(OfflineInterval, DateTime.UtcNow, ct);
            }
        }
    }

    public (Guid Id, ChannelReader<SseMessage> Reader) Subscribe()
    {
        var channel = Channel.CreateBounded<SseMessage>(new BoundedChannelOptions(64)
        {
            FullMode = BoundedChannelFullMode.DropOldest,
        });

        // Bring a new screen up to date immediately rather than on the next change.
        channel.Writer.TryWrite(new SseMessage("log-reset", log.Snapshot().ToJsonString()));
        if (_latestSlow is { } slow)
            channel.Writer.TryWrite(new SseMessage("slow", slow));

        var id = Guid.NewGuid();
        _clients[id] = channel;
        return (id, channel.Reader);
    }

    public void Unsubscribe(Guid id) => _clients.TryRemove(id, out _);

    public async Task<GameImage?> GetMapImageAsync(CancellationToken ct)
    {
        await _mapImageGate.WaitAsync(ct);
        try
        {
            // While the map is invalid the game serves a placeholder, which must not be kept.
            if (_mapValid && _cachedMapImage is not null)
                return _cachedMapImage;
            var image = await source.GetImageAsync($"map.img?gen={_mapGeneration}", ct);
            _cachedMapImage = _mapValid ? image : null;
            return image;
        }
        finally
        {
            _mapImageGate.Release();
        }
    }

    private async Task RunFastLoop(CancellationToken ct)
    {
        var interval = TimeSpan.FromSeconds(1.0 / options.FastHz);
        while (!ct.IsCancellationRequested)
        {
            var started = DateTime.UtcNow;
            var stateTask = source.GetTextAsync("state", ct);
            var indicatorsTask = source.GetTextAsync("indicators", ct);
            var stateText = await stateTask;
            var indicatorsText = await indicatorsTask;
            var connected = stateText is not null || indicatorsText is not null;

            // A frame that fails to parse keeps the last good values instead of blanking the display.
            _state = GameJson.Parse(stateText) ?? (connected ? _state : null);
            _indicators = GameJson.Parse(indicatorsText) ?? (connected ? _indicators : null);

            Broadcast("fast", new JsonObject
            {
                ["connected"] = connected,
                ["state"] = _state?.DeepClone(),
                ["indicators"] = _indicators?.DeepClone(),
            }.ToJsonString());

            await Delay(connected ? interval : OfflineInterval, started, ct);
        }
    }

    private async Task RunSlowLoop(CancellationToken ct)
    {
        while (!ct.IsCancellationRequested)
        {
            var started = DateTime.UtcNow;
            var infoText = await source.GetTextAsync("map_info.json", ct);
            var connected = infoText is not null;

            if (connected)
                await PollMatch(infoText, ct);
            else
                PublishOffline();

            await Delay(connected ? SlowInterval : OfflineInterval, started, ct);
        }
    }

    private async Task PollMatch(string? infoText, CancellationToken ct)
    {
        var info = GameJson.Parse(infoText);
        var valid = info?["valid"]?.GetValue<bool>() == true;
        var generation = info?["map_generation"]?.GetValue<int>();

        if (valid && !_mapValid)
        {
            // Reread the feeds whenever a map appears, in case ids restarted while we weren't
            // looking. Safe mid-match too, since the history is cleared along with the cursors.
            log.Reset();
            Broadcast("log-reset", "[]");
        }

        await _mapImageGate.WaitAsync(ct);
        if (generation != _mapGeneration || !valid)
            _cachedMapImage = null;
        _mapGeneration = generation;
        _mapValid = valid;
        _mapImageGate.Release();

        var objectsTask = source.GetTextAsync("map_obj.json", ct);
        var missionTask = source.GetTextAsync("mission.json", ct);
        var hudTask = source.GetTextAsync($"hudmsg?lastEvt={log.LastEvent}&lastDmg={log.LastDamage}", ct);
        var chatTask = source.GetTextAsync($"gamechat?lastId={log.LastChat}", ct);
        await Task.WhenAll(objectsTask, missionTask, hudTask, chatTask);

        var hud = GameJson.Parse(hudTask.Result);
        var added = new List<JsonObject>();
        added.AddRange(log.Accept("event", hud?["events"] as JsonArray));
        added.AddRange(log.Accept("damage", hud?["damage"] as JsonArray));
        added.AddRange(log.Accept("chat", GameJson.Parse(chatTask.Result) as JsonArray));
        if (added.Count > 0)
            Broadcast("log", new JsonArray(added.Select(e => e.DeepClone()).ToArray()).ToJsonString());

        PublishSlow(new JsonObject
        {
            ["connected"] = true,
            ["mapInfo"] = info,
            ["objects"] = GameJson.Parse(objectsTask.Result) as JsonArray ?? [],
            ["mission"] = GameJson.Parse(missionTask.Result),
        });
    }

    private void PublishOffline()
    {
        _mapValid = false;
        PublishSlow(new JsonObject { ["connected"] = false, ["objects"] = new JsonArray() });
    }

    private void PublishSlow(JsonObject frame)
    {
        _latestSlow = frame.ToJsonString();
        Broadcast("slow", _latestSlow);
    }

    private void Broadcast(string name, string data)
    {
        foreach (var client in _clients.Values)
            client.Writer.TryWrite(new SseMessage(name, data));
    }

    private static async Task Delay(TimeSpan interval, DateTime started, CancellationToken ct)
    {
        var remaining = interval - (DateTime.UtcNow - started);
        if (remaining <= TimeSpan.Zero)
            return;
        try
        {
            await Task.Delay(remaining, ct);
        }
        catch (OperationCanceledException)
        {
            // Shutting down; the loop condition ends the task.
        }
    }
}
