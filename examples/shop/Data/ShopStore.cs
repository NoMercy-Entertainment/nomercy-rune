// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

namespace Rune.Examples.Shop;

// THE DATA OF THE EXAMPLE SHOP: made up, in memory, the same on every run.

public sealed class ShopStore
{
    /// <summary>How many products one part of a department holds.</summary>
    public const int ProductsPerPart = 24;

    private const int ProductCount = 30;

    private readonly IReadOnlyList<Product> _products =
    [
        .. Enumerable.Range(1, ProductCount).Select(id => new Product(id, $"Product {id:00}", $"{id + 2}.50")),
    ];

    private readonly List<int> _viewed = [2, 1];
    private readonly HashSet<int> _liked = [];
    private readonly List<int> _wishlist = [];
    private readonly List<int> _cart = [4, 5];
    private readonly List<string> _lists = [];
    private int? _featured = 3;

    public IReadOnlyList<Department> Departments { get; } =
    [
        new("garden", "Garden"),
        new("kitchen", "Kitchen"),
        new("tools", "Tools"),
    ];

    public Product? Find(int id) => _products.FirstOrDefault(product => product.Id == id);

    public bool IsLiked(int id) => _liked.Contains(id);

    public bool InWishlist(int id) => _wishlist.Contains(id);

    public Product? Featured() => _featured switch { int id => Find(id), _ => null };

    /// <summary>The sale is over: the featured slot has nothing to show.</summary>
    public void EndSale() => _featured = null;

    public IReadOnlyList<Product> Viewed() => Products(_viewed);

    public IReadOnlyList<Product> InWishlist() => Products(_wishlist);

    public IReadOnlyList<Product> InCart() => Products(_cart);

    /// <summary>The products of one department, one part at a time. "after" is the last product the client has.</summary>
    public ProductPart Department(string departmentId, string? after)
    {
        int start = true switch { _ when int.TryParse(after, out int last) => last, _ => 0 };
        List<Product> rest = [.. _products.Where(product => product.Id > start)];
        List<Product> part = [.. rest.Take(ProductsPerPart)];

        return new(part, (rest.Count > part.Count) switch { true => part[^1].Id.ToString(), false => null });
    }

    public void Like(int id, bool value)
    {
        if (value)
            _liked.Add(id);
        else
            _liked.Remove(id);
    }

    public void ForgetViewed(int id) => _viewed.Remove(id);

    public void AddToWishlist(int id)
    {
        if (!_wishlist.Contains(id))
            _wishlist.Add(id);
    }

    public void RemoveFromWishlist(int id) => _wishlist.Remove(id);

    public void AddToCart(int id) => _cart.Add(id);

    public void RemoveFromCart(int id) => _cart.Remove(id);

    public void CreateList(string name) => _lists.Add(name);

    private IReadOnlyList<Product> Products(IEnumerable<int> ids) => [.. ids.Select(Find).OfType<Product>()];
}
