using System.Diagnostics;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Reflection;
using Microsoft.AspNetCore.StaticFiles;
using WtMfd;
using WtMfd.Telemetry;

AppOptions options;
try
{
    options = AppOptions.Parse(args);
}
catch (ArgumentException e)
{
    Console.Error.WriteLine(e.Message);
    Console.Error.WriteLine(AppOptions.Help);
    return 2;
}
if (options.ShowHelp)
{
    Console.WriteLine(AppOptions.Help);
    return 0;
}

var builder = WebApplication.CreateSlimBuilder();
builder.Logging.SetMinimumLevel(LogLevel.Warning);
builder.WebHost.ConfigureKestrel(kestrel =>
{
    if (options.Lan)
        kestrel.ListenAnyIP(options.Port);
    else
        kestrel.ListenLocalhost(options.Port);
});

builder.Services.AddSingleton(options);
builder.Services.AddSingleton(new MessageLog());
builder.Services.AddSingleton<IGameSource>(_ => options.Demo
    ? new DemoGameSource()
    : new HttpGameSource(options.GameUrl));
builder.Services.AddSingleton<TelemetryHub>();
builder.Services.AddHostedService(services => services.GetRequiredService<TelemetryHub>());

var app = builder.Build();

app.MapGet("/api/stream", async (HttpContext context, TelemetryHub hub) =>
{
    context.Response.ContentType = "text/event-stream";
    context.Response.Headers.CacheControl = "no-store";

    var (id, reader) = hub.Subscribe();
    try
    {
        await foreach (var message in reader.ReadAllAsync(context.RequestAborted))
        {
            await context.Response.WriteAsync($"event: {message.Event}\ndata: {message.Data}\n\n", context.RequestAborted);
            await context.Response.Body.FlushAsync(context.RequestAborted);
        }
    }
    catch (OperationCanceledException)
    {
        // The screen was closed.
    }
    finally
    {
        hub.Unsubscribe(id);
    }
});

app.MapGet("/api/map.img", async (HttpContext context, TelemetryHub hub) =>
{
    context.Response.Headers.CacheControl = "no-store";
    var image = await hub.GetMapImageAsync(context.RequestAborted);
    return image is null ? Results.NotFound() : Results.File(image.Bytes, image.ContentType);
});

var assembly = Assembly.GetExecutingAssembly();
var contentTypes = new FileExtensionContentTypeProvider();
// Resource names keep the build machine's path separators below the first folder.
var webFiles = assembly.GetManifestResourceNames()
    .Where(name => name.StartsWith("wwwroot/"))
    .ToDictionary(name => name["wwwroot/".Length..].Replace('\\', '/'));
app.MapGet("/{**path}", (string? path) =>
{
    if (!webFiles.TryGetValue(string.IsNullOrEmpty(path) ? "index.html" : path, out var name))
        return Results.NotFound();
    if (!contentTypes.TryGetContentType(name, out var type))
        type = "application/octet-stream";
    return Results.Stream(assembly.GetManifestResourceStream(name)!, type);
});

await app.StartAsync();

var localUrl = $"http://localhost:{options.Port}";
Console.WriteLine($"WT MFD running at {localUrl}");
Console.WriteLine(options.Demo ? "Demo mode: simulated flight data" : $"Reading game data from {options.GameUrl}");
if (options.Lan)
{
    foreach (var address in LanAddresses())
        Console.WriteLine($"On your network:   http://{address}:{options.Port}");
    Console.WriteLine("Allow WtMfd through Windows Firewall if other devices can't connect.");
}
Console.WriteLine("Press Ctrl+C to stop.");

if (options.OpenBrowser)
    Process.Start(new ProcessStartInfo(localUrl) { UseShellExecute = true });

await app.WaitForShutdownAsync();
return 0;

static IEnumerable<IPAddress> LanAddresses() =>
    NetworkInterface.GetAllNetworkInterfaces()
        .Where(n => n.OperationalStatus == OperationalStatus.Up && n.NetworkInterfaceType != NetworkInterfaceType.Loopback)
        .SelectMany(n => n.GetIPProperties().UnicastAddresses)
        .Where(a => a.Address.AddressFamily == AddressFamily.InterNetwork)
        .Select(a => a.Address);
