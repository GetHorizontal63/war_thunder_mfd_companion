using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;

namespace WtMfd.Telemetry;

/// <summary>
/// The game's endpoints are hand-formatted and not always valid JSON: map_obj.json is an empty
/// body when there is no map, and numeric fields can print as nan/inf.
/// </summary>
public static partial class GameJson
{
    private static readonly JsonDocumentOptions Options = new()
    {
        AllowTrailingCommas = true,
        CommentHandling = JsonCommentHandling.Skip,
    };

    public static JsonNode? Parse(string? text)
    {
        if (string.IsNullOrWhiteSpace(text))
            return null;

        return TryParse(text) ?? TryParse(NonFiniteNumber().Replace(text, ": null"));
    }

    private static JsonNode? TryParse(string text)
    {
        try
        {
            var node = JsonNode.Parse(text, documentOptions: Options);
            // JsonObject defers its duplicate-key check to first access; force it here.
            _ = (node as JsonObject)?.Count;
            return node;
        }
        catch (Exception e) when (e is JsonException or ArgumentException or InvalidOperationException)
        {
            return null;
        }
    }

    [GeneratedRegex(@":\s*-?(?:nan|inf)[^\s,}]*", RegexOptions.IgnoreCase)]
    private static partial Regex NonFiniteNumber();
}
