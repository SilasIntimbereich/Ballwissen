import test from "node:test";
import assert from "node:assert/strict";
import { parsePlanetWorldCupSquad, decodePlanetWorldCupResponse } from "../scripts/planet-world-cup-squad.mjs";

test("parses Planet World Cup player rows, positions and tournament clubs", () => {
  const html = `
    <pre>
      1 GK Manuel Neuer              27 Mar 1986   Schalke 04               2010
      6 MD Sami Khedira               04 Apr 1987   VfB Stuttgart            2010
      8 MD Mesut Özil                 15 Oct 1988   Werder Bremen             2010
    </pre>`;
  assert.deepEqual(parsePlanetWorldCupSquad(html), [
    { number: 1, position: "GK", name: "Manuel Neuer", dob: "1986-03-27", club: "Schalke 04" },
    { number: 6, position: "MF", name: "Sami Khedira", dob: "1987-04-04", club: "VfB Stuttgart" },
    { number: 8, position: "MF", name: "Mesut Özil", dob: "1988-10-15", club: "Werder Bremen" }
  ]);
});

test("decodes archive response using its declared charset", async () => {
  const bytes = new TextEncoder().encode("Müller");
  const response = {
    headers: { get: () => "text/html; charset=utf-8" },
    arrayBuffer: async () => bytes.buffer
  };
  assert.equal(await decodePlanetWorldCupResponse(response), "Müller");
});


test("does not append prior World Cup years to a club name when the archive omits a separator", () => {
  const html = `<pre>1 DF Mats Hummels 16 Dec 1988 Borussia Dortmund (GER)2010</pre>`;
  assert.deepEqual(parsePlanetWorldCupSquad(html), [
    { number: 1, position: "DF", name: "Mats Hummels", dob: "1988-12-16", club: "Borussia Dortmund" }
  ]);
});
