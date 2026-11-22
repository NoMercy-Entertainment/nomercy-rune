// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

using NoMercy.Components;
using NoMercy.Data.Repositories;
using NoMercy.Database.Models;

namespace NoMercy.Api.Services;

// THE DATA OF ONE TITLE: a show or a movie, by its id. Data only.

public class TitleService(ClientInfo client, HomeRepository repository)
{
    public Task<MediaTitle?> TvShow(int id) => Title("tv", id);

    public Task<MediaTitle?> Movie(int id) => Title("movie", id);

    public Task<IReadOnlyList<MediaTitle>> SimilarToTvShow(int id) => SimilarTo("tv", id);

    public Task<IReadOnlyList<MediaTitle>> SimilarToMovie(int id) => SimilarTo("movie", id);

    public Task<IReadOnlyList<Season>> Seasons(int showId) => repository.SeasonsOf(client.Account.Id, showId, client.Language);

    /// <summary>The titles whose name holds the text.</summary>
    public Task<IReadOnlyList<MediaTitle>> Search(string text) =>
        repository.Search(client.Account.Id, text, client.Language, client.Country);

    public Task Like(string type, int id, bool value) => repository.Like(client.Account.Id, type, id, value);

    public Task WatchList(string type, int id, bool add) => repository.WatchList(client.Account.Id, type, id, add);

    private Task<MediaTitle?> Title(string type, int id) =>
        repository.Title(client.Account.Id, type, id, client.Language, client.Country);

    private Task<IReadOnlyList<MediaTitle>> SimilarTo(string type, int id) =>
        repository.SimilarTo(client.Account.Id, type, id, client.Language, client.Country);
}
