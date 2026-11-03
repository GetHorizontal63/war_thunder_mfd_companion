namespace WtMfd;

public sealed record AppOptions
{
    public int Port { get; init; } = 8112;
    public bool Lan { get; init; }
    public string GameUrl { get; init; } = "http://127.0.0.1:8111";
    public bool Demo { get; init; }
    public bool OpenBrowser { get; init; } = true;
    public int FastHz { get; init; } = 10;
    public bool ShowHelp { get; init; }

    public const string Help = """
        WtMfd - War Thunder MFD server

          --port <n>        Port for the MFD UI (default 8112)
          --lan             Also serve other devices on your network (tablets, phones)
          --game <url>      War Thunder API address (default http://127.0.0.1:8111)
          --rate <hz>       Flight data poll rate, 1-20 (default 10)
          --demo            Run on simulated flight data, no game needed
          --no-browser      Do not open a browser on start
          --help            Show this help
        """;

    public static AppOptions Parse(IReadOnlyList<string> args)
    {
        var options = new AppOptions();
        for (var i = 0; i < args.Count; i++)
        {
            var name = args[i];
            string Value() => ++i < args.Count
                ? args[i]
                : throw new ArgumentException($"{name} needs a value");

            switch (name)
            {
                case "--port": options = options with { Port = ParseInt(name, Value(), 1, 65535) }; break;
                case "--lan": options = options with { Lan = true }; break;
                case "--game": options = options with { GameUrl = Value().TrimEnd('/') }; break;
                case "--rate": options = options with { FastHz = ParseInt(name, Value(), 1, 20) }; break;
                case "--demo": options = options with { Demo = true }; break;
                case "--no-browser": options = options with { OpenBrowser = false }; break;
                case "--help" or "-h": options = options with { ShowHelp = true }; break;
                default: throw new ArgumentException($"Unknown option {name}");
            }
        }
        return options;
    }

    private static int ParseInt(string name, string value, int min, int max) =>
        int.TryParse(value, out var n) && n >= min && n <= max
            ? n
            : throw new ArgumentException($"{name} must be a number from {min} to {max}");
}
