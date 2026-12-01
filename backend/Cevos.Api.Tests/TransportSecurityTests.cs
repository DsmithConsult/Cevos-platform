using System.Net;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Configuration;
using Xunit;

namespace Cevos.Api.Tests;

public class TransportSecurityTests
{
    [Fact]
    public async Task ProductionAcceptsHttpsOnlyFromTrustedProxyAndAddsHsts()
    {
        using var factory = new ProductionFactory();
        var trusted = await factory.Server.SendAsync(context =>
        {
            context.Connection.RemoteIpAddress = IPAddress.Parse("192.0.2.10");
            context.Request.Host = new HostString("cevos.example");
            context.Request.Path = "/health";
            context.Request.Headers["X-Forwarded-Proto"] = "https";
            context.Request.Headers["X-Forwarded-For"] = "203.0.113.8";
        });
        Assert.Equal(StatusCodes.Status200OK, trusted.Response.StatusCode);
        Assert.Contains("max-age=", trusted.Response.Headers.StrictTransportSecurity.ToString());
        Assert.Equal(IPAddress.Parse("192.0.2.10"), trusted.Connection.RemoteIpAddress);

        var spoofed = await factory.Server.SendAsync(context =>
        {
            context.Connection.RemoteIpAddress = IPAddress.Parse("192.0.2.11");
            context.Request.Host = new HostString("cevos.example");
            context.Request.Path = "/health";
            context.Request.Headers["X-Forwarded-Proto"] = "https";
        });
        Assert.Equal(StatusCodes.Status400BadRequest, spoofed.Response.StatusCode);
        Assert.False(spoofed.Response.Headers.ContainsKey("Strict-Transport-Security"));

        var plaintext = await factory.Server.SendAsync(context =>
        {
            context.Connection.RemoteIpAddress = IPAddress.Parse("192.0.2.10");
            context.Request.Host = new HostString("cevos.example");
            context.Request.Path = "/health";
        });
        Assert.Equal(StatusCodes.Status400BadRequest, plaintext.Response.StatusCode);
        Assert.False(plaintext.Response.Headers.ContainsKey("Location"));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("not-an-ip")]
    public void ProductionRequiresValidTrustedProxies(string? proxyIp)
    {
        using var factory = new ProductionFactory(proxyIp);
        var exception = Assert.Throws<InvalidOperationException>(() => factory.CreateClient());
        Assert.Contains("ReverseProxy:KnownProxies", exception.Message);
    }

    private sealed class ProductionFactory(string? proxyIp = "192.0.2.10") : SecurityTestHost
    {
        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            base.ConfigureWebHost(builder);
            builder.UseEnvironment("Production");
            if (proxyIp is not null)
                builder.ConfigureAppConfiguration((_, configuration) => configuration.AddInMemoryCollection(
                    new Dictionary<string, string?> { ["ReverseProxy:KnownProxies:0"] = proxyIp }));
        }
    }
}
