using System.Security.Cryptography;
using Cevos.Api.Data;
using Microsoft.Extensions.Configuration;
using Xunit;

namespace Cevos.Api.Tests;

public class MfaKeyTests
{
    [Theory]
    [InlineData(null)]
    [InlineData("invalid-base64")]
    [InlineData("AA==")]
    public void MissingOrInvalidEncryptionKeysAreRejected(string? configuredKey)
    {
        var config = new ConfigurationBuilder().AddInMemoryCollection(
            new Dictionary<string, string?> { ["Mfa:EncryptionKey"] = configuredKey }).Build();
        Assert.Throws<InvalidOperationException>(() => new MfaKey(config));
    }

    [Fact]
    public void SecretsAreEncryptedAndBoundToTheUser()
    {
        var config = new ConfigurationBuilder().AddInMemoryCollection(
            new Dictionary<string, string?> { ["Mfa:EncryptionKey"] = Convert.ToBase64String(RandomNumberGenerator.GetBytes(32)) }).Build();
        var key = new MfaKey(config);
        var user = Guid.NewGuid();
        var secret = RandomNumberGenerator.GetBytes(20);
        var encrypted = key.Protect(user, secret);
        Assert.NotEqual(secret, encrypted);
        Assert.Equal(secret, key.Unprotect(user, encrypted));
        Assert.ThrowsAny<CryptographicException>(() => key.Unprotect(Guid.NewGuid(), encrypted));
        encrypted[^1] ^= 1;
        Assert.ThrowsAny<CryptographicException>(() => key.Unprotect(user, encrypted));
    }
}
