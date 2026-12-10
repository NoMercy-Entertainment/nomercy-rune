// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

// Runs the reference pages for real, in memory, and saves what the server sends.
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
using NoMercy.Api.Services;
using NoMercy.Rune;
using NoMercy.Rune.Engine;
using NoMercy.Data.Repositories;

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

builder.Services
    .AddControllers()
    .AddNewtonsoftJson(json => json.SerializerSettings.NullValueHandling = NullValueHandling.Ignore)
    .AddRune();

// Stand-ins for what the media server already has.
builder.Services.Configure<RouteOptions>(routes => routes.ConstraintMap["apiVersion"] = typeof(AnyVersion));
builder.Services.AddAuthentication("Test").AddScheme<AuthenticationSchemeOptions, TestAuth>("Test", null);
builder.Services.AddAuthorization(auth => auth.AddPolicy("MediaAccess", policy => policy.RequireAuthenticatedUser()));
builder.Services.AddSingleton<IAccountPermissions, TestPermissions>();
builder.Services.AddSingleton<IOldClientDevice, NoMercy.Api.Components.LolomoDevice>();
builder.Services.AddSingleton<RecordingPublisher>();
builder.Services.AddSingleton<IChangePublisher>(services => services.GetRequiredService<RecordingPublisher>());
builder.Services.AddSingleton<HomeRepository>();
builder.Services.AddScoped<HomeService>();
builder.Services.AddScoped<TitleService>();
builder.Services.AddSingleton<NoMercy.Events.IEventBus, NoMercy.Events.EventBus>();
builder.Services.AddSingleton<LibraryRepository>();
builder.Services.AddScoped<LibraryService>();
builder.Services.AddSingleton<PluginRepository>();
builder.Services.AddSingleton<TranslationRepository>();
builder.Services.AddSingleton<MusicRepository>();
builder.Services.AddScoped<MusicService>();
builder.Services.AddSingleton<PluginPageRepository>();
builder.Services.AddScoped<SetupService>();
builder.Services.AddSingleton<NoMercy.Api.Components.DataChanges>();
builder.Services.AddSingleton<Rune.Examples.Shop.ShopStore>();
builder.Services.AddAuthorization(auth => auth.AddPolicy("Moderator", policy => policy.RequireRole("Moderator")));

// Another origin may call the API, also with QUERY. The media server needs the same line for QUERY.
builder.Services.AddCors(cors => cors.AddDefaultPolicy(policy =>
    policy.AllowAnyOrigin().AllowAnyHeader().WithMethods("GET", "POST", "PUT", "PATCH", "DELETE", "QUERY")));

WebApplication app = builder.Build();
app.UseCors();
// A saved answer is the same on every run: the trace id of a request is fixed here (a real host makes it per request).
app.Use((http, next) =>
{
    http.TraceIdentifier = "rune-dev-trace";
    return next();
});
app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();
app.Services.GetRequiredService<NoMercy.Api.Components.DataChanges>().Start();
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

async Task Save(string file, HttpMethod method, string path, string? device = null, string? body = null, string? country = null, bool moderator = false, string? language = null)
{
    HttpRequestMessage request = new(method, path);
    if (language is not null)
        request.Headers.Add("Accept-Language", language);
    if (moderator)
        request.Headers.Add("X-Test-Moderator", "1");
    if (country is not null)
        request.Headers.Add("country", country);
    if (device is not null)
        request.Headers.Add("Rune-Device", device);
    if (body is not null)
        request.Content = new StringContent(body, Encoding.UTF8, "application/json");

    HttpResponseMessage response = await http.SendAsync(request);
    string text = await response.Content.ReadAsStringAsync();
    // Always "\n": a saved answer has the same bytes on Windows and on Linux.
    string pretty = text.Length > 0 ? JToken.Parse(text).ToString(Formatting.Indented).ReplaceLineEndings("\n") : "";

    await File.WriteAllTextAsync(Path.Combine(output, file), pretty + "\n");
    HomeRepository repository = app.Services.GetRequiredService<HomeRepository>();
    Console.WriteLine($"{(int)response.StatusCode} {method.Method} {path}{(device is null ? "" : $"  [{device}]")} -> {file} ({pretty.Length} chars)");
    Console.WriteLine($"      queries that ran: {string.Join(", ", repository.Queries)}");
    repository.Queries.Clear();
}

await Save("home.desktop.json", HttpMethod.Get, "/api/v1/home");
await Save("home.tv.json", HttpMethod.Get, "/api/v1/home", device: "screen=tv; input=dpad");
await Save("home.ContinueWatching.before.json", HttpMethod.Get, "/api/v1/home/continue");

