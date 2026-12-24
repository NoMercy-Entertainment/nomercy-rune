// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

// Runs the example and test pages for real, in memory, and saves what the server sends.
// The JSON files it writes are the reference answers: reference/answers/*.json

using System.Security.Claims;
using System.Text;
using System.Text.Encodings.Web;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
using NoMercy.Rune;
using NoMercy.Rune.Engine;
using Rune.Examples.Shop;

// Two ways to run:
//   <contract folder>   in memory: calls every example address and saves the answers
//   --serve             a real server with Swagger on http://127.0.0.1:5510
bool serve = args.Contains("--serve");
string output = args.FirstOrDefault(argument => !argument.StartsWith("--")) ?? "contract";
Directory.CreateDirectory(output);

WebApplicationBuilder builder = WebApplication.CreateBuilder();
if (serve)
    builder.WebHost.UseUrls("http://127.0.0.1:5510");
else
    builder.WebHost.UseTestServer();

// Swashbuckle 10.1.7 stops with "The QUERY HTTP method is not supported". So QUERY is left out of the description.
builder.Services.AddSwaggerGen(swagger =>
{
    swagger.DocumentFilter<VersionOne>();
    swagger.DocInclusionPredicate((_, api) => api.HttpMethod != "QUERY");
});
builder.Services.AddSwaggerGenNewtonsoftSupport();
builder.Logging.SetMinimumLevel(LogLevel.Warning);

builder
    .Services.AddControllers()
    .AddNewtonsoftJson(json => json.SerializerSettings.NullValueHandling = NullValueHandling.Ignore)
    .AddRune();

// What a host gives the engine: a route version, a signed-in user, permissions and a socket.
builder.Services.Configure<RouteOptions>(routes =>
    routes.ConstraintMap["apiVersion"] = typeof(AnyVersion)
);
builder
    .Services.AddAuthentication("Test")
    .AddScheme<AuthenticationSchemeOptions, TestAuth>("Test", configureOptions: null);
builder.Services.AddSingleton<IAccountPermissions, TestPermissions>();
builder.Services.AddSingleton<RecordingPublisher>();
builder.Services.AddSingleton<IChangePublisher>(services =>
    services.GetRequiredService<RecordingPublisher>()
);
builder.Services.AddSingleton<ShopStore>();
builder.Services.AddAuthorization(auth =>
    auth.AddPolicy("Moderator", policy => policy.RequireRole("Moderator"))
);

// Another origin may call the API, also with QUERY. A host app needs the same line for QUERY.
builder.Services.AddCors(cors =>
    cors.AddDefaultPolicy(policy =>
        policy
            .AllowAnyOrigin()
            .AllowAnyHeader()
            .WithMethods("GET", "POST", "PUT", "PATCH", "DELETE", "QUERY")
    )
);

WebApplication app = builder.Build();
app.UseCors();

// A saved answer is the same on every run: the trace id of a request is fixed here (a real host makes it per request).
app.Use(
    (http, next) =>
    {
        http.TraceIdentifier = "rune-dev-trace";
        return next();
    }
);
app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();
app.UseSwagger();
app.UseSwaggerUI(ui =>
{
    ui.RoutePrefix = string.Empty;
    ui.DocumentTitle = "Rune dev server";
    ui.SwaggerEndpoint("/swagger/v1/swagger.json", "Rune dev server");
    ui.EnableTryItOutByDefault();
});

if (serve)
{
    await app.RunAsync();
    return;
}

await app.StartAsync();

HttpClient http = app.GetTestClient();

async Task Save(
    string file,
    HttpMethod method,
    string path,
    string? device = null,
    string? body = null,
    bool moderator = false,
    string? language = null
)
{
    HttpRequestMessage request = new(method, path);
    if (language is not null)
        request.Headers.Add("Accept-Language", language);
    if (moderator)
        request.Headers.Add("X-Test-Moderator", "1");
    if (device is not null)
        request.Headers.Add("Rune-Device", device);
    if (body is not null)
        request.Content = new StringContent(body, Encoding.UTF8, "application/json");

    HttpResponseMessage response = await http.SendAsync(request);
    string text = await response.Content.ReadAsStringAsync();
    // Always "\n": a saved answer has the same bytes on Windows and on Linux.
    // No body (a 204) is saved as null: every answer file stays JSON.
    string pretty = (text.Length > 0) switch
    {
        true => JToken.Parse(text).ToString(Formatting.Indented).ReplaceLineEndings("\n"),
        false => "null",
    };

    await File.WriteAllTextAsync(Path.Combine(output, file), pretty + "\n");
    Console.WriteLine(
        $"{(int)response.StatusCode} {method.Method} {path}{(device switch { null => "", _ => $"  [{device}]" })} -> {file} ({pretty.Length} chars)"
    );
}

