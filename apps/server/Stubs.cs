// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

// Stand-ins for media server types the example uses but does not define.
// Only for the compile and run check. The data is fixed test data.

namespace NoMercy.Database.Models
{
    // Real: NoMercy.Database.Models.UserData and Library. Here only their names matter (the tags).
    public sealed class UserData;

    public sealed record Library(string Id, string Title, IReadOnlyList<MediaTitle> Latest, string Type = "anime");

    // What kinds of library a user has. Stands for the checks in Services/LibraryNavigation.cs.
    public sealed record LibraryKinds(bool Movies, bool Video, bool Anime, bool Music);

    // How much there is. Stands for the checks in HomeService.cs:227-228 and :328-336.
    public sealed record LibraryCounts(int Libraries, int MusicLibraries, int Titles);

    public sealed record Genre(int Id, string Name, IReadOnlyList<MediaTitle> Titles);

    // Stand-ins for the season and episode rows, with the user's progress joined in.
    public sealed record Season(int ShowId, int Number, IReadOnlyList<Episode> Episodes);

    public sealed record Episode(int Id, int ShowId, int SeasonNumber, int Number, string Title, string? Overview, string? Still, int? Duration, double? Percentage = null);

    // Stand-ins for the music rows. Playlist is here for its name (the data a slot shows).
    public sealed record Artist(string Id, string Name);

    public sealed record Track(string Id, string Name, int Number, int Duration, IReadOnlyList<Artist> Artists, bool IsFavorite = false);

    public sealed record Album(string Id, string Name, string? Cover, IReadOnlyList<Track> Tracks);

    public sealed class Playlist;

    // One part of a long list. After: the last item of this part, when there is more. Null: the end.
    public sealed record Paged<T>(IReadOnlyList<T> Items, string? After);

    // Real: the installed plugins. Here only the name matters (the data a slot shows).
    public sealed class Plugin;

    // Stands for one page a plugin adds to the navigation (today: the plugin browse list).
    public sealed record PluginPage(string PluginId, string Route, string Title);

    // Stands for a Movie or Tv row with the user's progress joined in.
    public sealed record MediaTitle(
        int Id,
        string Type,
        string Title,
        string? Overview,
        int? Year,
        int? Duration,
        string? Poster,
        string? Backdrop,
        double? Percentage = null,
        NoMercy.Components.ContentRating? Rating = null,
        string? Logo = null,
        bool PosterIsTextless = false,
        NoMercy.Components.ColorPalette? Colors = null,
        DateTime? CreatedAt = null,
        string? TitleSort = null,
        int? HaveItems = null,
        int? NumberOfItems = null,
        // The item in "continue watching" is the last episode of its show.
        bool IsLastEpisode = false,
        bool IsFavorite = false
    );
}

namespace NoMercy.Data.Repositories
{
    using NoMercy.Database.Models;

    // Stands for the real HomeRepository. Plain arguments, no ClientInfo.
    public sealed class HomeRepository
    {
        private static readonly NoMercy.Components.ImageColors Purple = new("#6b3fa0", "#b48ee0", "#3a1d66", "#9d8fb3", "#2b2238");

        private static readonly MediaTitle NoGameNoLife = new(
            37136, "tv", "No Game No Life", "Two siblings are sent to a world of games.", 2014, 1420, "/poster-ngnl.jpg", "/backdrop-ngnl.jpg", 42.5,
            Rating: new("TV-14", "US", "/ratings/us-tv-14.svg"),
            Logo: "/logo-ngnl.png",
            PosterIsTextless: true,
            Colors: new(Poster: Purple, Backdrop: Purple),
            CreatedAt: new DateTime(2026, 11, 1, 12, 0, 0, DateTimeKind.Utc),
            TitleSort: "no game no life",
            HaveItems: 12,
            NumberOfItems: 12);

        // A title with only what a title cannot be without: no rating, no logo, no colors.
        private static readonly MediaTitle TheRoom = new(
            17473, "movie", "The Room", "Johnny is a successful banker.", 2003, 5940, "/poster-room.jpg", "/backdrop-room.jpg", 80);

