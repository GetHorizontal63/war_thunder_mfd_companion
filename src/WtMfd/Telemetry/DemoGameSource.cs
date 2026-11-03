using System.Reflection;
using System.Text.Json;

namespace WtMfd.Telemetry;

/// <summary>Answers the game's API paths with simulated flight data, so the UI can be used without a match.</summary>
public sealed class DemoGameSource : IGameSource
{
    private static readonly string[] Feed =
    [
        "=DEMO= Alpha (Su-27) shot down Bravo (F-15A)",
        "=DEMO= Charlie (MiG-29) severely damaged Delta (Mirage 2000C-S5)",
        "Echo (F-16A) shot down Foxtrot (J-7E)",
        "=DEMO= Alpha (Su-27) has achieved \"Ace\"",
    ];

    private readonly DateTime _start = DateTime.UtcNow;
    private double T => (DateTime.UtcNow - _start).TotalSeconds;

    public Task<string?> GetTextAsync(string path, CancellationToken ct)
    {
        var route = path.Split('?')[0];
        string? body = route switch
        {
            "state" => Json(State()),
            "indicators" => Json(Indicators()),
            "map_info.json" => Json(MapInfo()),
            "map_obj.json" => Json(MapObjects()),
            "mission.json" => Json(new
            {
                objectives = new[] { new { primary = true, status = "in_progress", text = "Destroy the enemy ground targets" } },
                status = "running",
            }),
            "hudmsg" => Hud(path),
            "gamechat" => "[]",
            _ => null,
        };
        return Task.FromResult(body);
    }

    public Task<GameImage?> GetImageAsync(string path, CancellationToken ct)
    {
        using var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("wwwroot/demo-map.svg")!;
        using var bytes = new MemoryStream();
        stream.CopyTo(bytes);
        return Task.FromResult<GameImage?>(new GameImage(bytes.ToArray(), "image/svg+xml"));
    }

    private static string Json<T>(T value) => JsonSerializer.Serialize(value);

    private Dictionary<string, object> State() => new()
    {
        ["valid"] = true,
        ["aileron, %"] = 0, ["elevator, %"] = 0, ["rudder, %"] = 0,
        ["flaps, %"] = 0, ["gear, %"] = 0, ["airbrake, %"] = 0,
        ["H, m"] = 3200 + Math.Sin(T / 9) * 400,
        ["TAS, km/h"] = 980 + Math.Sin(T / 5) * 90,
        ["IAS, km/h"] = 820 + Math.Sin(T / 5) * 90,
        ["M"] = 0.84 + Math.Sin(T / 5) * 0.07,
        ["AoA, deg"] = 4 + Math.Sin(T / 3) * 3,
        ["AoS, deg"] = Math.Sin(T / 2),
        ["Ny"] = 1.4 + Math.Sin(T / 3) * 1.2,
        ["Vy, m/s"] = Math.Sin(T / 9) * 40,
        ["Wx, deg/s"] = Math.Cos(T / 7) * 20,
        ["Mfuel, kg"] = Math.Max(0, 6200 - T * 6),
        ["Mfuel0, kg"] = 9400,
        ["throttle 1, %"] = 92, ["RPM 1"] = 8800, ["oil temp 1, C"] = 95,
        ["thrust 1, kgs"] = 11800, ["efficiency 1, %"] = 88, ["power 1, hp"] = 0,
        ["throttle 2, %"] = 92, ["RPM 2"] = 8750, ["oil temp 2, C"] = 96,
        ["thrust 2, kgs"] = 11750, ["efficiency 2, %"] = 88, ["power 2, hp"] = 0,
    };

    private Dictionary<string, object> Indicators() => new()
    {
        ["valid"] = true, ["army"] = "air", ["type"] = "su_27",
        ["aviahorizon_roll"] = -25 - Math.Sin(T / 7) * 10,
        ["aviahorizon_pitch"] = -Math.Sin(T / 9) * 12,
        ["compass"] = T * 8 % 360,
        ["radio_altitude"] = 2900 + Math.Sin(T / 9) * 400,
        ["throttle"] = 0.92,
        ["ammo_counter1"] = 150,
    };

    private static object MapInfo()
    {
        const int size = 65000;
        const int step = size / 10;
        return new
        {
            valid = true,
            map_generation = 1,
            hud_type = 0,
            map_min = new[] { 0, 0 },
            map_max = new[] { size, size },
            grid_steps = new[] { step, step },
            grid_zero = new[] { 0, size },
            grid_size = new[] { size, size },
        };
    }

    private object[] MapObjects()
    {
        var angle = T / 20;

        object Unit(string type, string icon, string color, double x, double y, double dx = 0, double dy = -1, int blink = 0) =>
            new Dictionary<string, object>
            {
                ["type"] = type, ["icon"] = icon, ["color"] = color, ["color[]"] = Rgb(color),
                ["blink"] = blink, ["x"] = x, ["y"] = y, ["dx"] = dx, ["dy"] = dy,
            };

        object Airfield(string color, double sx, double sy, double ex, double ey) =>
            new Dictionary<string, object>
            {
                ["type"] = "airfield", ["color"] = color, ["color[]"] = Rgb(color), ["blink"] = 0,
                ["sx"] = sx, ["sy"] = sy, ["ex"] = ex, ["ey"] = ey,
            };

        return
        [
            Airfield("#174DFF", 0.12, 0.82, 0.24, 0.78),
            Airfield("#fa0C00", 0.76, 0.16, 0.88, 0.12),
            Unit("respawn_base_fighter", "respawn_base_fighter", "#174DFF", 0.2, 0.86),
            Unit("respawn_base_fighter", "respawn_base_fighter", "#fa0C00", 0.82, 0.14),
            Unit("bombing_point", "bombing_point", "#fa0C00", 0.62, 0.34),
            Unit("bombing_point", "bombing_point", "#fa0C00", 0.7, 0.42, blink: 1),
            Unit("defending_point", "defending_point", "#174DFF", 0.36, 0.62),
            Unit("aircraft", "Fighter", "#174DFF", 0.3, 0.3, 0.7, 0.7),
            Unit("aircraft", "Fighter", "#fa0C00", 0.66, 0.26, -0.6, 0.8),
            Unit("aircraft", "Assault", "#fa0C00", 0.74, 0.3, -0.8, 0.6),
            Unit("aircraft", "Player", "#faC81E",
                0.5 + Math.Cos(angle) * 0.2, 0.55 + Math.Sin(angle) * 0.2, -Math.Sin(angle), Math.Cos(angle)),
        ];
    }

    private string Hud(string path)
    {
        var last = int.Parse(path.Split("lastDmg=")[1]);
        var total = (int)(T / 4) + 1;
        var damage = Enumerable.Range(last + 1, Math.Max(0, total - last))
            .Select(id => new { id, msg = Feed[(id - 1) % Feed.Length], sender = "", enemy = false, mode = "", time = id * 4 });
        return Json(new { events = Array.Empty<object>(), damage });
    }

    private static int[] Rgb(string hex) =>
        [Convert.ToInt32(hex[1..3], 16), Convert.ToInt32(hex[3..5], 16), Convert.ToInt32(hex[5..7], 16)];
}
