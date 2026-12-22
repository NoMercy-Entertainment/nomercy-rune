// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

namespace NoMercy.Rune;

/// <summary>
/// The words of one page, written at compile time by the generator that ships with this package.
/// The class is generated; nobody writes it. The engine reads it, so a words request builds no slot.
/// </summary>
public interface IPageWords
{
    /// <summary>Every translation key the page can send, sorted, without duplicates.</summary>
    static abstract IReadOnlyList<string> PageWords { get; }
}

/// <summary>Names the generated word table of a page, by the full name of the page class. The generator writes it.</summary>
[AttributeUsage(AttributeTargets.Assembly, AllowMultiple = true)]
public sealed class PageWordTableAttribute(string page, Type table) : Attribute
{
    /// <summary>The full name of the page class.</summary>
    public string Page => page;

    /// <summary>The generated class that holds the words of the page.</summary>
    public Type Table => table;
}
