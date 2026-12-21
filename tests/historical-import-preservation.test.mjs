import test from "node:test";
import assert from "node:assert/strict";
import { preserveExistingPlayerMetadata } from "../scripts/preserve-historical-metadata.mjs";

test("historical import preserves reviewed club and aliases for exact player identity", () => {
  const imported = [{ name: "Manuel Neuer", number: 1, position: "GK", club: null }];
  const existing = [{ name: "Manuel Neuer", number: 1, club: "Bayern Munich", aliases: ["Manu Neuer"] }];

  assert.deepEqual(preserveExistingPlayerMetadata(imported, existing), [{
    name: "Manuel Neuer", number: 1, position: "GK", club: "Bayern Munich", aliases: ["Manu Neuer"]
  }]);
});

test("historical import preserves the audited position when the source uses a broader label", () => {
  const imported = [{ name: "Marcell Jansen", number: 2, position: "DF", club: null }];
  const existing = [{ name: "Marcell Jansen", number: 2, position: "LB", club: "Hamburger SV" }];
  const [player] = preserveExistingPlayerMetadata(imported, existing);
  assert.equal(player.position, "LB");
  assert.equal(player.club, "Hamburger SV");
});

test("historical import matches names independent of accents and case", () => {
  const imported = [{ name: "Nicolas Otamendi", number: 19, club: null }];
  const existing = [{ name: "Nicolás Otamendi", number: 19, club: "Manchester City" }];
  assert.equal(preserveExistingPlayerMetadata(imported, existing)[0].club, "Manchester City");
});

test("historical import never transfers club metadata to a different shirt number", () => {
  const imported = [{ name: "Manuel Neuer", number: 12, club: null }];
  const existing = [{ name: "Manuel Neuer", number: 1, club: "Bayern Munich" }];
  assert.equal(preserveExistingPlayerMetadata(imported, existing)[0].club, null);
});

test("historical import does not transfer metadata when the player name differs", () => {
  const imported = [{ name: "Thomas Müller", number: 13, club: null }];
  const existing = [{ name: "Thomas Kroos", number: 13, club: "Bayern Munich" }];
  assert.equal(preserveExistingPlayerMetadata(imported, existing)[0].club, null);
});

test("historical import does not attach metadata when shirt number is missing", () => {
  const imported = [{ name: "Manuel Neuer", number: null, club: null }];
  const existing = [{ name: "Manuel Neuer", number: 1, club: "Bayern Munich" }];
  assert.equal(preserveExistingPlayerMetadata(imported, existing)[0].club, null);
});

test("historical import workflow is read-only and uploads a review artifact", async () => {
  const { readFile } = await import("node:fs/promises");
  const workflow = await readFile(".github/workflows/import-historical-squads.yml", "utf8");
  const importer = await readFile("scripts/import-historical-squads.mjs", "utf8");
  assert.match(workflow, /permissions:\s+contents:\s+read/);
  assert.equal(workflow.includes("contents: write"), false);
  assert.equal(workflow.includes("git push"), false);
  assert.equal(workflow.includes("git commit"), false);
  assert.equal(workflow.includes("actions/upload-artifact@"), true);
  assert.equal(workflow.includes("if: always()"), false);
  assert.match(importer, /preserveExistingPlayerMetadata/);
});
