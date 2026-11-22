// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using System.Reflection;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.ActionConstraints;
using Microsoft.AspNetCore.Mvc.ApplicationModels;
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.Extensions.DependencyInjection;

namespace NoMercy.Rune.Engine;

// BEHIND THE SCENES. You never open this file to write a page.
//
// For every controller with [Page] it does this:
//   1. Each [Slot] method gets its own address:   GET /home/ContinueWatching
//   2. Page(...) builds the page:                  GET /home
//   3. Every slot gets its key, from its address:  ["home", "ContinueWatching"]
//   4. Each [UpdateOn] becomes one update rule of the slot.
//   5. A slot with [ShowFor] is left out for other screens.

/// <summary>One line in the server startup turns the system on.</summary>
public static class ComponentsSetup
{
    public static IMvcBuilder AddRune(this IMvcBuilder mvc)
    {
        mvc.Services.AddHttpContextAccessor();
        mvc.Services.AddScoped<ClientInfoReader>();
        mvc.Services.AddScoped<PageRenderer>();
        mvc.Services.AddScoped<PageNavigation>();

        // One ClientInfo per request, for the controller and for every service of that request.
        mvc.Services.AddScoped(services =>
            services
                .GetRequiredService<ClientInfoReader>()
                .Read(services.GetRequiredService<IHttpContextAccessor>().HttpContext!)
        );

        return mvc.AddMvcOptions(options =>
        {
            options.Conventions.Add(new PageConvention());
            options.Filters.Add<PageFilter>();
            options.Filters.Add<RuneJsonFilter>();
        });
    }
}

/// <summary>Gives each [Slot] method its route.</summary>
internal sealed class PageConvention : IControllerModelConvention
{
    public void Apply(ControllerModel controller)
    {
        if (!controller.Attributes.OfType<PageAttribute>().Any())
            return;

        foreach (ActionModel action in controller.Actions)
        {
            if (action.Attributes.OfType<SlotAttribute>().FirstOrDefault() is not { } slot)
                continue;

            // "/shelves/latest" is a full address. Anything else comes after the page route.
            string route = slot.Address is { } address && address.StartsWith('/')
                ? "/api/v{version:apiVersion}" + address
                : slot.Address ?? action.ActionName;

            // For the API description (Swagger): a slot method returns a component, the answer is a slot.
            action.Filters.Add(new ProducesResponseTypeAttribute(typeof(PageSlot), StatusCodes.Status200OK));
            if (action.Attributes.OfType<NotFoundWhenEmptyAttribute>().Any())
                action.Filters.Add(new ProducesResponseTypeAttribute(typeof(WriteAnswer), StatusCodes.Status404NotFound));

            // A slot is asked with GET. A slot that takes a body (a search, a filter) is also asked with QUERY.
            bool takesBody = action.Parameters.Any(parameter => parameter.Attributes.OfType<FromBodyAttribute>().Any());
            string[] verbs = takesBody ? [HttpMethods.Get, HttpMethods.Query] : [HttpMethods.Get];

            action.Selectors.Clear();
            action.Selectors.Add(
                new()
                {
                    AttributeRouteModel = new(new RouteAttribute(route)),
                    ActionConstraints = { new HttpMethodActionConstraint(verbs) },
                }
            );
        }
    }
}

/// <summary>Runs around every action of a page controller.</summary>
internal sealed class PageFilter : IAsyncActionFilter
{
    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        // Keep the arguments of the action, so Page(...) can hand them to the slots.
        if (context.Controller is PageController page)
            page.Arguments = context.ActionArguments;

        MethodInfo? method = (context.ActionDescriptor as ControllerActionDescriptor)?.MethodInfo;
        bool askedAlone = method?.GetCustomAttribute<SlotAttribute>() is not null;
        string link = PageRenderer.LinkOf(context.HttpContext);

        if (askedAlone)
        {
            // By a screen it is not for: the method does not run. The answer is the empty slot.
            ClientInfo client = context.HttpContext.RequestServices.GetRequiredService<ClientInfo>();
            if (!PageRenderer.IsForThisScreen(method!, client))
            {
                context.Result = new OkObjectResult(PageRenderer.ToSlot(null, link, method!, PageRenderer.BodyOf(method!, context.ActionArguments)));
                return;
            }

            // On a page about a thing that does not exist: 404, the same as the page itself.
            if (await PageRenderer.PageIsMissing(context.Controller, method!, context.ActionArguments))
            {
                context.Result = PageRenderer.NotFound();
                return;
            }
        }

        ActionExecutedContext done = await next();

        // The page said: what I am about does not exist.
        if (done.Exception is PageNotFound)
        {
            done.ExceptionHandled = true;
            done.Result = PageRenderer.NotFound();
            return;
        }

