import test from "node:test";
import assert from "node:assert/strict";
import { normalizeNbcTeamName, parseNbcSquads } from "../scripts/nbc-squad-parser.mjs";

test("normalizes Türkiye to the dataset's Turkey team", () => {
  assert.equal(normalizeNbcTeamName("Türkiye"), "turkey");
  assert.equal(normalizeNbcTeamName("Turkey"), "turkey");
});

test("parses players both with and without a club in parentheses", () => {
  const html = [
    "<article>",
    "<h2>Colombia</h2>",
    "<p>Goalkeepers: David Ospina (Atlético Nacional), Camilo Vargas</p>",
    "<p>Defenders: Daniel Muñoz (Crystal Palace)</p>",
    "<h2>Jordan</h2>",
    "<p>Forwards: Musa Al-Taamari, Yazan Al-Naimat (Al-Arabi)</p>",
    "</article>"
  ].join("");
  const parsed = parseNbcSquads(html, ["Colombia", "Jordan"]);
  assert.deepEqual(parsed.get("Colombia"), [
    { name: "David Ospina", club: "Atlético Nacional", position: "GK" },
    { name: "Camilo Vargas", club: null, position: "GK" },
    { name: "Daniel Muñoz", club: "Crystal Palace", position: "DF" }
  ]);
  assert.deepEqual(parsed.get("Jordan"), [
    { name: "Musa Al-Taamari", club: null, position: "FW" },
    { name: "Yazan Al-Naimat", club: "Al-Arabi", position: "FW" }
  ]);
});

test("maps the Türkiye heading and does not absorb page footer or related content", () => {
  const html = [
    "<article>",
    "<h2>Türkiye</h2>",
    "<p>Goalkeepers: Altay Bayındır (Manchester United)</p>",
    "<h2>Uzbekistan</h2>",
    "<p>Goalkeepers: Utkir Yusupov (Navbahor)</p>",
    "<h2>More from NBC Sports</h2>",
    "<p>Taboola recommendations, window.document, function tracking() { return true; }</p>",
    "</article>",
    "<footer><p>Advertisement and site navigation</p></footer>"
  ].join("");
  const parsed = parseNbcSquads(html, ["Turkey", "Uzbekistan"]);
  assert.equal(parsed.get("Turkey").length, 1);
  assert.deepEqual(parsed.get("Uzbekistan"), [
    { name: "Utkir Yusupov", club: "Navbahor", position: "GK" }
  ]);
  assert.equal([...parsed.values()].flat().some(row => /taboola|document|tracking|advertisement/i.test(row.name)), false);
});

test("prefers the article containing team headings over related-story cards", () => {
  const html = [
    "<article><h2>Related story</h2><p>Goalkeepers: Fake Player (Fake FC)</p></article>",
    "<article><h2>South Korea</h2><p>Midfielders: Lee Kang-in (Paris Saint-Germain)</p></article>"
  ].join("");
  const parsed = parseNbcSquads(html, ["South Korea"]);
  assert.deepEqual(parsed.get("South Korea"), [
    { name: "Lee Kang-in", club: "Paris Saint-Germain", position: "MF" }
  ]);
});
