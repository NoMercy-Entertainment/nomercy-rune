// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Newtonsoft.Json;

namespace Rune.Tests;

// Errors as the HOST server sends them, not as Rune writes them: a client must read these too.
// The host puts the trace id on every problem (BaseController of the media server); the dev server fixes it.
// The bodies are written by hand, flat as the host writes them (an extension is a member of the object, RFC 9457 3.2).
[ApiController]
[Route("api/v{version:apiVersion}/host")]
public class HostProblemsController : ControllerBase
{
    // A problem with a type, and an extension this client does not know (RFC 9457 3.2).
    [HttpPost("conflict")]
    public IActionResult Conflict() =>
        Reply(
            StatusCodes.Status409Conflict,
            new
            {
                type = "https://example.test/problems/playlist-exists",
                title = "The playlist exists",
                status = StatusCodes.Status409Conflict,
                detail = "A playlist with that name is already there.",
                instance = Request.Path.Value,
                traceId = HttpContext.TraceIdentifier,
                conflictsWith = "playlist/7",
            }
        );

    // What the host framework writes for a wrong model: "errors" as an object from a field name to its texts.
    [HttpPost("validation")]
    public IActionResult Validation() =>
        Reply(
            StatusCodes.Status400BadRequest,
            new
            {
                type = "https://tools.ietf.org/html/rfc9110#section-15.5.1",
                title = "One or more validation errors occurred.",
                status = StatusCodes.Status400BadRequest,
                errors = new Dictionary<string, string[]> { ["name"] = ["Give the playlist a name"] },
                traceId = HttpContext.TraceIdentifier,
            }
        );

    // Not problem details at all: a proxy or another framework in front of the server.
    [HttpPost("not-a-problem")]
    public IActionResult NotAProblem() => Reply(StatusCodes.Status502BadGateway, new { error = "bad gateway" }, "application/json");

    private static ContentResult Reply(int status, object body, string contentType = "application/problem+json") =>
        new() { Content = JsonConvert.SerializeObject(body), ContentType = contentType, StatusCode = status };
}