        // A slot that was asked for alone answers as a slot.
        if (!askedAlone || done.Result is not ObjectResult answer || answer.Value is PageSlot)
            return;

        PageSlot slot = PageRenderer.ToSlot(answer.Value, link, method!, PageRenderer.BodyOf(method!, context.ActionArguments));

        done.Result = PageRenderer.IsMissing(slot, method!) ? PageRenderer.NotFound() : new OkObjectResult(slot);
    }
}

internal sealed class PageNotFound : Exception;

public sealed class PageRenderer(ClientInfo client)
{
    /// <summary>The whole page: every slot, in the order given.</summary>
    public async Task<PageAnswer> Page(PageController page, Delegate[] slots, IDictionary<string, object?> arguments)
    {
        // A slot address comes after the route of the controller: [Page("setup")] + [Slot("navigation/music")].
        string pageLink = LinkOf(page.HttpContext);
        // A page with an id: [Page("book/{id}")] + the id of this request -> /book/42
        string controllerLink = PageLink.Of(page.GetType(), page.RouteData.Values).OriginalString;
        List<PageSlot> answer = [];

        foreach (Delegate slot in slots)
        {
            // First the check, then the call. A slot that is not for this screen never runs:
            // its method is not called, so its database query is not made.
            if (!IsForThisScreen(slot.Method, client))
                continue;

            object? result = await Call(slot.Method, slot.Target, arguments);
            PageSlot filled = ToSlot(result, LinkOf(controllerLink, slot.Method) + QueryOf(page.HttpContext), slot.Method, BodyOf(slot.Method, arguments));

            // The slot the page is about has nothing: the page does not exist. Stop here.
            if (IsMissing(filled, slot.Method))
                throw new PageNotFound();

            answer.Add(filled);
        }

        return new() { Key = KeyOf(pageLink), Title = TitleOf(page), Slots = answer };
    }

    // /api/v1/home/continue -> /home/continue
    // /api/v1/search/Results?query=game -> /search/Results?query=game
    // What the user asked for is part of the address. "after" is not: it only names a part of the same list.
    internal static string LinkOf(HttpContext http) =>
        "/" + string.Join('/', http.Request.Path.Value!.Split('/', StringSplitOptions.RemoveEmptyEntries).Skip(2)) + QueryOf(http);

    internal static string QueryOf(HttpContext http)
    {
        HashSet<string> notAddress = ["after", .. http.RequestServices.GetServices<IOldClientDevice>().SelectMany(reader => reader.QueryKeys)];
        IEnumerable<string> asked = http
            .Request.Query.Where(pair => !notAddress.Contains(pair.Key))
            .OrderBy(pair => pair.Key, StringComparer.Ordinal)
            .Select(pair => $"{Uri.EscapeDataString(pair.Key)}={Uri.EscapeDataString(pair.Value.ToString())}");

        return string.Join('&', asked) is { Length: > 0 } query ? "?" + query : string.Empty;
    }

    /// <summary>
    /// A page that a plugin gives: a ComponentPage with [Slot] methods, built with the same Component builders.
    /// Every slot is marked with the plugin. One slot name: only that slot, as when it is asked alone.
    /// </summary>
    public async Task<PageAnswer> PluginPage(ComponentPage page, string plugin, Uri mount, HttpContext http)
    {
        page.AskedBy(client, mount);
        string link = "/" + string.Join('/', http.Request.Path.Value!.Split('/', StringSplitOptions.RemoveEmptyEntries).Skip(2));
        List<PageSlot> slots = [];

        foreach (MethodInfo slot in SlotsOf(page))
        {
            if (IsForThisScreen(slot, client))
                slots.Add(ToSlot(await Call(slot, page, NoArguments), LinkOf(link, slot), slot) with { Plugin = plugin });
        }

        return new() { Key = KeyOf(link), Title = page.GetType().GetCustomAttribute<PageAttribute>()?.Title is { } title ? new Text(title) : null, Slots = slots };
    }

    /// <summary>One slot of a plugin page, asked alone. Null: the page has no slot with that name.</summary>
    public async Task<PageSlot?> PluginSlot(ComponentPage page, string plugin, Uri mount, string name, HttpContext http)
    {
        page.AskedBy(client, mount);
        MethodInfo? slot = SlotsOf(page).FirstOrDefault(method => (method.GetCustomAttribute<SlotAttribute>()!.Address ?? method.Name) == name);
        if (slot is null)
            return null;

        string link = "/" + string.Join('/', http.Request.Path.Value!.Split('/', StringSplitOptions.RemoveEmptyEntries).Skip(2));
        object? result = IsForThisScreen(slot, client) ? await Call(slot, page, NoArguments) : null;

        return ToSlot(result, link, slot) with { Plugin = plugin };
    }

    private static readonly Dictionary<string, object?> NoArguments = [];