        // The user watched the last episode of this show to 95%. It must not be in "continue watching".
        private static readonly MediaTitle FinishedShow = new(
            9100, "tv", "Finished Test Show", "A made-up show that is watched to the end.", 2020, 1500, "/poster-finished.jpg", "/backdrop-finished.jpg", 95,
            IsLastEpisode: true);

        // Eight made-up titles of one genre: more than a TV row shows.
        private static readonly MediaTitle[] ComedyTitles =
        [
            .. Enumerable.Range(1, 8).Select(number => new MediaTitle(
                9000 + number, "movie", $"Test Comedy {number}", "A made-up title.", 2000 + number, 5400, $"/poster-comedy-{number}.jpg", null)),
        ];

        private readonly List<MediaTitle> _continue = [NoGameNoLife, TheRoom, FinishedShow];

        // Real rule (HomeService.cs:866-868): the last episode of a show, watched 80% or more, is done.
        private static bool IsDone(MediaTitle title) => title is { Type: "tv", IsLastEpisode: true, Percentage: >= 80 };

        // Every query that ran, by name. The run prints it per request.
        public List<string> Queries { get; } = [];

        private T Ran<T>(string query, T result)
        {
            Queries.Add(query);
            return result;
        }

        // Titles a manager deleted. No query gives them any more.
        private readonly HashSet<int> _deleted = [];

        public void Delete(string id) => _deleted.Add(int.Parse(id));

        // The titles this user marked as a favorite.
        private readonly HashSet<int> _liked = [];

        public Task Like(Guid userId, string type, int id, bool value)
        {
            if (value)
                _liked.Add(id);
            else
                _liked.Remove(id);

            return Task.CompletedTask;
        }

        // The watch list is only kept. No query of this example shows it.
        private readonly HashSet<int> _watchList = [];

        public Task WatchList(Guid userId, string type, int id, bool add)
        {
            if (add)
                _watchList.Add(id);
            else
                _watchList.Remove(id);

            return Task.CompletedTask;
        }

        private IReadOnlyList<MediaTitle> Existing(params MediaTitle[] titles) =>
            [.. titles.Where(title => !_deleted.Contains(title.Id)).Select(title => title with { IsFavorite = _liked.Contains(title.Id) })];

        // The test servers with nothing to show. The harness picks one with the "country" header:
        //   ZN: no library.   ZS: libraries, no title found yet.   ZM: music libraries only.
        private bool HasNoTitles(string country) => country is "ZN" or "ZM" || (country == "ZS" && !_scanFoundTitles);

        // The scan of the "ZS" server found its first titles.
        private bool _scanFoundTitles;

        public void ScanFoundTitles() => _scanFoundTitles = true;

        public Task<LibraryCounts> LibraryCounts(Guid userId, string country) =>
            Task.FromResult(Ran("LibraryCounts", country switch
            {
                "ZN" => new LibraryCounts(0, 0, 0),
                "ZS" when !_scanFoundTitles => new LibraryCounts(2, 0, 0),
                "ZM" => new LibraryCounts(1, 1, 0),
                _ => new LibraryCounts(2, 0, 2),
            }));

        public Task<MediaTitle?> RandomTitle(Guid userId, string language, string country) =>
            Task.FromResult(Ran("RandomTitle", country == "ZZ" || HasNoTitles(country) ? null : Existing(NoGameNoLife with { Percentage = null }, TheRoom with { Percentage = null }).FirstOrDefault()));

        public Task<IReadOnlyList<MediaTitle>> ContinueWatching(Guid userId, string language, string country) =>
            Task.FromResult(Ran("ContinueWatching", HasNoTitles(country) ? [] : Existing([.. _continue.Where(title => !IsDone(title))])));

        public Task<IReadOnlyList<Library>> LibrariesWithLatest(Guid userId, string language, string country, int take) =>
            Task.FromResult(Ran<IReadOnlyList<Library>>("LibrariesWithLatest", HasNoTitles(country) ? [] : [new("01HANIME", "Anime", [.. Existing(NoGameNoLife with { Percentage = null }).Take(take)])]));

