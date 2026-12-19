import test from "node:test";
import assert from "node:assert/strict";
import { parseWikipediaSquads, normalizeHistoricalClub, normalizeHistoricalPosition, displayHistoricalClub } from "../scripts/historical-wikipedia-squads.mjs";
import { normalizeHistoricalDate } from "../scripts/historical-player-name-match.mjs";

test("parses team headings, squad numbers, positions, names and tournament clubs", () => {
  const teams = [{ id: "germany-2010", name: "Germany" }, { id: "algeria-2010", name: "Algeria" }];
  const html = `
    <h3><span class="mw-headline">Germany</span></h3>
    <table class="wikitable">
      <tr><th>No.</th><th>Pos.</th><th>Player</th><th>DOB</th><th>Caps</th><th>Club</th></tr>
      <tr><td>1</td><td>1<sup>GK</sup></td><td><a>Manuel Neuer</a> (c)<sup>[1]</sup></td><td>date</td><td>14</td><td><a>Schalke 04</a></td></tr>
    </table>
    <h3><span class="mw-headline">Algeria</span></h3>
    <table class="wikitable">
      <tr><td>1</td><td>1 GK</td><td>Rais M'Bolhi</td><td>date</td><td>0</td><td>CSKA Sofia</td></tr>
    </table>`;
  const parsed = parseWikipediaSquads(html, teams);
  assert.deepEqual(parsed.get("germany-2010"), [{ number: 1, position: "GK", name: "Manuel Neuer", dob: null, club: "Schalke 04" }]);
  assert.deepEqual(parsed.get("algeria-2010"), [{ number: 1, position: "GK", name: "Rais M'Bolhi", dob: null, club: "CSKA Sofia" }]);
});

test("normalizes club prefixes and suffixes without merging distinct clubs", () => {
  assert.equal(normalizeHistoricalClub("FC Barcelona"), "barcelona");
  assert.equal(normalizeHistoricalClub("Barcelona B"), "barcelonab");
  assert.equal(normalizeHistoricalClub("HNK Hajduk Split"), "hajduksplit");
  assert.equal(normalizeHistoricalClub("Al-Nassr"), "nassr");
  assert.equal(normalizeHistoricalClub("Al Nassr FC"), "nassr");
  assert.equal(normalizeHistoricalClub("Alavés"), "alaves");
  assert.equal(normalizeHistoricalClub("Bayern München"), "bayernmunich");
  assert.equal(normalizeHistoricalClub("Borussia M'Gladbach"), "monchengladbach");
  assert.equal(normalizeHistoricalClub("Borussia Mönchengladbach"), "monchengladbach");
  assert.equal(normalizeHistoricalClub("Al-Helal"), "hilal");
  assert.equal(normalizeHistoricalClub("Al-Nasser"), "nassr");
  assert.equal(normalizeHistoricalClub("Ascoli"), "ascoli");
  assert.equal(normalizeHistoricalClub("AS Roma"), "roma");
  assert.equal(normalizeHistoricalClub("Hertha BSC Berlin"), "herthaberlin");
});


test("parses country squads nested beneath World Cup group headings",()=>{
 const teams=[{id:"egypt-2018",name:"Egypt"},{id:"russia-2018",name:"Russia"}];
 const html=`
  <h2><span class="mw-headline">Group A</span></h2>
  <h3><span class="mw-headline">Egypt</span></h3>
  <p>Coach: Héctor Cúper</p>
  <table><tr><th>No.</th><th>Pos.</th><th>Player</th><th>DOB</th><th>Caps</th><th>Goals</th><th>Club</th></tr>
   <tr><td>1</td><td>1 GK</td><td>Essam El Hadary</td><td>date</td><td>158</td><td>0</td><td>Al Taawoun</td></tr>
  </table>
  <h3><span class="mw-headline">Russia</span></h3>
  <table><tr><td>1</td><td>1 GK</td><td>Igor Akinfeev</td><td>date</td><td>106</td><td>0</td><td>CSKA Moscow</td></tr></table>
  <h2><span class="mw-headline">Group B</span></h2>
 `;
 const parsed=parseWikipediaSquads(html,teams);
 assert.deepEqual(parsed.get("egypt-2018"),[{number:1,position:"GK",name:"Essam El Hadary",dob:null,club:"Al Taawoun"}]);
 assert.deepEqual(parsed.get("russia-2018"),[{number:1,position:"GK",name:"Igor Akinfeev",dob:null,club:"CSKA Moscow"}]);
});


test("also supports deeper nested country headings",()=>{
 const teams=[{id:"egypt-2018",name:"Egypt"}];
 const html=`
  <h3>Group A</h3>
  <h4>Egypt</h4>
  <table><tr><td>1</td><td>1 GK</td><td>Essam El Hadary</td><td>date</td><td>158</td><td>0</td><td>Al Taawoun</td></tr></table>
  <h3>Group B</h3>
 `;
 const parsed=parseWikipediaSquads(html,teams);
 assert.deepEqual(parsed.get("egypt-2018"),[{number:1,position:"GK",name:"Essam El Hadary",dob:null,club:"Al Taawoun"}]);
});

