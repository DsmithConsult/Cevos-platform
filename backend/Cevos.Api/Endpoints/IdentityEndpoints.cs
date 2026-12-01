using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Cevos.Api.Data;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;

namespace Cevos.Api.Endpoints;

public static class IdentityEndpoints
{
    public static readonly string[] Roles = ["Administrator", "Engineer", "Installer", "FleetCustomer", "Viewer"];

    public sealed record LoginRequest(string UserName, string Password);
    public sealed record CreateUserRequest(string UserName, string Password, string Role);
    public sealed record MfaRequest(string ChallengeToken, string Code);

    public static IEndpointRouteBuilder MapIdentityEndpoints(this IEndpointRouteBuilder endpoints)
    {
        endpoints.MapPost("/api/auth/login", async (
            LoginRequest request, SignInManager<IdentityUser<Guid>> signIn,
            UserManager<IdentityUser<Guid>> users, IConfiguration configuration, HttpContext httpContext,
            MfaService mfa) =>
        {
            httpContext.Response.Headers.CacheControl = "no-store";
            if (string.IsNullOrWhiteSpace(request.UserName) || string.IsNullOrEmpty(request.Password))
                return Results.Unauthorized();
            var user = await users.FindByNameAsync(request.UserName);
            if (user is null) return Results.Unauthorized();
            var result = await signIn.CheckPasswordSignInAsync(user, request.Password, lockoutOnFailure: true);
            if (!result.Succeeded) return Results.Unauthorized();

            var roles = await users.GetRolesAsync(user);
            if (MfaService.Required(roles) || user.TwoFactorEnabled)
            {
                var challenge = await mfa.StartAsync(user, httpContext.Connection.RemoteIpAddress?.ToString());
                return challenge is null ? Results.Unauthorized() : Results.Ok(challenge);
            }
            return Results.Ok(CreateSession(user, roles, configuration, false, null));
        }).RequireRateLimiting("login");

        endpoints.MapPost("/api/auth/mfa/complete", async (
            MfaRequest request, MfaService mfa, IConfiguration configuration, HttpContext httpContext) =>
        {
            httpContext.Response.Headers.CacheControl = "no-store";
            if (string.IsNullOrEmpty(request.ChallengeToken) || string.IsNullOrEmpty(request.Code))
                return Results.Unauthorized();
            var completed = await mfa.CompleteAsync(request.ChallengeToken, request.Code,
                httpContext.Connection.RemoteIpAddress?.ToString());
            return completed is null
                ? Results.Unauthorized()
                : Results.Ok(CreateSession(completed.User, completed.Roles, configuration, true, completed.RecoveryCodes));
        }).RequireRateLimiting("login");

        endpoints.MapPost("/api/auth/mfa/recover", async (
            MfaRequest request, MfaService mfa, HttpContext httpContext) =>
        {
            httpContext.Response.Headers.CacheControl = "no-store";
            if (string.IsNullOrEmpty(request.ChallengeToken) || string.IsNullOrEmpty(request.Code))
                return Results.Unauthorized();
            var challenge = await mfa.RecoverAsync(request.ChallengeToken, request.Code,
                httpContext.Connection.RemoteIpAddress?.ToString());
            return challenge is null ? Results.Unauthorized() : Results.Ok(challenge);
        }).RequireRateLimiting("login");

        endpoints.MapPost("/api/admin/users", async (
            CreateUserRequest request, UserManager<IdentityUser<Guid>> users, IdentityDatabase database,
            ClaimsPrincipal actor, HttpContext httpContext) =>
        {
            if (string.IsNullOrWhiteSpace(request.UserName) || string.IsNullOrEmpty(request.Password)
                || !Roles.Contains(request.Role))
                return Results.BadRequest(new { error = "Username, password and a supported role are required." });
            await using var transaction = await database.Database.BeginTransactionAsync();
            var user = new IdentityUser<Guid> { UserName = request.UserName.Trim(), LockoutEnabled = true };
            var created = await users.CreateAsync(user, request.Password);
            if (!created.Succeeded) return Results.BadRequest(new { errors = created.Errors.Select(e => e.Description) });
            var assigned = await users.AddToRoleAsync(user, request.Role);
            if (!assigned.Succeeded) return Results.BadRequest(new { errors = assigned.Errors.Select(e => e.Description) });
            var actorId = Guid.Parse(actor.FindFirstValue(ClaimTypes.NameIdentifier)!);
            var address = httpContext.Connection.RemoteIpAddress?.ToString();
            await database.Database.ExecuteSqlInterpolatedAsync($"""
                INSERT INTO security_audit_events (actor_user_id, target_user_id, action, assigned_role, source_address)
                VALUES ({actorId}, {user.Id}, 'user_provisioned', {request.Role}, {address});
                """);
            await transaction.CommitAsync();
            return Results.Created($"/api/admin/users/{user.Id}", new { id = user.Id, user.UserName, role = request.Role });
        }).RequireAuthorization(policy => policy.RequireRole("Administrator"));
        return endpoints;
    }

    private static object CreateSession(
        IdentityUser<Guid> user, IList<string> roles, IConfiguration configuration, bool mfa, string[]? recoveryCodes)
    {
        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub, user.Id.ToString()),
            new("security_stamp", user.SecurityStamp ?? string.Empty)
        };
        if (mfa) claims.Add(new Claim("mfa_verified", "true"));
        claims.AddRange(roles.Select(role => new Claim(ClaimTypes.Role, role)));
        var expires = DateTime.UtcNow.AddMinutes(15);
        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(configuration["Jwt:SigningKey"]!));
        var jwt = new JwtSecurityToken(
            configuration["Jwt:Issuer"], configuration["Jwt:Audience"], claims,
            expires: expires, signingCredentials: new SigningCredentials(key, SecurityAlgorithms.HmacSha256));
        return new { accessToken = new JwtSecurityTokenHandler().WriteToken(jwt), expiresAt = expires, userId = user.Id, roles, recoveryCodes };
    }

    public static async Task BootstrapAsync(WebApplication app)
    {
        var userName = app.Configuration["BootstrapAdmin:UserName"];
        var password = app.Configuration["BootstrapAdmin:Password"];
        if (string.IsNullOrWhiteSpace(userName) || string.IsNullOrEmpty(password))
            throw new InvalidOperationException("Set BootstrapAdmin:UserName and BootstrapAdmin:Password through secure configuration.");
        await using var scope = app.Services.CreateAsyncScope();
        var database = scope.ServiceProvider.GetRequiredService<IdentityDatabase>();
        await using var transaction = await database.Database.BeginTransactionAsync();
        await database.Database.ExecuteSqlRawAsync("SELECT pg_advisory_xact_lock(672318490);");
        var users = scope.ServiceProvider.GetRequiredService<UserManager<IdentityUser<Guid>>>();
        if (await users.Users.AnyAsync())
            throw new InvalidOperationException("Administrator bootstrap is only permitted when no users exist.");
        var user = new IdentityUser<Guid> { UserName = userName.Trim(), LockoutEnabled = true };
        var created = await users.CreateAsync(user, password);
        if (!created.Succeeded)
            throw new InvalidOperationException(string.Join("; ", created.Errors.Select(e => e.Description)));
        var assigned = await users.AddToRoleAsync(user, "Administrator");
        if (!assigned.Succeeded)
            throw new InvalidOperationException(string.Join("; ", assigned.Errors.Select(e => e.Description)));
        await transaction.CommitAsync();
    }
}
