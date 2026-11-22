// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using System.Security.Claims;
using Microsoft.AspNetCore.Http;

namespace NoMercy.Components;

// ClientInfo: everything the server knows about the app that asks.
// It is built once per request, from the request only. It holds no data from the database.
//
//   ClientInfo.Account    who is signed in, and what they may do  (the token and the user's flags)
//   ClientInfo.Device     what the app runs on, and what it can do (the app says so in a header)
//   ClientInfo.Language   the language of the app                  (the Accept-Language header)
//   ClientInfo.Country    the country, for age ratings             (the "country" header)
//
// A page controller reads it as a property. A service of the same request gets it injected.

public sealed record ClientInfo(Account Account, Device Device, string Language, string Country);

/// <summary>What an account may do. The four permissions the media server has.</summary>
public enum Permission
{
    Owner,
    Moderator,
    MediaAccess,
    OpticalAccess,
}

/// <summary>Who is signed in. The app cannot change any of this.</summary>
public sealed record Account(Guid Id, IReadOnlySet<Permission> Permissions)
{
    /// <summary>May this account do this?</summary>
    public bool Can(Permission permission) => Permissions.Contains(permission);
}

/// <summary>What the app runs on. The app says this about itself. It decides looks, never access.</summary>
public sealed record Device(Screen Screen, Input Input, IReadOnlySet<string> Abilities)
{
    /// <summary>Is this device able to do this? For example "hdr" or "picture_in_picture".</summary>
    public bool Supports(string ability) => Abilities.Contains(ability);
}

public enum Screen
{
    Phone,
    Tablet,
    Desktop,
    Tv,
    Cast,
}

public enum Input
{
    Touch,
    Pointer,
    Dpad,
    None, // A cast receiver: the sender holds the remote.
}

/// <summary>What the media server tells the library about a signed-in user.</summary>
public interface IAccountPermissions
{
    IReadOnlySet<Permission> For(ClaimsPrincipal user);
}

/// <summary>Builds the ClientInfo of a request. Behind the scenes.</summary>
public sealed class ClientInfoReader(IAccountPermissions permissions)
{
    // The app sends this header with every request:
    //   NM-Device: screen=tv; input=dpad; abilities=hdr,picture_in_picture
    public const string DeviceHeader = "NM-Device";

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
        string? subject = user.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        Guid id = Guid.TryParse(subject, out Guid parsed) ? parsed : Guid.Empty;

        return new(id, permissions.For(user));
    }

    // An app that does not send the header yet gets what it gets today:
    //   ?version=lolomo  ->  a TV with a D-pad
    //   nothing          ->  a desktop with a pointer
    private static Device ReadDevice(HttpRequest request)
    {
        if (!request.Headers.TryGetValue(DeviceHeader, out var header))
        {
            bool isTv = request.Query["version"] == "lolomo";

            return isTv ? new(Screen.Tv, Input.Dpad, NoAbilities) : new(Screen.Desktop, Input.Pointer, NoAbilities);
        }

        Dictionary<string, string> fields = ParseFields(header.ToString());

        Screen screen = Enum.Parse<Screen>(fields.GetValueOrDefault("screen", "desktop"), ignoreCase: true);
        Input input = Enum.Parse<Input>(fields.GetValueOrDefault("input", "pointer"), ignoreCase: true);
        HashSet<string> abilities = [.. fields.GetValueOrDefault("abilities", "").Split(',', StringSplitOptions.RemoveEmptyEntries)];

        return new(screen, input, abilities);
    }

    private static string ReadLanguage(HttpRequest request) =>
        request.Headers.AcceptLanguage.FirstOrDefault()?.Split('_', '-', ',').FirstOrDefault() ?? "en";

    private static string ReadCountry(HttpRequest request) => request.Headers["country"].FirstOrDefault() ?? "US";

    private static readonly HashSet<string> NoAbilities = [];

    // "screen=tv; input=dpad" -> { screen: tv, input: dpad }
    private static Dictionary<string, string> ParseFields(string header) =>
        header
            .Split(';', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Select(field => field.Split('=', 2))
            .Where(pair => pair.Length == 2)
            .ToDictionary(pair => pair[0].ToLowerInvariant(), pair => pair[1]);
}
