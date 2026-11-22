// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Newtonsoft.Json;
using Newtonsoft.Json.Serialization;

namespace NoMercy.Components.Engine;

// BEHIND THE SCENES. How an answer of this system becomes JSON.
//
// One rule: the C# name, in camelCase. MediaId -> mediaId. No name is written by hand.
// The library does it itself, so every server and every plugin gets the same JSON,
// whatever its own JSON settings are. Old endpoints are not touched: they keep their own names.

public static class NmJson
{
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

    public static string Write(object answer) => JsonConvert.SerializeObject(answer, Settings);
}

/// <summary>Writes every answer of this system with the one rule above.</summary>
internal sealed class NmJsonFilter : IResultFilter
{
    public void OnResultExecuting(ResultExecutingContext context)
    {
        if (context.Result is ObjectResult { Value: PageAnswer or NmSlot or WriteAnswer or NmTranslations } answer)
            context.Result = new ContentResult
            {
                Content = NmJson.Write(answer.Value),
                ContentType = "application/json",
                StatusCode = answer.StatusCode,
            };
    }

    public void OnResultExecuted(ResultExecutedContext context) { }
}
