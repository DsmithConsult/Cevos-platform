using Cevos.Api.Data;
using Cevos.Api.Endpoints;
using Cevos.Api.Models;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using System.Net;
using System.Security.Claims;
using System.Text;
using System.Threading.RateLimiting;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddEndpointsApiExplorer();
builder.Services.AddOpenApi();
builder.Services.AddSingleton<CatalogDataStore>();
builder.Services.AddSingleton<CatalogDatabaseStore>();
builder.Services.AddSingleton<IProjectRepository, PostgreSqlProjectRepository>();
builder.Services.AddSingleton<MfaKey>();
builder.Services.AddScoped<MfaService>();
builder.Services.AddDbContext<IdentityDatabase>(options =>
    options.UseNpgsql(builder.Configuration.GetConnectionString("DefaultConnection")));
builder.Services.AddIdentityCore<IdentityUser<Guid>>(options =>
{
    options.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(15);
    options.Lockout.MaxFailedAccessAttempts = 5;
    options.Lockout.AllowedForNewUsers = true;
})
    .AddRoles<IdentityRole<Guid>>()
    .AddEntityFrameworkStores<IdentityDatabase>()
    .AddSignInManager();
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer();
builder.Services.AddOptions<JwtBearerOptions>(JwtBearerDefaults.AuthenticationScheme)
    .Configure<IConfiguration>((options, configuration) =>
{
    var signingKey = configuration["Jwt:SigningKey"];
    var issuer = configuration["Jwt:Issuer"];
    var audience = configuration["Jwt:Audience"];
    if (string.IsNullOrWhiteSpace(signingKey) || Encoding.UTF8.GetByteCount(signingKey) < 32
        || string.IsNullOrWhiteSpace(issuer) || string.IsNullOrWhiteSpace(audience))
        throw new InvalidOperationException("Jwt:SigningKey (at least 32 bytes), Jwt:Issuer, and Jwt:Audience must be configured.");
    options.TokenValidationParameters = new TokenValidationParameters
    {
        ValidateIssuer = true, ValidIssuer = issuer,
        ValidateAudience = true, ValidAudience = audience,
        ValidateLifetime = true, ClockSkew = TimeSpan.Zero,
        ValidateIssuerSigningKey = true,
        IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(signingKey)),
        ValidAlgorithms = [SecurityAlgorithms.HmacSha256]
    };
    options.Events = new JwtBearerEvents
    {
        OnTokenValidated = async context =>
        {
            var users = context.HttpContext.RequestServices.GetRequiredService<UserManager<IdentityUser<Guid>>>();
            var user = await users.GetUserAsync(context.Principal!);
            if (user is null || user.SecurityStamp != context.Principal!.FindFirstValue("security_stamp")
                || await users.IsLockedOutAsync(user))
            {
                context.Fail("User is no longer authorized.");
                return;
            }
            var identity = (ClaimsIdentity)context.Principal!.Identity!;
            foreach (var claim in identity.FindAll(ClaimTypes.Role).ToArray()) identity.RemoveClaim(claim);
            var roles = await users.GetRolesAsync(user);
            if ((MfaService.Required(roles) || user.TwoFactorEnabled)
                && (!user.TwoFactorEnabled || context.Principal.FindFirstValue("mfa_verified") != "true"))
            {
                context.Fail("MFA is required.");
                return;
            }
            foreach (var role in roles) identity.AddClaim(new Claim(ClaimTypes.Role, role));
        }
    };
}).ValidateOnStart();
builder.Services.AddAuthorization();
builder.Services.AddRateLimiter(options => options.AddPolicy("login", context =>
    RateLimitPartition.GetFixedWindowLimiter(context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = 10, Window = TimeSpan.FromMinutes(1), QueueLimit = 0, AutoReplenishment = true
        })));

builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
    {
        var origins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
        if (origins.Any(origin => origin == "*"))
            throw new InvalidOperationException("CORS origins must be explicit.");
        if (origins.Length > 0) policy.WithOrigins(origins).AllowAnyHeader().AllowAnyMethod();
    });
});

if (!builder.Environment.IsDevelopment())
{
    builder.Services.AddOptions<ForwardedHeadersOptions>().Configure<IConfiguration>((options, configuration) =>
    {
        var configuredProxies = configuration.GetSection("ReverseProxy:KnownProxies").Get<string[]>() ?? [];
        if (configuredProxies.Length == 0)
            throw new InvalidOperationException("Configure at least one trusted ReverseProxy:KnownProxies IP address.");
        options.ForwardedHeaders = ForwardedHeaders.XForwardedProto;
        options.KnownNetworks.Clear();
        options.KnownProxies.Clear();
        foreach (var address in configuredProxies)
            options.KnownProxies.Add(IPAddress.TryParse(address, out var parsed)
                ? parsed
                : throw new InvalidOperationException("Each ReverseProxy:KnownProxies entry must be an IP address."));
    }).ValidateOnStart();
}

var app = builder.Build();

if (args.Contains("--bootstrap-admin"))
{
    await IdentityEndpoints.BootstrapAsync(app);
    return;
}
_ = app.Services.GetRequiredService<MfaKey>();
if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}
else
{
    app.UseForwardedHeaders();
    app.Use(async (context, next) =>
    {
        if (!context.Request.IsHttps)
        {
            context.Response.StatusCode = StatusCodes.Status400BadRequest;
            await context.Response.WriteAsync("HTTPS is required.");
            return;
        }
        await next(context);
    });
    app.UseHsts();
}

app.UseCors();
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();
app.MapGet("/health", () => Results.Ok(new { status = "ok" }));
app.MapIdentityEndpoints();
app.MapProjectEndpoints();

app.MapGet("/api/vehicles", async (CatalogDatabaseStore store, string? search, string? vehicleType, int page = 1, int pageSize = 20) =>
{
    var vehicles = await store.GetVehiclesAsync(search, vehicleType, page, pageSize);
    return Results.Ok(vehicles);
});

app.MapGet("/api/vehicles/{id:int}", async (int id, CatalogDatabaseStore store) =>
{
    var vehicle = await store.GetVehicleByIdAsync(id);
    return vehicle is null ? Results.NotFound() : Results.Ok(vehicle);
});

app.MapGet("/api/vehicles/canonical/{id}", async (string id, CatalogDatabaseStore store) =>
{
    var vehicle = await store.GetVehicleByCanonicalIdAsync(id);
    return vehicle is null ? Results.NotFound() : Results.Ok(vehicle);
});

app.MapGet("/api/batteries", async (CatalogDataStore store) =>
{
    var batteries = await store.GetBatteriesAsync();
    return Results.Ok(batteries);
});

app.MapGet("/api/motors", async (CatalogDataStore store) =>
{
    var motors = await store.GetMotorsAsync();
    return Results.Ok(motors);
});

app.Run();

public partial class Program;