// One thing changes: a like. The answer names the thing. A slot that shows it is asked again.
await Save("like.answer.json", HttpMethod.Post, "/api/v1/tv/37136/like", body: """{"value":true}""");
await Save("home.ContinueWatching.after-like.json", HttpMethod.Get, "/api/v1/home/continue");
await Save("unlike.answer.json", HttpMethod.Post, "/api/v1/tv/37136/like", body: """{"value":false}""");
await Save("remove-continue.answer.json", HttpMethod.Delete, "/api/v1/userData/continue", body: """{"id":"17473","type":"movie"}""");
await Save("home.ContinueWatching.after.json", HttpMethod.Get, "/api/v1/home/continue");

// A page with an id in its address.
await Save("tv.37136.json", HttpMethod.Get, "/api/v1/tv/37136");
await Save("tv.37136.Similar.json", HttpMethod.Get, "/api/v1/tv/37136/Similar");
await Save("tv.unknown-id.json", HttpMethod.Get, "/api/v1/tv/999");
await Save("tv.unknown-id.Details.json", HttpMethod.Get, "/api/v1/tv/999/Details");
await Save("tv.unknown-id.Similar.json", HttpMethod.Get, "/api/v1/tv/999/Similar");

// The shell: the media server's part of the frame.
await Save("setup.navigation.desktop.json", HttpMethod.Get, "/api/v1/setup/navigation");
await Save("setup.navigation.tv.json", HttpMethod.Get, "/api/v1/setup/navigation", device: "screen=tv; input=dpad");
await Save("setup.navigation.music.json", HttpMethod.Get, "/api/v1/setup/navigation/music");

// A manager deletes a show. The data tells every client.
await Save("delete-title.answer.json", HttpMethod.Delete, "/api/v1/titles/movie/17473", moderator: true);

// The navigation checks who may open a page. Harness page, moderators only.
Directory.CreateDirectory(Path.Combine(output, "probe"));
await Save("probe/probe.user.json", HttpMethod.Get, "/api/v1/probe");
await Save("probe/probe.moderator.json", HttpMethod.Get, "/api/v1/probe", moderator: true);
await Save("home.after-delete.json", HttpMethod.Get, "/api/v1/home");

// A slot with its own full address.
await Save("libraries.latest.json", HttpMethod.Get, "/api/v1/libraries/latest");
await Save("libraries.latest.tv.json", HttpMethod.Get, "/api/v1/libraries/latest", device: "screen=tv; input=dpad");

// Nothing in, nothing out.
// Its own file: the first removal answer (movie 17473, above) must not be overwritten.
await Save("remove-continue.last.answer.json", HttpMethod.Delete, "/api/v1/userData/continue", body: """{"id":"37136","type":"tv"}""");
await Save("home.ContinueWatching.empty.json", HttpMethod.Get, "/api/v1/home/continue");
await Save("home.Hero.no-title.json", HttpMethod.Get, "/api/v1/home/Hero", country: "ZZ");

// A server with nothing to show yet: the home page says why.
await Save("home.no-libraries.json", HttpMethod.Get, "/api/v1/home", country: "ZN");
await Save("home.no-libraries.manager.json", HttpMethod.Get, "/api/v1/home", country: "ZN", moderator: true);
await Save("home.scanning.json", HttpMethod.Get, "/api/v1/home", country: "ZS");
await Save("home.music-only.json", HttpMethod.Get, "/api/v1/home", country: "ZM");

// The scan finds the first titles. The data says so; the server tells every client "Library changed".
// A client then asks again for each slot that has that rule. These are those requests.
app.Services.GetRequiredService<HomeRepository>().ScanFoundTitles();
await app.Services.GetRequiredService<NoMercy.Events.IEventBus>().PublishAsync(new NoMercy.Events.Media.MediaAddedEvent("tv", "37136"));
await Save("home.scanning.NothingToShow.after-scan.json", HttpMethod.Get, "/api/v1/home/NothingToShow", country: "ZS");
await Save("home.scanning.Hero.after-scan.json", HttpMethod.Get, "/api/v1/home/Hero", country: "ZS");
await Save("home.scanning.Genres.after-scan.json", HttpMethod.Get, "/api/v1/home/Genres", country: "ZS");
await Save("home.scanning.latest.after-scan.json", HttpMethod.Get, "/api/v1/libraries/latest", country: "ZS");

