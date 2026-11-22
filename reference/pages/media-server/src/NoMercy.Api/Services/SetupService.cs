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

// THE DATA OF THE APP SETUP. Data only.

public class SetupService(ClientInfo client, LibraryRepository libraries, PluginRepository plugins, TranslationRepository translations)
{
    /// <summary>Every text of the server in the language of the app. The English text is the key.</summary>
    public IReadOnlyDictionary<string, string> Texts() => translations.Texts(client.Language);

    /// <summary>The video libraries this user may see, in their order.</summary>
    public Task<IReadOnlyList<Library>> VideoLibraries() => libraries.VideoLibrariesOf(client.Account.Id);

    /// <summary>
    /// What kinds of library this user has: movies, video, anime, music.
    /// Asked many times in one request (once per page in the navigation). Read once.
    /// </summary>
    public Task<LibraryKinds> LibraryKinds() => _kinds ??= libraries.KindsOf(client.Account.Id);

    private Task<LibraryKinds>? _kinds;

    /// <summary>The pages the enabled plugins add to the navigation, for this screen.</summary>
    public Task<IReadOnlyList<PluginPage>> PluginPages() => plugins.PagesFor(client.Device.Screen.ToString());
}