test("normalizes documented historical club aliases without merging ambiguous Olimpia clubs",()=>{
  const equivalent=[
    ["AZ","AZ Alkmaar"],
    ["Mainz 05","FSV Mainz 05"],
    ["Chivas","Guadalajara"],
    ["Saprissa","Deportivo Saprissa"],
    ["Al Ahly","Al-Ahly Cairo"],
    ["Nagoya Grampus","Nagoya Grampus Eight"],
    ["West Bromwich Albion","West Bromwich A."],
    ["Urawa Red Diamonds","Urawa Reds"],
    ["Jeonbuk Hyundai Motors","Jeonbuk Motors"],
    ["Dynamo Kyiv","Dynamo Kiev"],
    ["Gent","AA Gent"],
    ["AGF","AGF Aarhus"],
    ["LA Galaxy","Los Angeles Galaxy"],
    ["Paris Saint-Germain","Paris SG"],
    ["Club León","León"],
    ["Tigres UANL","Tigres"],
    ["PAOK","PAOK Thessaloniki"],
    ["1899 Hoffenheim","Hoffenheim"],
    ["Olympiacos","Olympiakos"],
    ["Genk","Racing Genk"],
    ["AIK","AIK Stockholm"],
    ["Zenit Saint Petersburg","Zenit St Petersburg"],
    ["Legia Warsaw","Legia Warszawa"],
    ["SPAL","SPAL Ferrara"],
    ["Aris","Aris Thessaloniki"],
    ["Young Boys","Young Boys Berne"],
    ["Coton Sport","Cotonsport Garoua"],
    ["Liberty","Liberty Professionals"],
    ["Arles","Arles-Avignon"],
    ["NAC","NAC Breda"],
    ["Omonia","Omonia Nicosia"],
    ["LDU Quito","Liga de Quito"],
    ["Wolverhampton W.","Wolverhampton Wanderers"],
    ["TSV 1860 Munich","1860 Munich"],
    ["Olimpia","Olimpia Tegucigalpa"],
    ["Stade de Reims","Reims"],
    ["Shandong Luneng Taishan","Shandong Luneng"],
    ["Istanbul BBSK","İstanbul Başakşehir"],
    ["Tottenham H.","Tottenham Hotspur"],
    ["Queens Park R.","Queens Park Rangers"],
    ["Aalesund","Aalesund FK"],
    ["San Jose Earthquakes","S.J. Earthquakes"],
    ["New England Revolution","N.E. Revolution"],
    ["Zob Ahan","Zob Ahan Esfahan"],
    ["Fenerbahce","Fenerbache"],
    ["Club America","América"],
    ["Grasshopper","Grasshoppers"],
    ["Beijing Guoan","Beijing Sinobo Guoan"],
    ["IFK Norrköping","Norrköping"],
    ["Bor. Mönchengladbach","Borussia Mönchengladbach"],
    ["CS Maritimo","Marítimo"],
    ["Dinamo Bucharest","Dinamo București"],
    ["Deportivo Alajuelense","Alajuelense"],
    ["Guimarães","Vitória de Guimarães"],
    ["Monarcas Morella","Morelia"],
    ["Aalborg","AaB"],
    ["Universidad Tecnica","UTC"],
    ["Vitesse","Vitesse Arnhem"],
    ["Club Tijuana","Tijuana"],
    ["PAOK","PAOK Salonika"],
    ["Kardemir Karabükspor","Karabükspor"],
    ["Newcastle Jets","Newcastle Utd Jets"],
    ["JEF United","JEF United Ichihara"],
    ["Al Ahli","Al-Ahli Doha"],
    ["Sheffield United","Sheeld United"],
    ["Sheffield United","Shefield United"],
    ["Zenit St Petersburg","Zenit Saint Petersburg"],
    ["MK Dons","Milton Keynes Dons"]
  ];
  for(const [a,b] of equivalent)assert.equal(normalizeHistoricalClub(a),normalizeHistoricalClub(b),a+" / "+b);
  assert.notEqual(normalizeHistoricalClub("Olimpia Tegucigalpa"),normalizeHistoricalClub("Olimpia Asuncion"));
});


test("normalizes historical position codes consistently", () => {
  assert.equal(normalizeHistoricalPosition(" md "), "MF");
  assert.equal(normalizeHistoricalPosition("GK"), "GK");
  assert.equal(normalizeHistoricalPosition("df"), "DF");
  assert.equal(normalizeHistoricalPosition("FW"), "FW");
});


test("corrects a documented Planet World Cup spelling error in club display names", () => {
  assert.equal(displayHistoricalClub("Kawazaki Frontale"), "Kawasaki Frontale");
  assert.equal(displayHistoricalClub("Kawasaki Frontale"), "Kawasaki Frontale");
});


test("strips Wikipedia citation numbers even when whitespace remains inside brackets", () => {
  const teams = [{ id: "algeria-2014", name: "Algeria" }];
  const html = `<h3>Algeria</h3><table><tr><td>1</td><td>1 GK</td><td>Rais M'Bolhi</td><td>date</td><td>0</td><td>CSKA Sofia [ 143 ]</td></tr></table>`;
  const parsed = parseWikipediaSquads(html, teams);
  assert.equal(parsed.get("algeria-2014")[0].club, "CSKA Sofia");
});


test("normalizes historical dates of birth across archive formats", () => {
  assert.equal(normalizeHistoricalDate("27 Mar 1986"), "1986-03-27");
  assert.equal(normalizeHistoricalDate("March 27, 1986 (aged 30)"), "1986-03-27");
  assert.equal(normalizeHistoricalDate("1986-03-27"), "1986-03-27");
  assert.equal(normalizeHistoricalDate("not a date"), null);
});


test("repairs FIFA PDF fi ligature extraction in club names", () => {
  assert.equal(normalizeHistoricalClub("SL Ben\\u0000ca"), "benfica");
  assert.equal(normalizeHistoricalClub("VfB Stuttgart"), "stuttgart");
});
