using System.Text.Json.Nodes;

namespace WtMfd.Telemetry;

/// <summary>Tracks read cursors for the incremental feeds and keeps recent history for new clients.</summary>
public sealed class MessageLog(int capacity = 300)
{
    // Player events are sent twice; the second copy is an unlocalised key such as
    // "Name td! kd?NET_PLAYER_DISCONNECT_FROM_GAME".
    private const string RawLocalisationMarker = "td! kd?";

    private readonly Queue<JsonObject> _history = new();
    private readonly object _gate = new();

    public int LastEvent { get; private set; }
    public int LastDamage { get; private set; }
    public int LastChat { get; private set; }

    /// <summary>Forgets everything so the next poll reads the feeds from the start.</summary>
    public void Reset()
    {
        lock (_gate)
        {
            _history.Clear();
            LastEvent = LastDamage = LastChat = 0;
        }
    }

    public IReadOnlyList<JsonObject> Accept(string kind, JsonArray? items)
    {
        if (items is null)
            return [];

        var accepted = new List<JsonObject>();
        lock (_gate)
        {
            foreach (var item in items.OfType<JsonObject>())
            {
                var id = item["id"]?.GetValue<int>() ?? 0;
                Advance(kind, id);

                if (item["msg"]?.GetValue<string>().Contains(RawLocalisationMarker) == true)
                    continue;

                var entry = (JsonObject)item.DeepClone();
                entry["kind"] = kind;
                accepted.Add(entry);
                _history.Enqueue(entry);
                if (_history.Count > capacity)
                    _history.Dequeue();
            }
        }
        return accepted;
    }

    public JsonArray Snapshot()
    {
        lock (_gate)
            return new JsonArray(_history.Select(e => e.DeepClone()).ToArray());
    }

    private void Advance(string kind, int id)
    {
        switch (kind)
        {
            case "event": LastEvent = Math.Max(LastEvent, id); break;
            case "damage": LastDamage = Math.Max(LastDamage, id); break;
            case "chat": LastChat = Math.Max(LastChat, id); break;
        }
    }
}
