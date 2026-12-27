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
//   5. A slot with [ShowFor] or [When] that does not fit is not processed: not on the page, 204 alone.
//   6. A slot with nothing to show answers 204 alone; on the page it stays, empty, for its next update.

/// <summary>One line in the server startup turns the system on.</summary>
public static class ComponentsSetup
{
    /// <summary>Adds Rune to the app: the client info, the page renderer and the page conventions.</summary>
    /// <param name="mvc">The MVC builder of the app.</param>
    /// <param name="configure">Changes the options of Rune.</param>
    public static IMvcBuilder AddRune(this IMvcBuilder mvc, Action<RuneOptions>? configure = null)
    {
        RuneOptions rune = new();
        configure?.Invoke(rune);

        mvc.Services.AddSingleton(rune);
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
            options.Conventions.Add(new PageConvention(rune));
            options.Filters.Add<PageFilter>();
            options.Filters.Add<RuneJsonFilter>();
        });
    }
}

/// <summary>What a server can set in AddRune(...).</summary>
public sealed class RuneOptions
{
    /// <summary>False: the slot addresses stay out of the API description (Swagger).</summary>
    public bool DescribeSlots { get; set; } = true;

    /// <summary>The keys the views show by themselves ("Close", "Read more"). They travel with every page.</summary>
    public IReadOnlyList<string> Words { get; set; } = [];
}

/// <summary>Gives each slot method its route, and the page its own.</summary>
internal sealed class PageConvention(RuneOptions options) : IControllerModelConvention
{
    public void Apply(ControllerModel controller)
    {
        bool isPage = controller.Attributes.OfType<PageAttribute>().Any();

        // The page of all slots and its words are only for a [Page] that does not write that action itself.
        ActionModel? whole = Given(
            controller: controller,
            name: nameof(PageController.WholePage),
            isPage: isPage,
            sameKind: PageRenderer.ReturnsPage
        );
        ActionModel? words = Given(
            controller: controller,
            name: nameof(PageController.Translations),
            isPage: isPage,
            sameKind: method => method.Name == nameof(PageController.Translations)
        );

        if (!isPage)
            return;

        foreach (ActionModel given in new[] { whole, words }.OfType<ActionModel>())
            TakeSlotParameters(controller, given);

        // The page comes before its slots in the API description, as a page action you write does.
        if (whole is not null && controller.Actions.Remove(whole))
            controller.Actions.Insert(0, whole);

        RouteSlots(controller);
    }

    // The action the library gives every page under this name. Gone (null) when the class is no page,
    // or when it writes an action of that kind itself.
    private static ActionModel? Given(
        ControllerModel controller,
        string name,
        bool isPage,
        Func<MethodInfo, bool> sameKind
    )
    {
        ActionModel? given = controller.Actions.FirstOrDefault(action =>
            action.ActionMethod.DeclaringType == typeof(PageController)
            && action.ActionMethod.Name == name
        );
        if (given is null)
            return null;

        bool written = controller.Actions.Any(action =>
            action != given && sameKind(action.ActionMethod)
        );
        if (isPage && !written)
            return given;

        controller.Actions.Remove(given);
        return null;
    }

    // An action the library gives takes what the slots take (an id, "after"): MVC binds each by name, and describes it.
    private static void TakeSlotParameters(ControllerModel controller, ActionModel given)
    {
        foreach (
            ParameterModel wanted in controller
                .Actions.Where(action => PageRenderer.IsSlot(action.ActionMethod))
                .SelectMany(action => action.Parameters)
        )
        {
            if (given.Parameters.All(parameter => parameter.ParameterName != wanted.ParameterName))
                given.Parameters.Add(new(wanted) { Action = given });
        }
    }

