# Rune

Rune is a server-driven component system for any app.
The server writes a page as a list of components.
Every client reads that list and draws it.

A page is one C# file. You write which parts the page has and where the data comes from.
Rune does the rest: the addresses, the ids, the updates, and the contract with the clients.

Status: 0.x, published on nuget.org as [NoMercy.Rune](https://www.nuget.org/packages/NoMercy.Rune).

## Install

`dotnet add package NoMercy.Rune`

What the host app gives the engine:

- `IAccountPermissions.For(user)`: the app's own permission names for a signed-in user (`"moderator"`). `[ShowFor("moderator")]` and `ClientInfo.Account.Can("moderator")` read them.
- `IChangePublisher`: `ToUser(string userId, change)` and `ToEveryone(change)`, wired to the app's own socket.
- The user id is text: `ClientInfo.Account.Id` is the token subject as it is (`""` when nobody is signed in). An app with Guid ids passes the Guid as text (`userId.ToString()`) and parses it back (`Guid.Parse(ClientInfo.Account.Id)`).

## What is in this repo

| Folder | What it is |
| --- | --- |
| `server/NoMercy.Rune/` | The library (the engine). It builds alone and knows no component. |
| `examples/shop/` | A neutral example app (a shop): its components and pages, what a server author writes. |
| `reference/answers/` | What the server sends for each example and test page, frozen in `reference/reference.lock.tsv`. |
| `tests/` | Plain test components and the abilities page. They prove each ability on plain components. |
| `abilities.tsv` | The list of every ability, and the answer that shows it. |
| `apps/server/` | The dev server. It runs the example and test pages with made-up data. |
| `clients/web/core/` | The web client: reads every answer, with types made from a set's contract file. |
| `clients/web/vue/` | The Vue layer: a registry, page and slot views, and one binding for the four abilities. No looks. |
| `tools/` | The checks and the type generator. Node only (`.mjs`), no packages to install. |

## Check your change

You need the .NET 10 SDK and Node 22 or newer.

```
node tools/check-all.mjs
```

It runs 14 checks in a few seconds. The most important one is the reference check.
It builds the dev server, asks every example and test page again, and compares each answer byte for byte with the frozen answer.

- You changed how the code reads, and not what it does: every check passes.
- You changed what a page sends: the reference check fails. It names the answer and the line.

When the new answer is what you want, accept it as the new reference:

```
node tools/check-reference.mjs --freeze
```

Then look at the diff of `reference/answers/` before you commit. That diff is the change in behaviour.

## Abilities

An ability is something every component can do, on top of what it shows: take a trigger (`on`),
tell a screen reader what it is (`a11y`), take part in focus (`focus`), hold a value (`field`).
Each one is optional and is left out of the answer when it is not set.

A `field` has a type (`FieldTypes`: text, number, date, color and so on) and its rules, so a design kit draws the right input on every platform.

A date, a time or a dateTime has `MinDate` and `MaxDate` (`2026-01-31`, `13:45`, `2026-01-31T13:45:00`), and a number has `Min` and `Max`.
The server refuses the wrong pair when the page is built: `MinDate` on a number, or `Min` on a date.

A parent names the children it takes with `[Accepts(typeof(A), typeof(B))]` on the property that holds them.
No attribute means any component. Any other child throws when the page is built, with the parent, the property and the child in the text.
The contract file lists the wire names as `"accepts"`. The type generator makes a union of them.
A client reads a wrong child as the problem `badChild` and keeps it: the server is the gate, a client only reports.

A component that says what it shows (`WithShows("product/2")`) gets an address of its own: `target`, the link of its slot with `only=product%2F2`.
A change with `updated: ["product/2"]` then asks only that component, and the rest of the slot stays as it is.
The answer 204 means the component is no longer there. More than 4 components in one slot: the client asks the slot one time.
The query names `only` and `after` belong to the library.
A slot that picks at random reads `AskedThing`: its pick must hold the thing that is asked alone, or a component on screen goes away.

The list is `abilities.tsv`: one row for each ability, with the wire path and the answer that shows it.
The answers come from `tests/pages/AbilitiesPage.cs`, built with plain components from `tests/components/`.
`tools/check-abilities.mjs` reads the list and the contract file.

The rule: a new ability needs a row and a test.

## Errors

One error shape: [RFC 9457](https://www.rfc-editor.org/rfc/rfc9457) problem details (it replaces RFC 7807), media type `application/problem+json`.
A failed request (400 or more) has this body. A write that worked is `{ "status": "ok", ... }`; the string `"error"` is not on the wire.

```json
{ "title": "Unprocessable Entity", "status": 422, "detail": "The list was not created", "instance": "/api/v1/lists",
  "traceId": "rune-dev-trace", "errors": [{ "detail": "Give the list a name", "pointer": "#/name" }] }
```

- The server: `Problem.Plain(status, detail)` and `Problem.Invalid(detail, ProblemError.On(field, text))`. The library fills in `instance` and `traceId`.
- `title` and `detail` are plain text in the language of the user. `errors` is the list of the spec, with a JSON Pointer into the body.
- A client reads it with `readProblem` on every failed request, also a 5xx; the object form of `errors` (`{ "name": ["text"] }`) and an unknown extension are read too.
- A body that is no problem details gives the problem `the server answered <status>`. A view of a failed page shows `message`, `detail` and `traceId`; `httpStatus` tells a missing page (404) from a broken one.

## The web client

`clients/web/core/` is a TypeScript package (`@nomercy-entertainment/rune`) with no framework in it.
It holds what every set shares (page, slot, action, the four abilities) and reads any answer against a contract file.
A set's types are generated, never typed:

```
node tools/generate-types.mjs <contract.json> <out.ts>
cd clients/web/core && npm ci && npm run check && npm test
```

The behavior under every view lives once, in plain TypeScript with no DOM and no framework:

- `createPageStore(contract)` holds one page as an immutable snapshot (`page`, `slots`, `problems`).
  `setPage`, `replaceSlot`, `appendNext` and `applyChange` make a new snapshot. `applyChange` returns the slots to load again.
- `createRuneClient({ transport, contract, clock, device })` opens a page, runs the update rules,
  runs an action (`navigate`, `request`, or a kind the app adds), asks the user first when an action has `confirm`, and loads the next part of a list.
- Time and network are passed in: the `transport` and the `clock` are arguments. The package starts no timer and sends no request itself.
- A slow answer that comes after a later one is dropped. A failed load keeps the old content and gives a `retry()`.
- Each ability this proves has a test named with its id in `clients/web/core/test/runtime.test.ts`; `abilities.tsv` points to it.

## The Kotlin client

`clients/kotlin/` is a Gradle build with two Kotlin Multiplatform modules: `core` (`tv.nomercy.rune:rune-core`, no UI) and `compose` (see "The Compose layer").
Both modules build for JVM, iOS and Android (plugin `com.android.kotlin.multiplatform.library` 9.3.3, `compileSdk` 36, `minSdk` 29; the SDK comes from `ANDROID_HOME` or an ignored `local.properties`).
It is the twin of the web core: the same rules, read from the same saved answers, with the same ability ids in the test names.

- `Json.kt`, `Contract.kt`, `Read.kt`, `Rewrite.kt`, `Store.kt`, `Client.kt` are the files of `clients/web/core/src`, in Kotlin.
- `Wire.kt` is generated by `node tools/generate-kotlin.mjs --wire <out.kt>` from `wireShapes` of `clients/web/core/src/wire.ts`.
- A set's types: `node tools/generate-kotlin.mjs <contract.json> <out.kt>` (a data class per component, a sealed `SetComponent`).
- The store gives its snapshot as a `StateFlow`. `transport` is a `suspend` function; the `clock` and the `CoroutineScope` are passed in.
- Run the tests: `node tools/check-kotlin-client.mjs`, or `cd clients/kotlin && ./gradlew --no-daemon :core:jvmTest` (JDK 21).
- A test name cannot hold a dot on the JVM: the ability `update.pageLoad` is the word `update_pageLoad`. `abilities.tsv` has a `kotlin-test` column.

## The Vue layer

`clients/web/vue/` is `@nomercy-entertainment/rune-vue`. It draws any component set from a server answer, and it has no looks:
no color, no size, no component of its own. A kit (buttons, inputs) is built on top of it.

- `createRegistry()` maps a wire name to a Vue view. `fallback(view)` sets the view for an unknown or unusable component.
- `createRune({ client, registry, translate })` is the Vue plugin. `useRune()` gives the three back.
- `RunePage` (prop `link`, slots `loading` and `failed`), `RuneSlot` and `RuneNode` draw the page from the store.
  A prop that holds components becomes a slot of the view with the name of the prop.
- `useAbilities(() => props.props)` gives `{ attrs, listeners, field, state }` for the root element of a view:
  every trigger of `on`, every aria attribute of `a11y`, the focus rules, and the value, rules and errors of a `field`.
  No kit view writes its own listener or aria attribute. The four parts are exported alone: `useInteractions`, `useA11y`, `useFocus`, `useField`.
- A component with `on.submit` is a form scope. Every field under it joins the scope, the nearest one.
  On `submit` the scope checks every field. If one is wrong, it sends nothing, marks the fields and focuses the first.
  If all are right, it runs the action with `{ values }`. The core sends them as the body (`client.run(action, { values })`):
  laid over the `body` of a `request` action by name, or alone when it has no body. A `navigate` action ignores them.
  A disabled field or one with no name is left out; `multiple` gives a list, `toggle` a boolean, `number` and `range` a number.
  Enter in a single-line field sends the form; Enter in a `longText` field does not. A second submit is ignored while one runs (`state.busy`).
- `useActions(actions)` and `useMenu(menu)` give, for each `UiAction`, `{ id, title, icon, image, action, isPrimary, isDestructive, isDisabled, isOn, attrs, listeners, run }`
  and `shortcuts`, one keydown listener for the root: it runs the action whose `key` matches (not from a text field, not when disabled).
  `useMenu` adds `open`, `trigger` (aria-haspopup, aria-expanded) and `list` (Escape closes and gives focus back, arrow keys move).
  `useAbilities` returns both as `actions` and `menu`.
- `createRune` takes an optional `timers: { set, clear }` for the one timer of the layer (long press); it defaults to the timer of the page.
  `@nomercy-entertainment/rune-vue/testing` has `fakeTimers()` (`{ timers, advance(ms) }`), and `mountRune` takes `timers`. No test sleeps.
- `@nomercy-entertainment/rune-vue/testing` has `mountRune({ answer, contract, registry, transport })` for the tests of a kit.
- The tests run in a real headless Chromium (vitest browser mode): `cd clients/web/vue && npm ci && npm run check && npm test`.

The rule: this package has no looks. It names no component and draws no element of its own.

## The Compose layer

`clients/kotlin/compose/` is the module `compose` (`tv.nomercy.rune:rune-compose`): the twin of the Vue layer for phone, TV and desktop.
It uses Compose `runtime`, `foundation` and `ui`, and no material: no color, no size, no component of its own.

- `RuneRegistry` maps a wire name to a composable. `RuneProvider(client, registry, translate, timers)` gives them to the tree; `rune()` reads them.
- `RunePage`, `RuneSlot` and `RuneNode` draw the page from the store. The id of a component is the test tag of its node.
- `rememberAbilities(props)` is the one call of a kit view. It gives `modifier` (triggers, semantics, focus), `field`, `state`, `actions` and `menu`.
- `RuneNode` makes the form scope (`on.submit`) and the focus scope (`group`, `trap`); the rules are those of the Vue layer.
- `RuneSemantics` holds the keys Compose has no property for (`Expanded`, `Busy`, `Current`, `Level`, `LabelledBy` and more). A test or an accessibility adapter reads them.
- `tv.nomercy.rune.compose.testing` has `runRuneTest` and `fakeTimers()` for the tests of a kit. No test sleeps.
- Run the tests: `node tools/check-kotlin-client.mjs` (both modules). They run on the JVM with the Compose test host.

| Trigger | Touch | Remote | Mouse and keyboard |
|---|---|---|---|
| `press` | tap | center key | click, Enter, Space |
| `longPress` | hold | hold the center key | hold the button, hold Enter or Space |
| `secondary` | none | Menu key | right click |
| `hover` | none | none | the pointer enters |
| `swipe:<direction>` | swipe | none | drag over the threshold |
| `focus`, `blur` | none | D-pad | Tab and the arrow keys |

Different from the web, on purpose: the D-pad center key and the Menu key are triggers; a held key is a long press;
with a `longPress` rule, `press` runs on release. Drag and drop works inside the app only. The Android target is not in the build yet.

## Look at the pages

```
dotnet run --project apps/server -- --serve
```

Open http://127.0.0.1:5510 for the list of addresses. The data is fake. There is no login.

## The rules of this repo

1. A person reads one file and understands it.
2. The library stays apart from the code that uses it. `server/NoMercy.Rune/` has no reference to a page, a component or the dev server.
3. A change that drops something a page could do before is a defect.

## Licence

Apache-2.0. See `LICENSE`.