// The navigation checks who may open a page. Harness page, moderators only.
Directory.CreateDirectory(Path.Combine(output, "probe"));
await Save("probe/probe.user.json", HttpMethod.Get, "/api/v1/probe");
await Save(
    file: "probe/probe.moderator.json",
    method: HttpMethod.Get,
    path: "/api/v1/probe",
    moderator: true
);

// Errors as a host sends them: a problem with a type and an extension, a validation problem, and one that is no problem.
await Save(
    file: "host.conflict.json",
    method: HttpMethod.Post,
    path: "/api/v1/host/conflict",
    body: """{"name":"Road trip"}"""
);
await Save(
    file: "host.validation.json",
    method: HttpMethod.Post,
    path: "/api/v1/host/validation",
    body: """{"name":" "}"""
);
await Save(
    file: "host.not-a-problem.json",
    method: HttpMethod.Post,
    path: "/api/v1/host/not-a-problem",
    body: """{"name":"Road trip"}"""
);

// The texts of the host, per language. The app asks once and fills every text itself.
await Save(
    file: "translations.nl.json",
    method: HttpMethod.Get,
    path: "/api/v1/translations",
    language: "nl-NL"
);
await Save("translations.en.json", HttpMethod.Get, "/api/v1/translations");

// The abilities of every component, on plain test components: the page, and each slot asked alone.
await Save("abilities.json", HttpMethod.Get, "/api/v1/abilities");
foreach (string slot in new[] { "interactions", "accessibility", "focus", "fields", "actions" })
    await Save($"abilities.{slot}.json", HttpMethod.Get, $"/api/v1/abilities/{slot}");

// The example shop: every ability on pages that any project could write.
const string tv = "screen=tv; input=dpad";
await Save("shop.json", HttpMethod.Get, "/api/v1/shop");
await Save(file: "shop.tv.json", method: HttpMethod.Get, path: "/api/v1/shop", device: tv);
await Save("shop.featured.json", HttpMethod.Get, "/api/v1/shop/featured");
await Save("shop.departments.json", HttpMethod.Get, "/api/v1/shop/departments");
await Save("shop.recent.before.json", HttpMethod.Get, "/api/v1/shop/recent");

// One thing changes: a like. Each component that shows it is asked again, alone.
await Save(
    file: "shop.like.answer.json",
    method: HttpMethod.Post,
    path: "/api/v1/products/2/like",
    body: """{"value":true}"""
);
await Save("shop.recent.after-like.json", HttpMethod.Get, "/api/v1/shop/recent");
await Save("shop.recent.only.json", HttpMethod.Get, "/api/v1/shop/recent?only=product%2F2");
await Save("shop.recent.only.none.json", HttpMethod.Get, "/api/v1/shop/recent?only=product%2F9");
await Save(
    file: "shop.unlike.answer.json",
    method: HttpMethod.Post,
    path: "/api/v1/products/2/like",
    body: """{"value":false}"""
);

// A tile leaves the recently viewed row; the last one empties it.
await Save(
    file: "shop.recent-remove.answer.json",
    method: HttpMethod.Delete,
    path: "/api/v1/shop/viewed",
    body: """{"id":"1"}"""
);
await Save("shop.recent.after.json", HttpMethod.Get, "/api/v1/shop/recent");
await Save(
    file: "shop.recent-remove.last.answer.json",
    method: HttpMethod.Delete,
    path: "/api/v1/shop/viewed",
    body: """{"id":"2"}"""
);
await Save("shop.recent.empty.json", HttpMethod.Get, "/api/v1/shop/recent");

// The sale ends: the featured slot has nothing to show.
app.Services.GetRequiredService<ShopStore>().EndSale();
await Save("shop.featured.none.json", HttpMethod.Get, "/api/v1/shop/featured");

// A product, its wishlist toggle, and the cart.
await Save("shop.product.json", HttpMethod.Get, "/api/v1/products/2");
await Save("shop.wishlist-add.answer.json", HttpMethod.Post, "/api/v1/wishlist/2");
await Save("shop.wishlist.json", HttpMethod.Get, "/api/v1/shop/wishlist");
await Save("shop.wishlist-remove.answer.json", HttpMethod.Delete, "/api/v1/wishlist/2");
await Save("shop.cart.json", HttpMethod.Get, "/api/v1/cart");
await Save("shop.cart-remove.answer.json", HttpMethod.Delete, "/api/v1/cart/4");