    private void RouteSlots(ControllerModel controller)
    {
        foreach (ActionModel action in controller.Actions)
        {
            if (!PageRenderer.IsSlot(action.ActionMethod))
                continue;

            string? own = action.Attributes.OfType<SlotAttribute>().FirstOrDefault()?.Address;

            // "/shelves/latest" is a full address. Anything else comes after the page route.
            string route = own switch
            {
                not null when own.StartsWith('/') => "/api/v{version:apiVersion}" + own,
                _ => own ?? action.ActionName,
            };

            if (!options.DescribeSlots)
                action.ApiExplorer.IsVisible = false;

            // For the API description (Swagger): a slot method returns a component, the answer is a slot.
            action.Filters.Add(
                new ProducesResponseTypeAttribute(typeof(PageSlot), StatusCodes.Status200OK)
            );
            action.Filters.Add(new ProducesResponseTypeAttribute(StatusCodes.Status204NoContent));
            action.Filters.Add(
                new ProducesResponseTypeAttribute(typeof(Problem), StatusCodes.Status404NotFound)
            );

            // A slot is asked with GET. A slot that takes a body (a search, a filter) is also asked with QUERY.
            bool takesBody = action.Parameters.Any(parameter =>
                parameter.Attributes.OfType<FromBodyAttribute>().Any()
            );
            string[] verbs = takesBody switch
            {
                true => [HttpMethods.Get, HttpMethods.Query],
                false => [HttpMethods.Get],
            };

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
    public async Task OnActionExecutionAsync(
        ActionExecutingContext context,
        ActionExecutionDelegate next
    )
    {
        // Keep the arguments of the action, so Page(...) can hand them to the slots.
        if (context.Controller is PageController page)
            page.Arguments = context.ActionArguments;

        MethodInfo? method = (context.ActionDescriptor as ControllerActionDescriptor)?.MethodInfo;
        bool askedAlone = method is not null && PageRenderer.IsSlot(method);
        string link = PageRenderer.LinkOf(context.HttpContext);
        ClientInfo? client = null;

        if (askedAlone)
        {
            client = context.HttpContext.RequestServices.GetRequiredService<ClientInfo>();
            IActionResult? refused = await RefusalOf(context, method!, client);

            if (refused is not null)
            {
                context.Result = refused;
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
        if (askedAlone)
            AnswerAsSlot(done, context.ActionArguments, method!, link, client);
    }

    // By a screen or a route it is not for, the method is not processed: 204.
    // On a page about a thing that does not exist: 404, the same as the page itself.
    private static async Task<IActionResult?> RefusalOf(
        ActionExecutingContext context,
        MethodInfo method,
        ClientInfo client
    )
    {
        if (!PageRenderer.Runs(method, client, context.RouteData.Values))
            return new NoContentResult();

        if (await PageRenderer.PageIsMissing(context.Controller, method, context.ActionArguments))
            return PageRenderer.NotFound();

        return null;
    }

    private static void AnswerAsSlot(
        ActionExecutedContext done,
        IDictionary<string, object?> arguments,
        MethodInfo method,
        string link,
        ClientInfo? client
    )
    {
        if (done.Result is not ObjectResult answer || answer.Value is PageSlot)
            return;

        PageSlot slot = PageRenderer.ToSlot(
            result: answer.Value,
            link: link,
            method: method,
            body: PageRenderer.BodyOf(method, arguments),
            client: client,
            asked: SlotQuery.Of(done.HttpContext)
        );

        // Nothing to show now: 204. The page that holds the slot keeps it, empty, for its next update.
        if (slot.Components.Count == 0)
            done.Result = new NoContentResult();
        else
            done.Result = new OkObjectResult(slot);
    }
}

internal sealed class PageNotFound : Exception;

/// <summary>Builds the answer of a page or of one slot for the client that asks.</summary>
/// <param name="client">The client that asks.</param>
public sealed class PageRenderer(ClientInfo client)
{
    /// <summary>The whole page: every slot, in the order given.</summary>
    public Task<PageAnswer> Page(
        PageController page,
        Delegate[] slots,
        IDictionary<string, object?> arguments
    ) => Page(page, [.. slots.Select(slot => (slot.Method, slot.Target))], arguments);

    /// <summary>The whole page of a class without a page action: every slot, in file order.</summary>
    public Task<PageAnswer> WholePage(
        PageController page,
        IDictionary<string, object?> arguments
    ) => Page(page, [.. SlotsOf(page).Select(slot => (slot, (object?)page))], arguments);

    private async Task<PageAnswer> Page(
        PageController page,
        (MethodInfo Method, object? Target)[] slots,
        IDictionary<string, object?> arguments
    )
    {
        // A slot address comes after the route of the controller: [Page("setup")] + [Slot("navigation/main")].
        string pageLink = LinkOf(page.HttpContext);
        // A page with an id: [Page("book/{id}")] + the id of this request -> /book/42
        string controllerLink = PageLink.Of(page.GetType(), page.RouteData.Values).OriginalString;
        List<PageSlot> answer = [];

        foreach ((MethodInfo Method, object? Target) slot in slots)
        {
            // First the check, then the call. A slot that is not for this screen never runs:
            // its method is not called, so its database query is not made.
            if (!Runs(slot.Method, client, page.RouteData.Values))
                continue;

            object? result = await Call(slot.Method, slot.Target, arguments);
            PageSlot filled = ToSlot(
                result: result,
                link: LinkOf(controllerLink, slot.Method) + QueryOf(page.HttpContext),
                method: slot.Method,
                body: BodyOf(slot.Method, arguments),
                client: client,
                asked: SlotQuery.Of(page.HttpContext) with
                {
                    OnlyThing = null,
                }
            );

            // The slot the page is about has nothing: the page does not exist. Stop here.
            if (IsMissing(filled, slot.Method))
                throw new PageNotFound();

            answer.Add(filled);
        }

        // A page about one thing (a route with an id) where no slot found anything: that thing does not exist.
        if (
            IsAboutOneThing(page)
            && answer.Count > 0
            && answer.All(slot => slot.Components.Count == 0)
        )
            throw new PageNotFound();

        return new()
        {
            Key = KeyOf(pageLink),
            Title = TitleOf(page),
            Slots = answer,
            Words = WordsOf(page, answer),
        };
    }

    // The table holds every state of every slot, so a slot that loads again later needs no words of its own.
    private Translations? WordsOf(PageController page, IReadOnlyList<PageSlot> built)
    {
        IServiceProvider services = page.HttpContext.RequestServices;
        IEnumerable<string> own = PageWords.Declared(page.GetType())
            ?? built.SelectMany(slot => slot.Components).SelectMany(PageWords.In);
        IEnumerable<string> ofViews = services.GetService<RuneOptions>()?.Words ?? [];

        return AnswerWords.Of(
            own.Concat(ofViews),
            services.GetService<IPageTexts>(),
            client.Language
        );
    }

    /// <summary>The words of a page: every [Words] mark, and every text of the slots as built for this request.</summary>
    public async Task<Translations> Translations(
        PageController page,
        IDictionary<string, object?> arguments
    )
    {
        // A page built with the generator has its words in a table: no slot is built.
        IReadOnlyList<string> keys = PageWords.Declared(page.GetType())
            ?? await WordsOfBuiltSlots(page, arguments);

        IPageTexts? texts = page.HttpContext.RequestServices.GetService<IPageTexts>();

        return AnswerWords.Of(keys, texts, client.Language)
            ?? new() { Language = client.Language, Texts = new Dictionary<string, string>() };
    }

    // The way for a page without a table (built against an older Rune): build each slot and read its words.
    private async Task<IReadOnlyList<string>> WordsOfBuiltSlots(
        PageController page,
        IDictionary<string, object?> arguments
    )
    {
        List<string> keys = [];

        foreach (MethodInfo slot in SlotsOf(page))
        {
            // The marks count for every screen: the app asks once, and a slot can load again later.
            keys.AddRange(
                slot.GetCustomAttributes<WordsAttribute>().SelectMany(words => words.Keys)
            );
            keys.AddRange(PageWords.OfType(PageWords.ComponentOf(slot.ReturnType)));

            if (!Runs(slot, client, page.RouteData.Values))
                continue;

            try
            {
                object? result = await Call(slot, page, arguments);
                PageSlot built = ToSlot(
                    result: result,
                    link: string.Empty,
                    method: slot,
                    client: client
                );
                keys.AddRange(built.Components.SelectMany(PageWords.In));
            }
            catch (Exception)
            {
                // A slot that cannot be built here (no such thing, no body) still has its marks.
                continue;
            }
        }

        return keys;
    }

    // /api/v1/home/continue -> /home/continue
    // /api/v1/search/Results?query=game -> /search/Results?query=game
    // What the user asked for is part of the address. "after" and "only" are not: they name a part of the same slot.
    internal static string LinkOf(HttpContext http) =>
        "/"
        + string.Join(
            '/',
            http.Request.Path.Value!.Split('/', StringSplitOptions.RemoveEmptyEntries).Skip(2)
        )
        + QueryOf(http);

    internal static string QueryOf(HttpContext http)
    {
        HashSet<string> notAddress =
        [
            SlotQuery.After,
            SlotQuery.Only,
            .. http
                .RequestServices.GetServices<IOldClientDevice>()
                .SelectMany(reader => reader.QueryKeys),
        ];
        IEnumerable<string> asked = http
            .Request.Query.Where(pair => !notAddress.Contains(pair.Key))
            .OrderBy(pair => pair.Key, StringComparer.Ordinal)
            .Select(pair =>
                $"{Uri.EscapeDataString(pair.Key)}={Uri.EscapeDataString(pair.Value.ToString())}"
            );

        return string.Join('&', asked) switch
        {
            { Length: > 0 } query => "?" + query,
            _ => string.Empty,
        };
    }

    /// <summary>
    /// A page that a plugin gives: a ComponentPage with [Slot] methods, built with the same Component builders.
    /// Every slot is marked with the plugin. One slot name: only that slot, as when it is asked alone.
    /// </summary>
    public async Task<PageAnswer> PluginPage(
        ComponentPage page,
        string plugin,
        Uri mount,
        HttpContext http
    )
    {
        page.AskedBy(client, mount);
        string link =
            "/"
            + string.Join(
                '/',
                http.Request.Path.Value!.Split('/', StringSplitOptions.RemoveEmptyEntries).Skip(2)
            );
        List<PageSlot> slots = [];

        foreach (MethodInfo slot in SlotsOf(page))
        {
            if (IsForThisScreen(slot, client))
                slots.Add(
                    ToSlot(
                        result: await Call(slot, page, NoArguments),
                        link: LinkOf(link, slot),
                        method: slot,
                        client: client
                    ) with
                    {
                        Plugin = plugin,
                    }
                );
        }

        return new()
        {
            Key = KeyOf(link),
            Title = page.GetType().GetCustomAttribute<PageAttribute>()?.Title switch
            {
                { } title => new Text(title),
                _ => null,
            },
            Slots = slots,
        };
    }

    /// <summary>One slot of a plugin page, asked alone. Null: the page has no slot with that name.</summary>
    public async Task<PageSlot?> PluginSlot(
        ComponentPage page,
        string plugin,
        Uri mount,
        string name,
        HttpContext http
    )
    {
        page.AskedBy(client, mount);
        MethodInfo? slot = SlotsOf(page)
            .FirstOrDefault(method =>
                (method.GetCustomAttribute<SlotAttribute>()?.Address ?? method.Name) == name
            );
        if (slot is null)
            return null;

        string link =
            "/"
            + string.Join(
                '/',
                http.Request.Path.Value!.Split('/', StringSplitOptions.RemoveEmptyEntries).Skip(2)
            );
        object? result = null;

        if (IsForThisScreen(slot, client))
            result = await Call(slot, page, NoArguments);

        return ToSlot(
            result: result,
            link: link,
            method: slot,
            client: client,
            asked: SlotQuery.Of(http)
        ) with
        {
            Plugin = plugin,
        };
    }

    private static readonly Dictionary<string, object?> NoArguments = [];

    // The slots of a page by their Order, then as they are written in the file.
    private static IEnumerable<MethodInfo> SlotsOf(object page) =>
        page.GetType()
            .GetMethods()
            .Where(IsSlot)
            .OrderBy(method => method.GetCustomAttribute<SlotAttribute>()?.Order ?? 0)
            .ThenBy(method => method.MetadataToken);

    // The address of a slot: its own full address, or the page address plus its part.
    internal static string LinkOf(string pageLink, MethodInfo method)
    {
        string? address = method.GetCustomAttribute<SlotAttribute>()?.Address;

        return address switch
        {
            not null when address.StartsWith('/') => address,
            _ => $"{pageLink}/{address ?? method.Name}",
        };
    }

    // /home/continue -> ["home", "continue"]
    // /search/Results?query=game -> ["search", "Results", "query=game"]
    private static string[] KeyOf(string link) =>
        link.Split(['/', '?', '&'], StringSplitOptions.RemoveEmptyEntries);

    internal static bool IsMissing(PageSlot slot, MethodInfo method) =>
        slot.Components.Count == 0
        && method.GetCustomAttribute<NotFoundWhenEmptyAttribute>() is not null;

    /// <summary>
    /// For a slot asked alone: does the thing the page is about exist?
    /// The library runs the page's [NotFoundWhenEmpty] slot first. Nothing in it: the whole page is 404.
    /// </summary>
    internal static async Task<bool> PageIsMissing(
        object controller,
        MethodInfo asked,
        IDictionary<string, object?> arguments
    )
    {
        IEnumerable<MethodInfo> subjects = controller
            .GetType()
            .GetMethods()
            .Where(method =>
                method != asked
                && method.GetCustomAttribute<NotFoundWhenEmptyAttribute>() is not null
            );

        foreach (MethodInfo subject in subjects)
        {
            object? result = await Call(subject, controller, arguments);
            if (IsMissing(ToSlot(result, string.Empty, subject), subject))
                return true;
        }

        return false;
    }

    /// <summary>The one answer for a thing that does not exist: 404.</summary>
    internal static NotFoundObjectResult NotFound() =>
        new(Problem.Plain(StatusCodes.Status404NotFound, "Not found"));

    internal static bool IsSlot(MethodInfo method) =>
        method.GetCustomAttribute<SlotAttribute>() is not null;

    internal static bool ReturnsPage(MethodInfo method) =>
        method.ReturnType == typeof(PageAnswer) || method.ReturnType == typeof(Task<PageAnswer>);

    internal static bool IsForThisScreen(MethodInfo method, ClientInfo client) =>
        method.GetCustomAttributes<ShowForAttribute>().All(showFor => showFor.Fits(client));

    // A slot runs for the screens of its [ShowFor] and the route values of its [When].
    internal static bool Runs(
        MethodInfo method,
        ClientInfo client,
        IDictionary<string, object?> route
    ) =>
        IsForThisScreen(method, client)
        && method.GetCustomAttributes<WhenAttribute>().All(when => when.Fits(route));

    private static bool IsAboutOneThing(PageController page) =>
        page.GetType().GetCustomAttribute<PageAttribute>()?.Route.Contains('{') ?? false;

    // Calls a slot method. A parameter gets the page action's argument of the same name (an id, a body).
    private static async Task<object?> Call(
        MethodInfo slot,
        object? controller,
        IDictionary<string, object?> arguments
    )
    {
        object?[] values =
        [
            .. slot.GetParameters().Select(parameter => ArgumentOf(arguments, parameter.Name!)),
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
    internal static object? BodyOf(MethodInfo slot, IDictionary<string, object?> arguments)
    {
        ParameterInfo? fromBody = slot.GetParameters()
            .FirstOrDefault(parameter =>
                parameter.GetCustomAttribute<FromBodyAttribute>() is not null
            );

        if (fromBody is null)
            return null;

        return ArgumentOf(arguments, fromBody.Name!);
    }

    private static object? ArgumentOf(IDictionary<string, object?> arguments, string name)
    {
        arguments.TryGetValue(name, out object? value);

        return value;
    }

    internal static PageSlot ToSlot(
        object? result,
        string link,
        MethodInfo method,
        object? body = null,
        ClientInfo? client = null,
        SlotQuery? asked = null
    )
    {
        List<UpdateRule> rules =
        [
            .. method.GetCustomAttributes().OfType<IUpdateRule>().Select(rule => rule.Rule),
        ];

        // Read the list once: a lazy list makes new components each time it is read.
        List<IComponent> made = result switch
        {
            IComponent one => [one],
            IEnumerable<IComponent?> many => [.. many.OfType<IComponent>()],
            _ => [],
        };

        if (client is not null)
        {
            foreach (IForClient fits in made.OfType<IForClient>())
                fits.For(client);
        }

        List<ComponentData> components =
        [
            .. made.Select(component => component.Build()).OfType<ComponentData>(),
        ];

        // Every component gets its id: the slot address, then its place in the slot.
        ComponentIds.Assign(link, components);
        ComponentTargets.Assign(link, asked?.AfterCursor, components);

        // A list with more to come gets the address of its next part: this slot, after its last item.
        foreach (
            IHasNext list in components.Select(component => component.Props).OfType<IHasNext>()
        )
        {
            if (list.After is { } after)
                list.SetNext(new(SlotQuery.With(link, SlotQuery.After, after), UriKind.Relative));
        }

        // One thing asked alone: only what shows it goes out, with the id it has in the whole slot.
        if (asked?.OnlyThing is { } thing)
            components = [.. ComponentTargets.Only(thing, components)];

        return new()
        {
            // What was asked is part of the key, so the app keeps the results of two searches apart.
            Key = body switch
            {
                null => KeyOf(link),
                _ => [.. KeyOf(link), RuneJson.Write(body)],
            },
            Link = link,
            Body = body,
            Update = (rules.Count > 0) switch
            {
                true => rules,
                false => null,
            },
            Components = components,
        };
    }

    private static Text? TitleOf(PageController page) =>
        page.GetType().GetCustomAttribute<PageAttribute>()?.Title switch
        {
            _ when page.PageTitle is { } own => own,
            { } title => new Text(title),
            _ => null,
        };
}
