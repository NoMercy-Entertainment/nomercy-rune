# NoMercy.Rune

A server-driven UI engine for ASP.NET Core.

You write a page as one C# class. The server sends the page as data. Every client (web, Android, TV, iOS) reads that data and draws it with its own components.

Rune handles the addresses, the ids, the live updates, and the contract with the clients.

Status: 0.x. The API can still change between minor versions.

## Install

```
dotnet add package NoMercy.Rune
dotnet add package Asp.Versioning.Mvc
```

Requires .NET 10 and ASP.NET Core. A `[Page]` route is `api/v{version}/<route>`, so the app needs API versioning (`Asp.Versioning.Mvc`).

## 1. Add Rune to your app

```csharp
using System.Security.Claims;
using Microsoft.AspNetCore.Mvc;
using NoMercy.Rune;
using NoMercy.Rune.Engine;

WebApplicationBuilder builder = WebApplication.CreateBuilder(args);

builder.Services.AddControllers().AddRune();
builder.Services.AddApiVersioning().AddMvc();

// Your app tells Rune who may do what, and how to reach a user's devices.
builder.Services.AddSingleton<IAccountPermissions, MyPermissions>();
builder.Services.AddSingleton<IChangePublisher, MyPublisher>();
builder.Services.AddSingleton<ShopStore>();

WebApplication app = builder.Build();
app.MapControllers();
app.Run();

public sealed class MyPermissions : IAccountPermissions
{
    public IReadOnlySet<string> For(ClaimsPrincipal user) =>
        user.IsInRole("admin") ? new HashSet<string> { "moderator" } : new HashSet<string>();
}

public sealed class MyPublisher : IChangePublisher
{
    public Task ToUser(string userId, Change change) => Task.CompletedTask;

    public Task ToEveryone(Change change) => Task.CompletedTask;
}
```

- `IAccountPermissions.For(user)` returns your own permission names for a signed-in user, for example `"moderator"`.
- `IChangePublisher` has `ToUser(userId, change)` and `ToEveryone(change)`. Wire it to your own socket (SignalR, WebSocket). Rune calls `ToUser` after a write; `ToEveryone` is for your own code.
- A user id is text: the token subject as it is. An app with Guid ids passes `userId.ToString()`.
- Rune writes its own JSON. You do not need `AddNewtonsoftJson()`.

## 2. Write a component

A component is its schema. It says what data a client gets, never how it looks.

```csharp
public sealed record Product(int Id, string Name, string Price);

// Your own data. Rune does not care where it comes from.
public sealed class ShopStore
{
    private readonly List<Product> _cart = [new(7, "Notebook", "4.50")];

    public IReadOnlyList<Product> InCart() => _cart;

    public void AddToCart(int id) => _cart.Add(new(id, $"Product {id}", "1.00"));
}

public sealed class ProductTile(string thing, Text title, string? price = null) : Component<ProductTile>
{
    public override string Type => "ProductTile";

    public Text Title => title;
    public string? Price => price;

    // The thing this tile shows, for example "product/7".
    public override string? Shows => thing;

    protected override Text? DefaultLabel => title;
}
```

## 3. Write a page

```csharp
// The data a write changes. It names what a slot listens to.
public sealed class Cart;

[Page("cart", Title = "Cart")]
public class CartPage(ShopStore shop) : PageController
{
    [HttpPost("{productId:int}")]
    public Task<WriteAnswer> Add(int productId)
    {
        shop.AddToCart(productId);
        return Changed<Cart>("Added to cart");
    }

    [Slot]
    [UpdateOn<Cart>]
    public IEnumerable<ProductTile> Items() =>
        shop.InCart().Select(p => new ProductTile($"product/{p.Id}", Words.Verbatim(p.Name), p.Price));
}
```

Add `[Authorize]` to the class when the page is for signed-in users.
Run it and `GET /api/v1/cart` answers the page with its slot `Items`.

- `[Page]` gives the page its address.
- `[Slot]` is one part of the page. A client asks for each slot on its own.
- `[UpdateOn<T>]` asks the slot again on a client when a write reports a change to `T`.
- A write returns `Changed<T>` or `Removed<T>`. The answer carries the change to the device that wrote, and Rune calls `IChangePublisher.ToUser` so the other devices of that user get it. Rune never calls `ToEveryone`: call it yourself for data shared by all users.

## Text and languages

`Text` is a translation key. A key must be a constant; a variable fails the build with `RUNE0010`, an analyzer shipped in the package.
A wrapper method can forward its key when the parameter is `[ConstantExpected]`; the compiler then checks the callers (CA1857, a warning unless your project makes it an error). A parameter that the wrapper changes before use is not constant, and `RUNE0010` reports it.

Use `Words.Verbatim(value)` only for data that is never translated, such as a product name. The page language comes from the request's `Accept-Language`.

## Clients

Rune sends plain JSON. The client libraries read it:

- Web: a TypeScript core and a Vue layer.
- Android, TV, iOS: a Kotlin core and a Compose layer.

A client draws each component type with its own look. Rune itself ships no look.

## Links

- Source, examples and the full guide: https://github.com/NoMercy-Entertainment/nomercy-rune
- Licence: Apache-2.0
