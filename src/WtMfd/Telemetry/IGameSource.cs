namespace WtMfd.Telemetry;

public sealed record GameImage(byte[] Bytes, string ContentType);

/// <summary>Anything that can answer the game's API paths. Both methods return null when unreachable.</summary>
public interface IGameSource
{
    Task<string?> GetTextAsync(string path, CancellationToken ct);
    Task<GameImage?> GetImageAsync(string path, CancellationToken ct);
}

public sealed class HttpGameSource(string baseUrl) : IGameSource, IDisposable
{
    private readonly HttpClient _http = new()
    {
        BaseAddress = new Uri(baseUrl),
        Timeout = TimeSpan.FromSeconds(1.5),
    };

    public async Task<string?> GetTextAsync(string path, CancellationToken ct)
    {
        try
        {
            return await _http.GetStringAsync(path, ct);
        }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException)
        {
            return null;
        }
    }

    public async Task<GameImage?> GetImageAsync(string path, CancellationToken ct)
    {
        try
        {
            using var response = await _http.GetAsync(path, ct);
            if (!response.IsSuccessStatusCode)
                return null;
            var type = response.Content.Headers.ContentType?.MediaType ?? "image/png";
            return new GameImage(await response.Content.ReadAsByteArrayAsync(ct), type);
        }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException)
        {
            return null;
        }
    }

    public void Dispose() => _http.Dispose();
}
