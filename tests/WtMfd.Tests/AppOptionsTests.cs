namespace WtMfd.Tests;

public class AppOptionsTests
{
    [Fact]
    public void Defaults_stay_on_this_machine()
    {
        var options = AppOptions.Parse([]);
        Assert.False(options.Lan);
        Assert.Equal(8112, options.Port);
        Assert.Equal("http://127.0.0.1:8111", options.GameUrl);
    }

    [Fact]
    public void Flags_are_read()
    {
        var options = AppOptions.Parse(["--lan", "--port", "9000", "--demo", "--no-browser", "--game", "http://10.0.0.2:8111/"]);
        Assert.True(options.Lan);
        Assert.Equal(9000, options.Port);
        Assert.True(options.Demo);
        Assert.False(options.OpenBrowser);
        Assert.Equal("http://10.0.0.2:8111", options.GameUrl);
    }

    [Theory]
    [InlineData("--nope")]
    [InlineData("--port")]
    [InlineData("--port", "0")]
    [InlineData("--rate", "500")]
    [InlineData("--demo", "extra")]
    public void Bad_arguments_are_rejected(params string[] args) =>
        Assert.Throws<ArgumentException>(() => AppOptions.Parse(args));
}
