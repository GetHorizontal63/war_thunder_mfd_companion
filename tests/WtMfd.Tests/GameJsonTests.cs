using WtMfd.Telemetry;

namespace WtMfd.Tests;

public class GameJsonTests
{
    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public void Empty_body_is_null(string? body) => Assert.Null(GameJson.Parse(body));

    [Fact]
    public void Garbage_is_null() => Assert.Null(GameJson.Parse("{not json"));

    [Fact]
    public void Trailing_commas_are_accepted() =>
        Assert.Equal(1, GameJson.Parse("""{"a": 1,}""")!["a"]!.GetValue<int>());

    [Theory]
    [InlineData("nan")]
    [InlineData("-nan")]
    [InlineData("-nan(ind)")]
    [InlineData("inf")]
    [InlineData("-inf")]
    public void Non_finite_numbers_become_null(string value)
    {
        var node = GameJson.Parse($$"""{"valid": true, "aoa": {{value}}, "speed": 2.5}""")!;
        Assert.Null(node["aoa"]);
        Assert.Equal(2.5, node["speed"]!.GetValue<double>());
    }

    [Fact]
    public void Names_in_text_are_not_mistaken_for_non_finite_numbers()
    {
        const string body = """{"msg": "Team: nancy destroyed infantry"}""";
        Assert.Equal("Team: nancy destroyed infantry", GameJson.Parse(body)!["msg"]!.GetValue<string>());
    }

    [Fact]
    public void Duplicate_keys_do_not_throw() => Assert.Null(GameJson.Parse("""{"a": 1, "a": 2}"""));
}