// The API description, as Swagger reads it.
// A long list in parts: 30 titles, 24 per part on a desktop, 12 on a TV. And a library with nothing in it.
await Save("library.movies.json", HttpMethod.Get, "/api/v1/libraries/01HMOVIES");
await Save("library.movies.Titles.next.json", HttpMethod.Get, "/api/v1/libraries/01HMOVIES/Titles?after=9124");
await Save("library.movies.tv.json", HttpMethod.Get, "/api/v1/libraries/01HMOVIES", device: "screen=tv; input=dpad");
await Save("library.empty.json", HttpMethod.Get, "/api/v1/libraries/01HEMPTY");

// The show page with its seasons. The search page: no text yet, hits, no hits.
await Save("tv.37136.Seasons.json", HttpMethod.Get, "/api/v1/tv/37136/Seasons");
await Save("search.no-text.json", HttpMethod.Get, "/api/v1/search");
await Save("search.hits.json", HttpMethod.Query, "/api/v1/search", body: """{"query":"game"}""");
await Save("search.hits.Results.json", HttpMethod.Query, "/api/v1/search/Results", body: """{"query":"game"}""");
await Save("search.no-hits.json", HttpMethod.Query, "/api/v1/search", body: """{"query":"zzqq"}""");

// An album: a list of songs. A click plays a song inside its list.
await Save("album.json", HttpMethod.Get, "/api/v1/music/albums/album-1");
await Save("album.unknown-id.json", HttpMethod.Get, "/api/v1/music/albums/nope");

// A form, and its write: first a wrong value, then a good one.
await Save("playlist.new.json", HttpMethod.Get, "/api/v1/music/playlists/new");
await Save("playlist.create.empty-name.answer.json", HttpMethod.Post, "/api/v1/music/playlists", body: """{"name":" "}""");
await Save("playlist.create.answer.json", HttpMethod.Post, "/api/v1/music/playlists", body: """{"name":"Road trip"}""");

// Errors as a host sends them: a problem with a type and an extension, a validation problem, and one that is no problem.
await Save("host.conflict.json", HttpMethod.Post, "/api/v1/host/conflict", body: """{"name":"Road trip"}""");
await Save("host.validation.json", HttpMethod.Post, "/api/v1/host/validation", body: """{"name":" "}""");
await Save("host.not-a-problem.json", HttpMethod.Post, "/api/v1/host/not-a-problem", body: """{"name":"Road trip"}""");

// A page that a plugin gives, and one slot of it.
await Save("plugin.radiostation.stations.json", HttpMethod.Get, "/api/v1/plugins/01K0000000000000000000RD01/stations");
await Save("plugin.radiostation.stations.Stations.json", HttpMethod.Get, "/api/v1/plugins/01K0000000000000000000RD01/stations/Stations");
await Save("plugin.radiostation.stations.manager.json", HttpMethod.Get, "/api/v1/plugins/01K0000000000000000000RD01/stations", moderator: true);
await Save("plugin.unknown.json", HttpMethod.Get, "/api/v1/plugins/nope/stations");

// The texts of the server, per language. The app asks once and fills every text itself.
await Save("setup.translations.nl.json", HttpMethod.Get, "/api/v1/setup/translations", language: "nl-NL");
await Save("setup.translations.en.json", HttpMethod.Get, "/api/v1/setup/translations");

// The abilities of every component, on plain test components: the page, and each slot asked alone.
await Save("abilities.json", HttpMethod.Get, "/api/v1/abilities");
foreach (string slot in new[] { "interactions", "accessibility", "focus", "fields", "actions" })
    await Save($"abilities.{slot}.json", HttpMethod.Get, $"/api/v1/abilities/{slot}");

// The example shop: every ability on pages that any project could write.
const string tv = "screen=tv; input=dpad";
await Save("shop.json", HttpMethod.Get, "/api/v1/shop");
await Save("shop.tv.json", HttpMethod.Get, "/api/v1/shop", device: tv);
await Save("shop.featured.json", HttpMethod.Get, "/api/v1/shop/featured");
await Save("shop.departments.json", HttpMethod.Get, "/api/v1/shop/departments");
await Save("shop.recent.before.json", HttpMethod.Get, "/api/v1/shop/recent");

// One thing changes: a like. The slots that show it are asked again.
await Save("shop.like.answer.json", HttpMethod.Post, "/api/v1/products/2/like", body: """{"value":true}""");
await Save("shop.recent.after-like.json", HttpMethod.Get, "/api/v1/shop/recent");
await Save("shop.unlike.answer.json", HttpMethod.Post, "/api/v1/products/2/like", body: """{"value":false}""");

