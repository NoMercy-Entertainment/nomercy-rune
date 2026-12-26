// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.Extensions.DependencyInjection;
using Newtonsoft.Json;
using Newtonsoft.Json.Serialization;

namespace NoMercy.Rune.Engine;

// BEHIND THE SCENES. How an answer of this system becomes JSON.
//
// One rule: the C# name, in camelCase. ProductId -> productId. No name is written by hand.
// The library does it itself, so every server and every plugin gets the same JSON,
// whatever its own JSON settings are. Old endpoints are not touched: they keep their own names.

/// <summary>The JSON settings of every answer: camelCase names, no null fields.</summary>
public static class RuneJson
{
    /// <summary>The serializer settings that give every server and plugin the same JSON.</summary>
    public static readonly JsonSerializerSettings Settings = new()
    {
        ContractResolver = new DefaultContractResolver
        {
            // The words inside a text ("{library}") are data, not field names. They stay as written.
            NamingStrategy = new CamelCaseNamingStrategy { ProcessDictionaryKeys = false },
        },

        // A field without a value is left out.
        NullValueHandling = NullValueHandling.Ignore,
    };

    /// <summary>Writes an answer as JSON with the settings above.</summary>
    public static string Write(object answer) => JsonConvert.SerializeObject(answer, Settings);
}

/// <summary>Writes every answer of this system with the one rule above.</summary>
internal sealed class RuneJsonFilter : IResultFilter
{
    public void OnResultExecuting(ResultExecutingContext context)
    {
        // RFC 9457 4.2 and 3: a problem is application/problem+json. The request fills in what only the request knows.
        if (context.Result is ObjectResult { Value: Problem problem } failed)
            context.Result = new ContentResult
            {
                Content = RuneJson.Write(
                    problem with
                    {
                        Instance = problem.Instance ?? context.HttpContext.Request.Path.Value,
                        TraceId = problem.TraceId ?? context.HttpContext.TraceIdentifier,
                    }
                ),
                ContentType = "application/problem+json",
                StatusCode = failed.StatusCode ?? problem.Status,
            };
        else if (
            context.Result is ObjectResult
            {
                Value: PageAnswer or PageSlot or WriteAnswer or Translations
            } answer
        )
            context.Result = new ContentResult
            {
                Content = RuneJson.Write(WithWords(answer.Value, context.HttpContext)),
                ContentType = "application/json",
                StatusCode = answer.StatusCode,
            };
    }

    public void OnResultExecuted(ResultExecutedContext context) { }

    // A page brings its own words. A write builds its answer anywhere, so its message gets its words here.
    private static object WithWords(object answer, HttpContext asked)
    {
        if (answer is not WriteAnswer { Words: null } written)
            return answer;

        IServiceProvider services = asked.RequestServices;

        return written with
        {
            Words = AnswerWords.Of(
                written,
                services.GetService<IPageTexts>(),
                services.GetRequiredService<ClientInfo>().Language
            ),
        };
    }
}
