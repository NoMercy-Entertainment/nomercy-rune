# NoMercy.Rune

A server-driven UI engine for ASP.NET Core.

You write a page as one C# class. The server sends the page as data. Every client (web, Android, TV, iOS) reads that data and draws it with its own components.

Rune handles the addresses, the ids, the live updates, and the contract with the clients.

Status: 0.x. The API can still change between minor versions.

## Install

```
dotnet add package NoMercy.Rune
```

Requires .NET 10 and ASP.NET Core.

## 1. Add Rune to your app

```csharp
builder.Services
    .AddControllers()
    .AddNewtonsoftJson()
    .AddRune();

// Your app tells Rune who may do what, and how to reach a user's devices.
builder.Services.AddSingleton<IAccountPermissions, MyPermissions>();
builder.Services.AddSingleton<IChangePublisher, MySocketPublisher>();
```

- `IAccountPermissions.For(user)` returns your own permission names for a signed-in user, for example `"moderator"`.
- `IChangePublisher` has `ToUser(userId, change)` and `ToEveryone(change)`. Wire it to your own socket (SignalR, WebSocket).
- A user id is text: the token subject as it is. An app with Guid ids passes `userId.ToString()`.

## 2. Write a component

A component is its schema. It says what data a client gets, never how it looks.

```csharp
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
[Page("cart", Title = "Cart")]
[Authorize]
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
    public ShopRow Items() =>
        new ShopRow()
            .WithTitle("Your cart")
            .WithItems(shop.InCart().Select(p => new ProductTile(p.Shows, Words.Verbatim(p.Name), p.Price)));
}
```

- `[Page]` gives the page its address.
- `[Slot]` is one part of the page. A client asks for each slot on its own.
- `[UpdateOn<T>]` asks the slot again on every client when a write reports a change to `T`.
- A write returns `Changed<T>` or `Removed<T>`. Rune sends the change to the right devices.

## Text and languages

`Text` is a translation key. A key must be a constant; a variable fails the build (rule CA1857, shipped with the package as an analyzer).

Use `Words.Verbatim(value)` only for data that is never translated, such as a product name. The page language comes from the request's `Accept-Language`.

## Clients

Rune sends plain JSON. The client libraries read it:

- Web: a TypeScript core and a Vue layer.
- Android, TV, iOS: a Kotlin core and a Compose layer.

A client draws each component type with its own look. Rune itself ships no look.

## Links

- Source, examples and the full guide: https://github.com/NoMercy-Entertainment/nomercy-rune
- Licence: Apache-2.0