// A tile leaves the recently viewed row; the last one empties it.
await Save("shop.recent-remove.answer.json", HttpMethod.Delete, "/api/v1/shop/viewed", body: """{"id":"1"}""");
await Save("shop.recent.after.json", HttpMethod.Get, "/api/v1/shop/recent");
await Save("shop.recent-remove.last.answer.json", HttpMethod.Delete, "/api/v1/shop/viewed", body: """{"id":"2"}""");
await Save("shop.recent.empty.json", HttpMethod.Get, "/api/v1/shop/recent");

// The sale ends: the featured slot has nothing to show.
app.Services.GetRequiredService<Rune.Examples.Shop.ShopStore>().EndSale();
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
await Save("shop.department.Products.next.json", HttpMethod.Get, "/api/v1/departments/garden/Products?after=24");

// A form and its write: first no name, then a good one.
await Save("shop.lists.new.json", HttpMethod.Get, "/api/v1/lists/new");
await Save("shop.lists.create.empty-name.answer.json", HttpMethod.Post, "/api/v1/lists", body: """{"name":" "}""");
await Save("shop.lists.create.answer.json", HttpMethod.Post, "/api/v1/lists", body: """{"name":"Weekend"}""");

// What the engine must refuse. One that is not refused stops the run with an error.
List<(bool Ok, string Line)> refusals = [.. Rune.Tests.Refusals.Run(), .. Rune.Tests.ProblemChecks.Run()];
foreach ((bool _, string line) in refusals)
    Console.WriteLine("check: " + line);
if (refusals.Any(refusal => !refusal.Ok))
    Environment.Exit(1);

await Save("openapi.json", HttpMethod.Get, "/swagger/v1/swagger.json");

// The contract as one file, made from the C# types. The Kotlin and TypeScript libraries are made from it.
await File.WriteAllTextAsync(
    Path.Combine(output, "rune-contract.json"),
    ContractManifest.Write(typeof(NoMercy.Api.Components.Links).Assembly).ReplaceLineEndings("\n") + "\n");

RecordingPublisher publisher = app.Services.GetRequiredService<RecordingPublisher>();
Console.WriteLine("sent over the socket:");
foreach (string sent in publisher.Sent)
    Console.WriteLine("  " + sent);

await app.StopAsync();

// Swagger: /api/v{version}/home becomes /api/v1/home, so no version has to be typed.
internal sealed class VersionOne : Swashbuckle.AspNetCore.SwaggerGen.IDocumentFilter
{
    public void Apply(Microsoft.OpenApi.OpenApiDocument document, Swashbuckle.AspNetCore.SwaggerGen.DocumentFilterContext context)
    {
        Microsoft.OpenApi.OpenApiPaths paths = [];

        foreach ((string path, Microsoft.OpenApi.IOpenApiPathItem item) in document.Paths)
        {
            if (item.Operations is null)
                continue;

            foreach (Microsoft.OpenApi.OpenApiOperation operation in item.Operations.Values)
            {
                Microsoft.OpenApi.IOpenApiParameter? version = operation.Parameters?.FirstOrDefault(parameter => parameter.Name == "version");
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
    public bool Match(HttpContext? http, IRouter? route, string key, RouteValueDictionary values, RouteDirection direction) => true;
}

internal sealed class TestAuth(IOptionsMonitor<AuthenticationSchemeOptions> options, ILoggerFactory logger, UrlEncoder encoder)
    : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
{
    protected override Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        ClaimsIdentity identity = new([new(ClaimTypes.NameIdentifier, "6aa35c70-7136-44f3-baba-e1d464433426")], "Test");
        if (Request.Headers.ContainsKey("X-Test-Moderator"))
            identity.AddClaim(new(ClaimTypes.Role, "Moderator"));
        return Task.FromResult(AuthenticateResult.Success(new(new(identity), "Test")));
    }
}

internal sealed class TestPermissions : IAccountPermissions
{
    public IReadOnlySet<Permission> For(ClaimsPrincipal user) =>
        user.IsInRole("Moderator")
            ? new HashSet<Permission> { Permission.MediaAccess, Permission.Moderator }
            : new HashSet<Permission> { Permission.MediaAccess };
}

internal sealed class RecordingPublisher : IChangePublisher
{
    public List<string> Sent { get; } = [];

    public Task ToUser(Guid userId, Change change)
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
