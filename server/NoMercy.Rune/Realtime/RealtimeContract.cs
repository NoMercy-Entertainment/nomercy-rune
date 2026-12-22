// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using Newtonsoft.Json.Linq;

namespace NoMercy.Rune.Realtime;

/// <summary>
/// One message of the realtime connection, both ways. Topic is the room it belongs to;
/// Version is the version of the data in that room, so a client skips an old message.
/// The client reads it as clients/web/core/src/realtime/envelope.ts reads it; it is written with RuneJson.
/// </summary>
public sealed record Envelope
{
    /// <summary>The room the message belongs to.</summary>
    public required string Topic { get; init; }

    /// <summary>The name of the event.</summary>
    public required string Event { get; init; }

    /// <summary>The data of the event.</summary>
    public JToken? Payload { get; init; }

    /// <summary>The version of the data in the room after this message.</summary>
    public long? Version { get; init; }
}

/// <summary>The answer to a resync, for one room: the messages since the version the client asked, or "load again".</summary>
public sealed record RoomResync
{
    /// <summary>The room this answer is for.</summary>
    public required string Room { get; init; }

    /// <summary>True when the client loads the room again from the start.</summary>
    public bool Reload { get; init; }

    /// <summary>The messages since the version the client asked for.</summary>
    public IReadOnlyList<Envelope> Envelopes { get; init; } = [];
}

/// <summary>The answer to a command: it was done, or refused with the reason.</summary>
public sealed record RealtimeReply
{
    /// <summary>"accepted" or "refused".</summary>
    public required string Status { get; init; }

    /// <summary>The data of an accepted command.</summary>
    public JToken? Payload { get; init; }

    /// <summary>The reason a command was refused.</summary>
    public Problem? Problem { get; init; }

    /// <summary>The command was done.</summary>
    public static RealtimeReply Accepted(JToken? payload = null) =>
        new() { Status = "accepted", Payload = payload };

    /// <summary>The command was refused, with the reason.</summary>
    public static RealtimeReply Refused(Problem problem) =>
        new() { Status = "refused", Problem = problem };
}
