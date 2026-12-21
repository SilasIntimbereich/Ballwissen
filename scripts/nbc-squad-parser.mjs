const normalize = value => String(value || "")
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .toLowerCase()
  .replace(/[^a-z0-9]/g, "");

export function normalizeNbcTeamName(value) {
  const key = normalize(value);
  const aliases = {
    czechia: "czechrepublic",
    cotedivoire: "ivorycoast",
    korearepublic: "southkorea",
    republicofkorea: "southkorea",
    congodr: "drcongo",
    usa: "unitedstates",
    unitedstatesofamerica: "unitedstates",
    iriran: "iran",
    turkiye: "turkey"
  };
  return aliases[key] || key;
}

function decodeEntities(value) {
  return String(value || "")
    .replace(/&nbsp;|&#160;|&#xA0;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)));
}

function htmlText(html) {
  return decodeEntities(String(html || "")
    .replace(/<(script|style|noscript|svg|iframe|footer|nav|aside)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(?:p|div|li|ul|ol|section|article|header|footer|h[1-6])\s*>/gi, "\n")
    .replace(/<[^>]+>/g, " "))
    .replace(/[ \t\f\v]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{2,}/g, "\n")
    .trim();
}

function findMatchingContainer(html, tagName, openingIndex) {
  const tags = new RegExp("<\\/?"+tagName+"\\b[^>]*>", "gi");
  tags.lastIndex = openingIndex;
  let depth = 0;
  let match;
  while ((match = tags.exec(html))) {
    if (new RegExp("^<"+tagName+"\\b", "i").test(match[0])) depth++;
    else depth--;
    if (depth === 0) return html.slice(openingIndex, tags.lastIndex);
  }
  return null;
}

function selectArticle(html, teamNames) {
  const candidates = [];
  const openings = [...html.matchAll(/<article\b[^>]*>/gi)];
  for (const opening of openings) {
    const candidate = findMatchingContainer(html, "article", opening.index);
    if (candidate) candidates.push(candidate);
  }
  const score = candidate => {
    const headings = [...candidate.matchAll(/<h[1-6]\b[^>]*>([\s\S]*?)<\/h[1-6]\s*>/gi)];
    const keys = new Set(headings.map(match => normalizeNbcTeamName(htmlText(match[1]))));
    return teamNames.reduce((count, name) => count + Number(keys.has(normalizeNbcTeamName(name))), 0);
  };
  if (candidates.length) {
    candidates.sort((a, b) => score(b) - score(a));
    if (score(candidates[0]) > 0) return candidates[0];
  }

  const mainOpening = html.match(/<main\b[^>]*>/i);
  if (mainOpening) {
    const main = findMatchingContainer(html, "main", mainOpening.index);
    if (main && score(main) > 0) return main;
  }
  return html;
}


function splitPlayerEntries(value) {
  const entries = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < value.length; index++) {
    if (value[index] === "(") depth++;
    else if (value[index] === ")") depth = Math.max(0, depth - 1);
    else if (value[index] === "," || value[index] === ";") {
      const nextClose = value.indexOf(")", index + 1);
      const nextOpen = value.indexOf("(", index + 1);
      const beginsNestedPlayer = depth > 0 && nextOpen >= 0 && (nextClose < 0 || nextOpen < nextClose);
      if (depth === 0 || beginsNestedPlayer) {
        entries.push(value.slice(start, index));
        start = index + 1;
        if (beginsNestedPlayer) depth = 0;
      }
    }
  }
  entries.push(value.slice(start));
  return entries;
}

function parseRosterSection(sectionHtml) {
  const relatedStoriesIndex = sectionHtml.search(/Related\s+Stories/i);
  const rosterHtml = relatedStoriesIndex >= 0 ? sectionHtml.slice(0, relatedStoriesIndex) : sectionHtml;
  const section = htmlText(rosterHtml);
  const rows = [];
  const categoryPattern = /(Goalkeepers|Defenders|Midfielders|Forwards|Strikers)\s*:\s*([\s\S]*?)(?=(?:Goalkeepers|Defenders|Midfielders|Forwards|Strikers)\s*:|$)/gi;
  const positions = {
    goalkeepers: "GK",
    defenders: "DF",
    midfielders: "MF",
    forwards: "FW",
    strikers: "FW"
  };
  for (const category of section.matchAll(categoryPattern)) {
    const position = positions[category[1].toLowerCase()];
    for (const rawEntry of splitPlayerEntries(category[2])) {
      const entry = rawEntry.replace(/^[\s•·\-\d.]+/, "").trim();
      if (!entry) continue;
      const withClub = entry.match(/^(.+?)\s*\(([^()]*)\)\s*$/);
      const openClub = withClub ? null : entry.match(/^(.+?)\s*\(([^()]*)$/);
      const parsedClub = withClub || openClub;
      const name = (parsedClub ? parsedClub[1] : entry).trim();
      const club = parsedClub ? parsedClub[2].trim() : null;
      if (!name || name.length > 80 || /^(?:read more|related articles|share|advertisement)$/i.test(name)) continue;
      rows.push({ name, club: club || null, position });
    }
  }
  return rows;
}

/**
 * Parse NBC's dated roster article. The article boundary and every subsequent
 * heading bound a team section, so the final team cannot absorb page chrome,
 * recommendations, scripts, or footer content.
 */
export function parseNbcSquads(html, teamNames) {
  const article = selectArticle(String(html || ""), teamNames);
  const headings = [...article.matchAll(/<h[1-6]\b[^>]*>([\s\S]*?)<\/h[1-6]\s*>/gi)];
  const byKey = new Map(teamNames.map(name => [normalizeNbcTeamName(name), name]));
  const teams = new Map();

  for (let index = 0; index < headings.length; index++) {
    const heading = htmlText(headings[index][1]);
    const teamName = byKey.get(normalizeNbcTeamName(heading));
    if (!teamName) continue;

    const start = headings[index].index + headings[index][0].length;
    const end = headings[index + 1]?.index ?? article.length;
    teams.set(teamName, parseRosterSection(article.slice(start, end)));
  }
  return teams;
}
