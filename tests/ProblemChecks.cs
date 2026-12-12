// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using Newtonsoft.Json.Linq;
using NoMercy.Rune;
using NoMercy.Rune.Engine;

namespace Rune.Tests;

// What the library writes for an error: RFC 9457 problem details, and nothing of the old shape.
// The dev server runs these after it saves the answers, with the refusals.
public static class ProblemChecks
{
    public static IReadOnlyList<(bool Ok, string Line)> Run()
    {
        Problem plain = Problem.Plain(404, "Nothing here");
        Problem invalid = Problem.Invalid("The list was not created", ProblemError.On("name", "Give the list a name"));
        JObject wire = JObject.Parse(RuneJson.Write(invalid));

        return
        [
            Check("a plain problem has the status, the phrase of the status as title, and no type", plain is { Status: 404, Title: "Not Found", Detail: "Nothing here", Type: null }),
            Check("a field error points at the field in the body", invalid.Errors is [{ Pointer: "#/name", Detail: "Give the list a name" }]),
            Check("the pointer of a name with a slash is escaped (RFC 6901)", ProblemError.On("a/b", "x").Pointer == "#/a~1b"),
            Check("a field error is a 422", invalid.Status == 422),
            Check("the status is a number on the wire", wire["status"]?.Type == JTokenType.Integer),
            Check("a problem leaves out what it does not have", wire["type"] is null && wire["traceId"] is null),
            Check("the errors on the wire are a list of detail and pointer", wire["errors"] is JArray { Count: 1 } list && list[0]["pointer"]?.ToString() == "#/name"),
            Check("a write answer has no errors and no error status", typeof(WriteAnswer).GetProperty("Errors") is null && new WriteAnswer().Status == "ok"),
        ];
    }

    private static (bool Ok, string Line) Check(string what, bool holds) =>
        holds switch
        {
            true => (true, $"problem  {what}"),
            false => (false, $"PROBLEM WRONG  {what}")
        };
}