    // The slots of a plugin page, in the order they are written in the file.
    private static IEnumerable<MethodInfo> SlotsOf(object page) =>
        page.GetType().GetMethods().Where(method => method.GetCustomAttribute<SlotAttribute>() is not null).OrderBy(method => method.MetadataToken);

    // The address of a slot: its own full address, or the page address plus its part.
    private static string LinkOf(string pageLink, MethodInfo method)
    {
        string? address = method.GetCustomAttribute<SlotAttribute>()?.Address;

        return address is not null && address.StartsWith('/') ? address : $"{pageLink}/{address ?? method.Name}";
    }

    // /home/continue -> ["home", "continue"]
    // /search/Results?query=game -> ["search", "Results", "query=game"]
    private static string[] KeyOf(string link) => link.Split(['/', '?', '&'], StringSplitOptions.RemoveEmptyEntries);

    internal static bool IsMissing(PageSlot slot, MethodInfo method) =>
        slot.Components.Count == 0 && method.GetCustomAttribute<NotFoundWhenEmptyAttribute>() is not null;

    /// <summary>
    /// For a slot asked alone: does the thing the page is about exist?
    /// The library runs the page's [NotFoundWhenEmpty] slot first. Nothing in it: the whole page is 404.
    /// </summary>
    internal static async Task<bool> PageIsMissing(object controller, MethodInfo asked, IDictionary<string, object?> arguments)
    {
        IEnumerable<MethodInfo> subjects = controller
            .GetType()
            .GetMethods()
            .Where(method => method != asked && method.GetCustomAttribute<NotFoundWhenEmptyAttribute>() is not null);

        foreach (MethodInfo subject in subjects)
        {
            object? result = await Call(subject, controller, arguments);
            if (IsMissing(ToSlot(result, string.Empty, subject), subject))
                return true;
        }

        return false;
    }

    /// <summary>The one answer for a thing that does not exist: 404.</summary>
    internal static NotFoundObjectResult NotFound() => new(new WriteAnswer { Status = "error", Message = "Not found" });

    internal static bool IsForThisScreen(MethodInfo method, ClientInfo client) =>
        method.GetCustomAttributes<ShowForAttribute>().All(showFor => showFor.Fits(client));

    // Calls a slot method. A parameter gets the page action's argument of the same name (an id, a body).
    private static async Task<object?> Call(MethodInfo slot, object? controller, IDictionary<string, object?> arguments)
    {
        object?[] values =
        [
            .. slot.GetParameters().Select(parameter => arguments.TryGetValue(parameter.Name!, out object? value) ? value : null),
        ];

        // A slot that needs no data returns its components at once. A slot that gets data returns a Task.
        object? answer = slot.Invoke(controller, values);
        if (answer is not Task task)
            return answer;

        await task;
        return task.GetType().GetProperty("Result")?.GetValue(task);
    }

    // A slot method returns one component, null, or a list.
    // The slot gets its key, its address and its update rules. Nobody writes these by hand.
    // The body a slot was asked with: the value of its [FromBody] parameter. Null: it takes none, or got none.
    internal static object? BodyOf(MethodInfo slot, IDictionary<string, object?> arguments) =>
        slot.GetParameters().FirstOrDefault(parameter => parameter.GetCustomAttribute<FromBodyAttribute>() is not null) is { } parameter
        && arguments.TryGetValue(parameter.Name!, out object? body)
            ? body
            : null;

    internal static PageSlot ToSlot(object? result, string link, MethodInfo method, object? body = null)
    {
        List<UpdateRule> rules = [.. method.GetCustomAttributes().OfType<IUpdateRule>().Select(rule => rule.Rule)];

        List<ComponentData> components = result switch
        {
            IComponent one => [.. new[] { one.Build() }.OfType<ComponentData>()],
            IEnumerable<IComponent?> many => [.. many.Select(component => component?.Build()).OfType<ComponentData>()],
            _ => [],
        };

        // Every component gets its id: the slot address, then its place in the slot.
        ComponentIds.Assign(link, components);

        // A list with more to come gets the address of its next part: this slot, after its last item.
        foreach (IHasNext list in components.Select(component => component.Props).OfType<IHasNext>())
        {
            if (list.After is { } after)
                list.SetNext(new($"{link}{(link.Contains('?') ? '&' : '?')}after={Uri.EscapeDataString(after)}", UriKind.Relative));
        }

        return new()
        {
            // What was asked is part of the key, so the app keeps the results of two searches apart.
            Key = body is null ? KeyOf(link) : [.. KeyOf(link), RuneJson.Write(body)],
            Link = link,
            Body = body,
            Update = rules.Count > 0 ? rules : null,
            Components = components,
        };
    }

    private static Text? TitleOf(PageController page) =>
        page.GetType().GetCustomAttribute<PageAttribute>()?.Title is { } title ? new Text(title) : null;
}