// A long row in parts: 30 products, 24 per part.
await Save("shop.department.json", HttpMethod.Get, "/api/v1/departments/garden");
await Save(
    "shop.department.Products.next.json",
    HttpMethod.Get,
    "/api/v1/departments/garden/Products?after=24"
);

// A form and its write: first no name, then a good one.
await Save("shop.lists.new.json", HttpMethod.Get, "/api/v1/lists/new");
await Save(
    file: "shop.lists.create.empty-name.answer.json",
    method: HttpMethod.Post,
    path: "/api/v1/lists",
    body: """{"name":" "}"""
);
await Save(
    file: "shop.lists.create.answer.json",
    method: HttpMethod.Post,
    path: "/api/v1/lists",
    body: """{"name":"Weekend"}"""
);

// What the engine must refuse. One that is not refused stops the run with an error.
List<(bool Ok, string Line)> refusals =
[
    .. Rune.Tests.Refusals.Run(),
    .. Rune.Tests.ProblemChecks.Run(),
];
foreach ((bool _, string line) in refusals)
    Console.WriteLine("check: " + line);
if (refusals.Any(refusal => !refusal.Ok))
    Environment.Exit(1);

await Save("openapi.json", HttpMethod.Get, "/swagger/v1/swagger.json");

// The contract as one file, made from the C# types. The Kotlin and TypeScript libraries are made from it.
await File.WriteAllTextAsync(
    Path.Combine(output, "rune-contract.json"),
    ContractManifest.Write(typeof(ShopStore).Assembly).ReplaceLineEndings("\n") + "\n"
);

RecordingPublisher publisher = app.Services.GetRequiredService<RecordingPublisher>();
Console.WriteLine("sent over the socket:");
foreach (string sent in publisher.Sent)
    Console.WriteLine("  " + sent);

await app.StopAsync();

// Swagger: /api/v{version}/home becomes /api/v1/home, so no version has to be typed.
internal sealed class VersionOne : Swashbuckle.AspNetCore.SwaggerGen.IDocumentFilter
{
    public void Apply(
        Microsoft.OpenApi.OpenApiDocument document,
        Swashbuckle.AspNetCore.SwaggerGen.DocumentFilterContext context
    )
    {
        Microsoft.OpenApi.OpenApiPaths paths = [];

        foreach ((string path, Microsoft.OpenApi.IOpenApiPathItem item) in document.Paths)
        {
            if (item.Operations is null)
                continue;

            foreach (Microsoft.OpenApi.OpenApiOperation operation in item.Operations.Values)
            {
                Microsoft.OpenApi.IOpenApiParameter? version = operation.Parameters?.FirstOrDefault(
                    parameter => parameter.Name == "version"
                );
                if (version is not null)
                    operation.Parameters!.Remove(version);
            }

            paths.Add(path.Replace("v{version}", "v1"), item);
        }

        document.Paths = paths;
    }
}

internal sealed class AnyVersion : IRouteConstraint
{
    public bool Match(
        HttpContext? http,
        IRouter? route,
        string key,
        RouteValueDictionary values,
        RouteDirection direction
    ) => true;
}

internal sealed class TestAuth(
    IOptionsMonitor<AuthenticationSchemeOptions> options,
    ILoggerFactory logger,
    UrlEncoder encoder
) : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
{
    protected override Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        ClaimsIdentity identity = new(
            [new(ClaimTypes.NameIdentifier, "6aa35c70-7136-44f3-baba-e1d464433426")],
            "Test"
        );
        if (Request.Headers.ContainsKey("X-Test-Moderator"))
            identity.AddClaim(new(ClaimTypes.Role, "Moderator"));
        return Task.FromResult(AuthenticateResult.Success(new(new(identity), "Test")));
    }
}

internal sealed class TestPermissions : IAccountPermissions
{
    public IReadOnlySet<string> For(ClaimsPrincipal user)
    {
        HashSet<string> permissions = ["customer"];
        if (user.IsInRole("Moderator"))
            permissions.Add("moderator");

        return permissions;
    }
}

internal sealed class RecordingPublisher : IChangePublisher
{
    public List<string> Sent { get; } = [];

    public Task ToUser(string userId, Change change)
    {
        Sent.Add("to this user's devices: " + RuneJson.Write(change));
        return Task.CompletedTask;
    }

    public Task ToEveryone(Change change)
    {
        Sent.Add("to every client:        " + RuneJson.Write(change));
        return Task.CompletedTask;
    }
}
