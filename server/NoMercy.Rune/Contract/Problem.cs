// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.WebUtilities;

namespace NoMercy.Rune;

/// <summary>
/// The one error shape of Rune: problem details, RFC 9457 (it replaces RFC 7807), media type application/problem+json.
/// It is the standard error body of an HTTP API, so a host server's own errors and Rune's read the same. A failed request (400 or more) has this body.
/// "title" and "detail" are plain text, already in the language of the user: a problem has no Rune Text.
/// </summary>
public sealed record Problem
{
    /// <summary>RFC 9457 3.1.1: a URI that names the kind of problem. Not written means "about:blank".</summary>
    public string? Type { get; init; }

    /// <summary>RFC 9457 3.1.3: a short summary. For "about:blank" it is the phrase of the HTTP status.</summary>
    public string? Title { get; init; }

    /// <summary>RFC 9457 3.1.2: the HTTP status, as a number. The same as the status of the response.</summary>
    public required int Status { get; init; }

    /// <summary>RFC 9457 3.1.4: what went wrong this time, to help the user put it right.</summary>
    public string? Detail { get; init; }

    /// <summary>RFC 9457 3.1.5: which occurrence it was. The library fills in the address of the request.</summary>
    public string? Instance { get; init; }

    /// <summary>RFC 9457 3.2, an extension of the host server: the id support needs to find the request in the log.</summary>
    public string? TraceId { get; init; }

    /// <summary>RFC 9457 3 (the example), an extension: what is wrong with the fields of the request.</summary>
    public IReadOnlyList<ProblemError>? Errors { get; init; }

    /// <summary>A problem with a status and what went wrong. The title is the phrase of the status.</summary>
    public static Problem Plain(int status, string? detail = null) =>
        new() { Status = status, Title = ReasonPhrases.GetReasonPhrase(status), Detail = detail };

    /// <summary>The user typed something wrong. 422, with an error for each wrong field. Nothing was written.</summary>
    public static Problem Invalid(string detail, params ProblemError[] errors) =>
        Plain(StatusCodes.Status422UnprocessableEntity, detail) with { Errors = errors };
}

/// <summary>One thing wrong in the request: what it is, and where (RFC 9457 3, the example of "errors").</summary>
public sealed record ProblemError
{
    /// <summary>What is wrong, in the language of the user.</summary>
    public required string Detail { get; init; }

    /// <summary>A JSON Pointer (RFC 6901) into the body of the request, in its URI fragment form: "#/name".</summary>
    public required string Pointer { get; init; }

    /// <summary>An error on one field of the body. The field is sent by name, so its pointer is "#/" and the name.</summary>
    public static ProblemError On(string field, string detail) =>
        new() { Detail = detail, Pointer = "#/" + Uri.EscapeDataString(field.Replace("~", "~0").Replace("/", "~1")) };
}