        public Task<IReadOnlyList<Genre>> GenresWithTitles(Guid userId, string language, string country, int take) =>
            Task.FromResult(Ran<IReadOnlyList<Genre>>($"GenresWithTitles(take {take})", HasNoTitles(country) ? [] :
            [
                new(18, "Drama", [.. Existing(TheRoom with { Percentage = null }).Take(take)]),
                new(35, "Comedy", [.. ComedyTitles.Take(take)]),
            ]));

        public Task<MediaTitle?> Title(Guid userId, string type, int id, string language, string country) =>
            Task.FromResult(Ran("Title", Existing(NoGameNoLife, TheRoom).FirstOrDefault(title => title.Type == type && title.Id == id)));

        public Task<IReadOnlyList<MediaTitle>> SimilarTo(Guid userId, string type, int id, string language, string country) =>
            Task.FromResult(Ran<IReadOnlyList<MediaTitle>>("SimilarTo", [.. Existing(NoGameNoLife, TheRoom).Where(title => title.Id != id)]));

        // One season with three made-up episodes for show 37136. The user is halfway the second one.
        public Task<IReadOnlyList<Season>> SeasonsOf(Guid userId, int showId, string language) =>
            Task.FromResult(Ran<IReadOnlyList<Season>>("SeasonsOf", showId != NoGameNoLife.Id || _deleted.Contains(showId) ? [] :
            [
                new(showId, 1,
                [
                    new(501, showId, 1, 1, "Test Episode One", "A made-up episode.", "/still-501.jpg", 1420, 100),
                    new(502, showId, 1, 2, "Test Episode Two", "A made-up episode.", "/still-502.jpg", 1420, 50),
                    new(503, showId, 1, 3, "Test Episode Three", null, null, 1420),
                ]),
            ]));

        // A hit is a title whose name holds the text.
        public Task<IReadOnlyList<MediaTitle>> Search(Guid userId, string text, string language, string country) =>
            Task.FromResult(Ran<IReadOnlyList<MediaTitle>>("Search", [.. Existing(NoGameNoLife with { Percentage = null }, TheRoom with { Percentage = null }).Where(title => title.Title.Contains(text, StringComparison.OrdinalIgnoreCase))]));

        public Task RemoveContinue(Guid userId, string type, string id)
        {
            _continue.RemoveAll(title => title.Type == type && title.Id.ToString() == id);
            return Task.CompletedTask;
        }
    }

    // Stands for the plugin browse list. One plugin page, not shown on a TV.
    public sealed class PluginRepository
    {
        public Task<IReadOnlyList<PluginPage>> PagesFor(string screen) =>
            Task.FromResult<IReadOnlyList<PluginPage>>(screen == "Tv" ? [] : [new(PluginPageRepository.RadioPluginId, "stations", "Radio stations")]);
    }

    // Stands for the music repository. One made-up album with three tracks. A playlist is only counted.
    public sealed class MusicRepository
    {
        private static readonly Artist TestArtist = new("artist-1", "Test Artist");

        private static readonly Album TestAlbum = new("album-1", "Test Album", "/cover-album-1.jpg",
        [
            new("track-1", "Test Song One", 1, 201, [TestArtist]),
            new("track-2", "Test Song Two", 2, 187, [TestArtist, new("artist-2", "Test Guest")], IsFavorite: true),
            new("track-3", "Test Song Three", 3, 245, [TestArtist]),
        ]);

        public Task<Album?> Album(Guid userId, string id) => Task.FromResult(id == TestAlbum.Id ? TestAlbum : null);

        public List<string> Playlists { get; } = [];

        public Task CreatePlaylist(Guid userId, string name)
        {
            Playlists.Add(name);
            return Task.CompletedTask;
        }
    }

    // Stands for the list of installed plugins and the pages they give.
    public sealed class PluginPageRepository
    {
        public NoMercy.Rune.ComponentPage? Find(string pluginId, string route) =>
            (pluginId, route) == (RadioPluginId, "stations") ? new ExamplePlugin.RadioStationsPage() : null;

