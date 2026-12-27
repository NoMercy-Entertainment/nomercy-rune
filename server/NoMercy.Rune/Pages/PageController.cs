// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using System.Diagnostics.CodeAnalysis;
using System.Reflection;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.DependencyInjection;
using NoMercy.Rune.Engine;

namespace NoMercy.Rune;

/// <summary>
/// The base class of every controller that works with components.
/// It gives ClientInfo, and the answers of a write: Removed, Changed, Done.
/// </summary>
public abstract class ComponentController : ControllerBase
{
    /// <summary>
    /// Who asks, and on what device. It is there in every method, like Request and User.
    /// The same object is injected into the services of this request.
    /// </summary>
    protected ClientInfo ClientInfo => HttpContext.RequestServices.GetRequiredService<ClientInfo>();

    /// <summary>Stops the work when the client goes away. Pass it to every query.</summary>
    protected CancellationToken Aborted => HttpContext.RequestAborted;

    /// <summary>The one thing asked alone ("product/2"), or null. A random pick must hold it: the client shows it already.</summary>
    protected string? AskedThing => SlotQuery.Of(HttpContext).OnlyThing;

    /// <summary>
    /// One thing is gone. The client takes its component out of every slot with [UpdateOn&lt;TData&gt;]. No reload.
    ///   return await Removed&lt;CartItem&gt;("Item removed", $"product/{id}");
    /// </summary>
    protected Task<WriteAnswer> Removed<TData>([ConstantExpected] string message, string shows) =>
        Answer(message, Change.RemovedFrom<TData>(shows));

    /// <summary>
    /// One thing changed: a like, a rating. Every component that shows that thing loads again. Nothing else does.
    ///   return await Updated("Added to favorites", $"product/{id}");
    /// </summary>
    protected Task<WriteAnswer> Updated([ConstantExpected] string message, string shows) =>
        Answer(message, Change.UpdatedThing(shows));

    /// <summary>
    /// The data changed in a way the client cannot apply itself. Every slot with [UpdateOn&lt;TData&gt;] loads again.
    ///   return await Changed&lt;Basket&gt;("Basket emptied");
    /// </summary>
    protected Task<WriteAnswer> Changed<TData>([ConstantExpected] string message) =>
        Answer(message, Change.Of<TData>());

    /// <summary>A write that changed nothing a component shows.</summary>
    protected Task<WriteAnswer> Done([ConstantExpected] string message) =>
        Task.FromResult(new WriteAnswer { Message = message });

    /// <summary>
    /// The user typed something wrong. 422, with a text for the field. Nothing was written.
    ///   return Invalid("The list was not created", "name", "Give the list a name");
    /// </summary>
    protected ActionResult<WriteAnswer> Invalid(string message, string field, string error) =>
        // Qualified: inside a controller, "Problem" is the method of ControllerBase.
        UnprocessableEntity(NoMercy.Rune.Problem.Invalid(message, ProblemError.On(field, error)));

    // The same change goes to this device (in the answer) and to the user's other devices (over the socket).
    private async Task<WriteAnswer> Answer(string message, Change change)
    {
        await HttpContext
            .RequestServices.GetRequiredService<IChangePublisher>()
            .ToUser(ClientInfo.Account.Id, change);

        return new() { Message = message, Change = change };
    }
}

/// <summary>
/// The base class of a page. It adds one thing: Page(...).
/// </summary>
public abstract class PageController : ComponentController
{
    /// <summary>The title of a page about one thing, set by the slot that reads it; it wins over [Page(Title = ...)].</summary>
    protected internal Text? PageTitle { get; protected set; }

    /// <summary>
    /// The whole page: the slots in this order. You pass the methods, not their results.
    /// The library calls each one, leaves out what is not for this device,
    /// and gives each slot its key, its address and its update rules.
    /// </summary>
    protected Task<PageAnswer> Page(params Delegate[] slots) =>
        HttpContext.RequestServices.GetRequiredService<PageRenderer>().Page(this, slots, Arguments);

    /// <summary>Every slot of this class, in file order. A page with its own page action does not get this one.</summary>
    [HttpGet]
    public Task<PageAnswer> WholePage() =>
        HttpContext.RequestServices.GetRequiredService<PageRenderer>().WholePage(this, Arguments);

    /// <summary>The words of this page in the language of the request. A page with its own "translations" action keeps that one.</summary>
    [HttpGet("translations")]
    public Task<Translations> Translations() =>
        HttpContext
            .RequestServices.GetRequiredService<PageRenderer>()
            .Translations(this, Arguments);

    // The arguments of the page action (an id, a body). Page(...) hands them to the slots by name.
    internal IDictionary<string, object?> Arguments { get; set; } =
        new Dictionary<string, object?>();
}

/// <summary>
/// The base class of a page that a plugin gives. It is not a controller: the server serves it.
/// It is written like a page of the server: [Page], [Slot], [UpdateOn], and the same Component builders.
/// It knows who asks, like a page of the server does.
/// </summary>
public abstract class ComponentPage
{
    /// <summary>Who asks, and on what device. The library fills it in before it calls a slot.</summary>
    protected ClientInfo ClientInfo { get; private set; } = null!;

    /// <summary>
    /// The link to a page of this plugin, from that page's own [Page] route. The plugin types no address:
    ///   LinkTo&lt;RadioStationPage&gt;(station.Id)  ->  /plugins/01K0000000000000000000RD01/stations/station-1
    /// The first part is not the plugin's to choose. The server gives it, from its own record of the install.
    /// </summary>
    protected Uri LinkTo<TPage>(params object[] ids)
        where TPage : ComponentPage =>
        new(
            _mount.OriginalString.TrimEnd('/')
                + ApiLink.Fill(typeof(TPage).GetCustomAttribute<PageAttribute>()!.Route, ids),
            UriKind.Relative
        );

    // Where the server serves this plugin: /plugins/01K0000000000000000000RD01. The plugin cannot set it.
    private Uri _mount = null!;

    internal void AskedBy(ClientInfo client, Uri mount) => (ClientInfo, _mount) = (client, mount);
}

/// <summary>
/// Tells other devices what happened to the data. The app plugs its event bus and its socket in here.
/// Rune calls ToUser after a write, for the user who made it. ToEveryone is for the app to call.
/// </summary>
public interface IChangePublisher
{
    /// <summary>Data of one user, such as a saved item. To the devices of that user. userId is Account.Id: text.</summary>
    Task ToUser(string userId, Change change);

    /// <summary>Shared data, such as the product list. To every client.</summary>
    Task ToEveryone(Change change);
}
