// Searching and sorting, by the iPad app's rules (LibraryQuery.swift).

/** Ignores case and accents, so "faure" finds "Fauré". */
export const fold = text => (text ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const matches = (search, parts) => {
  const text = fold(parts.join("\n"));
  return fold(search).split(/\s+/).filter(Boolean).every(word => text.includes(word));
};
const byText = (a, b) => fold(a).localeCompare(fold(b), undefined, { numeric: true });

/** scope is "all", "favorites" or a collection's id. */
export function findScores(library, { text = "", scope = "all", sort = "added" } = {}) {
  const members = library.collections.find(c => c.id === scope)?.scoreIDs ?? [];
  return library.scores
    .filter(s => scope === "all" || (scope === "favorites" ? s.favorite : members.includes(s.id)))
    .filter(s => matches(text, [s.title, s.composer, s.arranger, s.instrument, s.key]))
    .sort((a, b) => {
      if (sort === "added" && a.added !== b.added) return b.added - a.added;
      if (sort === "composer") {
        // Scores without a composer go last.
        if (!a.composer !== !b.composer) return a.composer ? -1 : 1;
        if (byText(a.composer, b.composer)) return byText(a.composer, b.composer);
      }
      return byText(a.title, b.title);
    });
}

/** items: songs with their read title, artist and lines. */
export const findSongs = (items, text) => items
  .filter(({ read }) => matches(text, [
    read.title, read.artist, ...read.lines.filter(l => l.kind === "lyrics").map(l => l.lyrics.text),
  ]))
  .sort((a, b) => byText(a.read.title, b.read.title));