        // A made-up id: what the server holds for the install of the radio plugin. Not a name.
        public const string RadioPluginId = "01K0000000000000000000RD01";
    }

    // Stands for the translations of the server (today: Resources/I18N.xml). The English text is the key.
    public sealed class TranslationRepository
    {
        private static readonly Dictionary<string, string> Dutch = new()
        {
            ["Add library"] = "Bibliotheek toevoegen",
            ["Add to favorites"] = "Toevoegen aan favorieten",
            ["Added to favorites"] = "Toegevoegd aan favorieten",
            ["Remove from favorites"] = "Uit favorieten halen",
            ["Removed from favorites"] = "Uit favorieten gehaald",
            // The example shop (examples/shop).
            ["Shop"] = "Winkel",
            ["Product"] = "Product",
            ["Department"] = "Afdeling",
            ["Departments"] = "Afdelingen",
            ["Open"] = "Openen",
            ["Share"] = "Delen",
            ["Recently viewed"] = "Laatst bekeken",
            ["Remove from recently viewed"] = "Uit laatst bekeken halen",
            ["Remove this product from recently viewed?"] = "Dit product uit laatst bekeken halen?",
            ["Removed from recently viewed"] = "Uit laatst bekeken gehaald",
            ["Add to wishlist"] = "Op verlanglijst zetten",
            ["Added to wishlist"] = "Op verlanglijst gezet",
            ["Removed from wishlist"] = "Van verlanglijst gehaald",
            ["Your wishlist"] = "Je verlanglijst",
            ["Cart"] = "Winkelwagen",
            ["Your cart"] = "Je winkelwagen",
            ["Add to cart"] = "In winkelwagen",
            ["Remove from cart"] = "Uit winkelwagen halen",
            ["Removed from cart"] = "Uit winkelwagen gehaald",
            ["New list"] = "Nieuwe lijst",
            ["List created"] = "Lijst gemaakt",
            ["Add to watch list"] = "Toevoegen aan kijklijst",
            ["Anime seasons"] = "Anime-seizoenen",
            ["Anime themes"] = "Anime-thema's",
            ["Are you sure you want to remove this from continue watching?"] = "Weet je zeker dat je dit uit verder kijken wilt halen?",
            ["Ask the server owner to add a library."] = "Vraag de eigenaar van de server om een bibliotheek toe te voegen.",
            ["Collections"] = "Collecties",
            ["Content will appear as it's found. This usually takes a few minutes."] = "Inhoud verschijnt zodra die is gevonden. Dit duurt meestal een paar minuten.",
            ["Continue watching"] = "Verder kijken",
            ["Create your first library to get started."] = "Maak je eerste bibliotheek om te beginnen.",
            ["Favorites"] = "Favorieten",
            ["Genres"] = "Genres",
            ["Home"] = "Home",
            ["Item removed"] = "Item verwijderd",
            ["Latest in {library}"] = "Nieuw in {library}",
            ["More info"] = "Meer info",
            ["More like this"] = "Meer zoals dit",
            ["My lists"] = "Mijn lijsten",
            ["No libraries yet"] = "Nog geen bibliotheken",
            ["Not found"] = "Niet gevonden",
            ["Nothing in this library yet"] = "Nog niets in deze bibliotheek",
            ["Open Music"] = "Muziek openen",
            ["People"] = "Personen",
            ["Play"] = "Afspelen",
            ["Remove from continue watching"] = "Uit verder kijken halen",
            ["Scanning your libraries"] = "Je bibliotheken worden gescand",
            ["Specials"] = "Specials",
            ["This server has music libraries only. Open Music to start listening."] = "Deze server heeft alleen muziekbibliotheken. Open Muziek om te luisteren.",
            ["Title deleted"] = "Titel verwijderd",
            ["Titles appear here when a scan finds them."] = "Titels verschijnen hier zodra een scan ze vindt.",
            ["Your music is in Music"] = "Je muziek staat in Muziek",
            ["Season {number}"] = "Seizoen {number}",
            ["Episode {number}"] = "Aflevering {number}",
            ["Search"] = "Zoeken",
            ["Search for a movie or a show"] = "Zoek een film of een serie",
            ["Type a title to start."] = "Typ een titel om te beginnen.",
            ["Nothing found for {query}"] = "Niets gevonden voor {query}",
            ["Try another title."] = "Probeer een andere titel.",
            ["New playlist"] = "Nieuwe afspeellijst",
            ["Name"] = "Naam",
            ["Create playlist"] = "Afspeellijst maken",
            ["Playlist created"] = "Afspeellijst gemaakt",
            ["The playlist was not created"] = "De afspeellijst is niet gemaakt",
            ["Give the playlist a name"] = "Geef de afspeellijst een naam",
            ["Radio stations"] = "Radiostations",
            ["Remove station"] = "Station verwijderen",
            ["Added to watch list"] = "Toegevoegd aan kijklijst",
            ["Removed from watch list"] = "Van kijklijst gehaald",
            ["Libraries"] = "Bibliotheken",
        };

