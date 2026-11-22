// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using NoMercy.Api.Services;
using NoMercy.Components;
using NoMercy.Database.Models;

namespace NoMercy.Api.Navigation;

// WHEN A PAGE HAS SOMETHING TO SHOW. A page names its condition: [ShowWhen<HasMovieLibrary>]
// No movie library: no collections page in the navigation.
// The library kinds are read once per request (SetupService keeps the answer).

public sealed class HasMovieLibrary(SetupService setup) : IPageCondition
{
    public async Task<bool> Holds()
    {
        LibraryKinds has = await setup.LibraryKinds();
        return has.Movies;
    }
}

public sealed class HasVideoLibrary(SetupService setup) : IPageCondition
{
    public async Task<bool> Holds()
    {
        LibraryKinds has = await setup.LibraryKinds();
        return has.Video;
    }
}

public sealed class HasAnimeLibrary(SetupService setup) : IPageCondition
{
    public async Task<bool> Holds()
    {
        LibraryKinds has = await setup.LibraryKinds();
        return has.Anime;
    }
}

public sealed class HasMusicLibrary(SetupService setup) : IPageCondition
{
    public async Task<bool> Holds()
    {
        LibraryKinds has = await setup.LibraryKinds();
        return has.Music;
    }
}
