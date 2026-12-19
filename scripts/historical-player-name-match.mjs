function normalize(value) {
  return String(value || "")
    .replace(/\u0000/g, "fi")
    .replace(/[æÆ]/g, "ae")
    .replace(/[øØ]/g, "o")
    .replace(/[åÅ]/g, "a")
    .replace(/[łŁ]/g, "l")
    .replace(/[ß]/g, "ss")
    .replace(/[ıİ]/g, "i")
    .replace(/[œŒ]/g, "oe")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}


const MONTHS = {
  jan: "01", january: "01", feb: "02", february: "02", mar: "03", march: "03",
  apr: "04", april: "04", may: "05", jun: "06", june: "06", jul: "07", july: "07",
  aug: "08", august: "08", sep: "09", sept: "09", september: "09", oct: "10",
  october: "10", nov: "11", november: "11", dec: "12", december: "12"
};

export function normalizeHistoricalDate(value) {
  const text = String(value || "").replace(/\\([^)]*\\)/g, " ").replace(/,/g, " ").replace(/\\s+/g, " ").trim();
  if (!text) return null;
  let match = text.match(/\\b(\\d{4})[-/.](\\d{1,2})[-/.](\\d{1,2})\\b/);
  if (match) return match[1] + "-" + match[2].padStart(2, "0") + "-" + match[3].padStart(2, "0");
  match = text.match(/\\b(\\d{1,2})\\s+([A-Za-z]+)\\s+(\\d{4})\\b/);
  if (!match) match = text.match(/\\b([A-Za-z]+)\\s+(\\d{1,2})\\s+(\\d{4})\\b/);
  if (!match) return null;
  const dayFirst = /^\\d/.test(match[1]);
  const day = dayFirst ? match[1] : match[2];
  const monthName = dayFirst ? match[2] : match[1];
  const month = MONTHS[monthName.toLowerCase()];
  const year = match[3];
  if (!month || Number(day) < 1 || Number(day) > 31) return null;
  return year + "-" + month + "-" + String(day).padStart(2, "0");
}

export function namesMatch(playerName, sourceName) {
  const source = String(sourceName || "");
  const sourceTokens = source
    .replace(/\u0000/g, "fi")
    .replace(/[æÆ]/g, "ae")
    .replace(/[øØ]/g, "o")
    .replace(/[åÅ]/g, "a")
    .replace(/[łŁ]/g, "l")
    .replace(/[ß]/g, "ss")
    .replace(/[ıİ]/g, "i")
    .replace(/[œŒ]/g, "oe")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  const playerParts = String(playerName || "")
    .trim()
    .split(/[\s-]+/)
    .map(normalize)
    .filter(Boolean);
  if (!playerParts.length) return false;
  const compactPlayer = normalize(playerName);
  const compactSource = normalize(source);
  if (compactPlayer && compactPlayer === compactSource) return true;
  // A short mononym or surname is too ambiguous to approve from a larger PDF
  // text line. It must match the source text exactly or be resolved manually.
  if (playerParts.length === 1 && compactPlayer.length < 4) return false;
  if (playerParts.every(part => sourceTokens.includes(part))) return true;
  return compactPlayer.length >= 5 && compactSource.includes(compactPlayer);
}