        // English needs no table: the key is the English text.
        public IReadOnlyDictionary<string, string> Texts(string language) =>
            language == "nl" ? Dutch : new Dictionary<string, string>();
    }

    // Stands for the repository that owns the titles. Deleting a title raises the event, whoever deletes.
    public sealed class LibraryRepository(HomeRepository home, NoMercy.Events.IEventBus events)
    {
        // This test user has an anime library and a movie library, and no music library.
        public Task<IReadOnlyList<Library>> VideoLibrariesOf(Guid userId) =>
            Task.FromResult<IReadOnlyList<Library>>([new("01HANIME", "Anime", [], "anime"), new("01HMOVIES", "Movies", [], "movie")]);

        // Thirty made-up movies: more than one part of a list. The library "01HEMPTY" has none.
        private static readonly MediaTitle[] Movies =
        [
            .. Enumerable.Range(1, 30).Select(number => new MediaTitle(
                9100 + number, "movie", $"Test Movie {number:00}", "A made-up title.", 1990 + number, 5400, $"/poster-movie-{number:00}.jpg", null)),
        ];

        // One part of the list: the titles after "after", and the mark for the next part when there is more.
        public Task<Paged<MediaTitle>> TitlesOf(Guid userId, string libraryId, string? after, int take)
        {
            MediaTitle[] all = libraryId == "01HMOVIES" ? Movies : [];
            MediaTitle[] rest = [.. all.SkipWhile(title => after is not null && title.Id <= int.Parse(after))];
            MediaTitle[] part = [.. rest.Take(take)];

            return Task.FromResult(new Paged<MediaTitle>(part, rest.Length > take ? part[^1].Id.ToString() : null));
        }

        public Task<LibraryKinds> KindsOf(Guid userId) =>
            Task.FromResult(new LibraryKinds(Movies: true, Video: true, Anime: true, Music: false));

        public Task DeleteTitle(string type, string id)
        {
            home.Delete(id);
            return events.PublishAsync(new NoMercy.Events.Library.TitleDeletedEvent(type, id));
        }
    }
}

namespace NoMercy.Events
{
    // Stands for the real IEventBus (src/NoMercy.Events). The real one has PublishAsync<TEvent>.
    // The Subscribe shape here is the stand-in's own.
    public interface IEventBus
    {
        void Subscribe<TEvent>(Func<TEvent, Task> listener);

        Task PublishAsync<TEvent>(TEvent happened);
    }

    public sealed class EventBus : IEventBus
    {
        private readonly List<Delegate> _listeners = [];

        public void Subscribe<TEvent>(Func<TEvent, Task> listener) => _listeners.Add(listener);

        public async Task PublishAsync<TEvent>(TEvent happened)
        {
            foreach (Func<TEvent, Task> listener in _listeners.OfType<Func<TEvent, Task>>())
                await listener(happened);
        }
    }
}

namespace NoMercy.Events.Library
{
    public sealed record TitleDeletedEvent(string Type, string Id);
}

namespace NoMercy.Events.Media
{
    // Stands for the real NoMercy.Events/Media/MediaAddedEvent.cs.
    public sealed record MediaAddedEvent(string Type, string Id);
}
