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
    public required string Topic { get; init; }
    public required string Event { get; init; }
    public JToken? Payload { get; init; }
    public long? Version { get; init; }
}

/// <summary>The answer to a resync, for one room: the messages since the version the client asked, or "load again".</summary>
public sealed record RoomResync
{
    public required string Room { get; init; }
    public bool Reload { get; init; }
    public IReadOnlyList<Envelope> Envelopes { get; init; } = [];
}

/// <summary>The answer to a command: it was done, or refused with the reason.</summary>
public sealed record RealtimeReply
{
    public required string Status { get; init; }
    public JToken? Payload { get; init; }
    public Problem? Problem { get; init; }

    public static RealtimeReply Accepted(JToken? payload = null) => new() { Status = "accepted", Payload = payload };

    public static RealtimeReply Refused(Problem problem) => new() { Status = "refused", Problem = problem };
}
