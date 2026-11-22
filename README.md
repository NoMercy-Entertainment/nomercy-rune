# Rune

Rune is the component system of NoMercy.
The server writes a page as a list of components.
Every client reads that list and draws it.

A page is one C# file. You write which parts the page has and where the data comes from.
Rune does the rest: the addresses, the ids, the updates, and the contract with the clients.

Status: in development. Nothing is published yet.

## What is in this repo

| Folder | What it is |
| --- | --- |
| `server/NoMercy.Rune/` | The library (the engine). It builds alone and knows no component. |
| `reference/components/` | The NoMercy components (`NoMercy.Components`), written on top of the engine. |
| `reference/pages/` | The reference pages: what a server author and a plugin author write. |
| `reference/answers/` | What the server sends for each reference page. 53 answers, frozen in `reference/reference.lock.tsv`. |
| `apps/server/` | The dev server. It runs the reference pages with fake data. |
| `tools/` | The checks. Node only (`.mjs`), no packages to install. |

## Check your change

You need the .NET 10 SDK and Node 22 or newer.

```
node tools/check-all.mjs
```

It runs 10 checks in a few seconds. The most important one is the reference check.
It builds the dev server, asks every reference page again, and compares each answer byte for byte with the frozen answer.

- You changed how the code reads, and not what it does: every check passes.
- You changed what a page sends: the reference check fails. It names the answer and the line.

When the new answer is what you want, accept it as the new reference:

```
node tools/check-reference.mjs --freeze
```

Then look at the diff of `reference/answers/` before you commit. That diff is the change in behaviour.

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
