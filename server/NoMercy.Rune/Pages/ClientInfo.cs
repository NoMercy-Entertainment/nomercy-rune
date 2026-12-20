// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using System.Security.Claims;
using Microsoft.AspNetCore.Http;

namespace NoMercy.Rune;

// ClientInfo: everything the server knows about the app that asks.
// It is built once per request, from the request only. It holds no data from the database.
//
//   ClientInfo.Account    who is signed in, and what they may do  (the token and the user's flags)
//   ClientInfo.Device     what the app runs on, and what it can do (the app says so in a header)
//   ClientInfo.Language   the language of the app                  (the Accept-Language header)
//   ClientInfo.Country    the country, for age ratings             (the "country" header)
//
// A page controller reads it as a property. A service of the same request gets it injected.

/// <summary>Everything the server knows about the app that asks. It is built once per request.</summary>
/// <param name="Account">Who is signed in.</param> <param name="Device">What the app runs on.</param>
/// <param name="Language">The language of the app.</param> <param name="Country">The country, for age ratings.</param>
public sealed record ClientInfo(Account Account, Device Device, string Language, string Country);

/// <summary>Who is signed in: the token subject as text ("" when nobody is), and the app's own permission names.</summary>
public sealed record Account(string Id, IReadOnlySet<string> Permissions)
{
    /// <summary>May this account do this?</summary>
    public bool Can(string permission) => Permissions.Contains(permission);
}

/// <summary>What the app runs on. The app says this about itself. It decides looks, never access.</summary>
public sealed record Device(Screen Screen, Input Input, IReadOnlySet<string> Abilities)
{
    /// <summary>Is this device able to do this? For example "hdr" or "picture_in_picture".</summary>
    public bool Supports(string ability) => Abilities.Contains(ability);
}

/// <summary>The kind of screen the app draws on.</summary>
public enum Screen
{
    /// <summary>A phone.</summary>
    Phone,

    /// <summary>A tablet.</summary>
    Tablet,

    /// <summary>A desktop or laptop.</summary>
    Desktop,

    /// <summary>A television.</summary>
    Tv,

    /// <summary>A cast receiver.</summary>
    Cast,
}

/// <summary>How the user moves around the app.</summary>
public enum Input
{
    /// <summary>A touch screen.</summary>
    Touch,

    /// <summary>A mouse or a trackpad.</summary>
    Pointer,

    /// <summary>A remote with arrow keys.</summary>
    Dpad,

    /// <summary>No input: a cast receiver, where the sender holds the remote.</summary>
    None,
}

/// <summary>What the app tells the library about a signed-in user: the names of what that user may do.</summary>
public interface IAccountPermissions
{
    /// <summary>The permission names of this signed-in user.</summary>
    IReadOnlySet<string> For(ClaimsPrincipal user);
}

/// <summary>For an app with clients that do not send the device header yet. It reads the device from the request in the app's old way.
/// QueryKeys: the query keys it reads; they are not part of a slot address.</summary>
public interface IOldClientDevice
{
    /// <summary>The device of this request, or null when the request is not from an old client.</summary>
    Device? Read(HttpRequest request);

    /// <summary>The query keys this reads. They are not part of a slot address.</summary>
    IReadOnlySet<string> QueryKeys { get; }
}

/// <summary>Builds the ClientInfo of a request. Behind the scenes.</summary>
public sealed class ClientInfoReader(
    IAccountPermissions permissions,
    IEnumerable<IOldClientDevice> oldClients
)
{
    // The app sends this header with every request:
    //   Rune-Device: screen=tv; input=dpad; abilities=hdr,picture_in_picture
    /// <summary>The name of the request header in which the app describes its device.</summary>
    public const string DeviceHeader = "Rune-Device";

    /// <summary>Reads the client info of a request.</summary>
    public ClientInfo Read(HttpContext http)
    {
        return new(
            Account: ReadAccount(http.User),
            Device: ReadDevice(http.Request),
            Language: ReadLanguage(http.Request),
            Country: ReadCountry(http.Request)
        );
    }

    private Account ReadAccount(ClaimsPrincipal user)
    {
        string id = user.FindFirst(ClaimTypes.NameIdentifier)?.Value ?? "";

        return new(id, permissions.For(user));
    }

    // No header: the first old-client reader that gives a device wins. None: a desktop with a pointer.
    private Device ReadDevice(HttpRequest request)
    {
        if (
            !request.Headers.TryGetValue(
                DeviceHeader,
                out Microsoft.Extensions.Primitives.StringValues header
            )
        )
            return oldClients
                .Select(reader => reader.Read(request))
                .OfType<Device>()
                .FirstOrDefault()
                ?? new(Screen.Desktop, Input.Pointer, NoAbilities);

        Dictionary<string, string> fields = ParseFields(header.ToString());

        Screen screen = WordOr(fields.GetValueOrDefault("screen"), Screen.Desktop);
        Input input = WordOr(fields.GetValueOrDefault("input"), Input.Pointer);
        HashSet<string> abilities =
        [
            .. fields
                .GetValueOrDefault("abilities", "")
                .Split(',', StringSplitOptions.RemoveEmptyEntries),
        ];

        return new(screen, input, abilities);
    }

    // A newer app may send a word this server does not know yet: the page still answers, for the default.
    private static T WordOr<T>(string? word, T otherwise)
        where T : struct, Enum
    {
        if (
            word is { Length: > 0 }
            && char.IsLetter(word[0])
            && Enum.TryParse(word, ignoreCase: true, out T known)
            && Enum.IsDefined(known)
        )
            return known;

        return otherwise;
    }

    // "en;q=0.5,nl-NL;q=0.9" -> "nl": the tag of the highest quality, its language part, in lower case.
    private static string ReadLanguage(HttpRequest request) =>
        request
            .GetTypedHeaders()
            .AcceptLanguage.Where(tag => tag.Value.HasValue && tag.Value.Value != "*")
            .OrderByDescending(tag => tag.Quality ?? 1)
            .Select(tag => tag.Value.Value!.Split('-', '_')[0].ToLowerInvariant())
            .FirstOrDefault(language => language.Length > 0)
        ?? "en";

    private static string ReadCountry(HttpRequest request) =>
        request.Headers["country"].FirstOrDefault() ?? "US";

    private static readonly HashSet<string> NoAbilities = [];

    // "screen=tv; input=dpad" -> { screen: tv, input: dpad }
    private static Dictionary<string, string> ParseFields(string header) =>
        header
            .Split(';', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Select(field => field.Split('=', 2))
            .Where(pair => pair.Length == 2)
            .ToDictionary(pair => pair[0].ToLowerInvariant(), pair => pair[1]);
}
