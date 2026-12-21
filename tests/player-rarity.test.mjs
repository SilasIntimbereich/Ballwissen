import test from "node:test";
import assert from "node:assert/strict";
import {assignRosterRarities,rarityFromEvidence,RARITY_DISTRIBUTION_TARGET,summarizeRarityDistribution,RARITY_REVIEW_OVERRIDES,RARITY_TIERS} from "../assets/js/rarity.js";
import {createPlayerRarityResolver} from "../scripts/player-rarity.mjs";

const meta = teams => ({teams});

test("Belgium World Cup generations have a balanced recognition spread",()=>{
  const rosters={teams:[
    {id:"belgium-2014",players:[
      {name:"Thibaut Courtois"},{name:"Toby Alderweireld"},{name:"Thomas Vermaelen"},
      {name:"Vincent Kompany"},{name:"Jan Vertonghen"},{name:"Axel Witsel"},
      {name:"Kevin De Bruyne"},{name:"Marouane Fellaini"},{name:"Romelu Lukaku"},
      {name:"Eden Hazard"},{name:"Simon Mignolet"},{name:"Dries Mertens"}
    ]},
    {id:"belgium-2018",players:[
      {name:"Koen Casteels"},{name:"Thomas Meunier"},{name:"Thorgan Hazard"},
      {name:"Youri Tielemans"},{name:"Adnan Januzaj"},{name:"Mousa Dembélé"},
      {name:"Dedryck Boyata"},{name:"Michy Batshuayi"},{name:"Nacer Chadli"},
      {name:"Leander Dendoncker"},{name:"Yannick Carrasco"}
    ]}
  ]};
  assignRosterRarities(rosters,meta([
    {id:"belgium-2014",year:2014,verified:true},
    {id:"belgium-2018",year:2018,verified:true}
  ]));
  const first=rosters.teams[0].players.map(player=>player.rarity);
  const second=rosters.teams[1].players.map(player=>player.rarity);
  assert.deepEqual(first,[
    "Common","Rare","Rare","Common","Rare","Rare",
    "Common","Rare","Common","Common","Rare","Rare"
  ]);
  assert.deepEqual(second,[
    "Niche","Rare","Rare","Rare","Rare","Rare",
    "Niche","Rare","Rare","Niche","Rare"
  ]);
  assert.ok(new Set([...first,...second]).size>=3,"Belgium squads must not collapse into one rarity tier");
});

test("Belgium 2022 no longer classifies nearly the entire squad as Common",()=>{
  const names=[
    "Thibaut Courtois","Toby Alderweireld","Arthur Theate","Wout Faes",
    "Jan Vertonghen","Axel Witsel","Kevin De Bruyne","Youri Tielemans",
    "Romelu Lukaku","Eden Hazard","Yannick Carrasco","Simon Mignolet",
    "Koen Casteels","Dries Mertens","Thomas Meunier","Thorgan Hazard",
    "Leandro Trossard","Amadou Onana","Leander Dendoncker","Hans Vanaken",
    "Timothy Castagne","Charles De Ketelaere","Michy Batshuayi","Loïs Openda",
    "Jérémy Doku","Zeno Debast"
  ];
  const rosters={teams:[{id:"belgium-2022",players:names.map(name=>({name}))}]};
  assignRosterRarities(rosters,meta([{id:"belgium-2022",year:2022,verified:true}]));
  const tiers=rosters.teams[0].players.map(player=>player.rarity);
  assert.deepEqual(tiers,[
    "Common","Rare","Rare","Rare","Rare","Rare","Common","Rare",
    "Common","Common","Rare","Rare","Niche","Rare","Rare","Rare",
    "Rare","Rare","Niche","Rare","Rare","Rare","Rare","Rare","Rare","Niche"
  ]);
  assert.equal(tiers.filter(tier=>tier==="Common").length,4);
  assert.equal(new Set(tiers).size,3);
});

test("distribution target is descending and sums to 100 without enforcing quotas",()=>{
  const values=Object.values(RARITY_DISTRIBUTION_TARGET);
  assert.deepEqual(RARITY_DISTRIBUTION_TARGET,{
    Common:40,Rare:30,Niche:20,Legendary:7.5,"Ball Knowledge":2.5
  });
  assert.equal(values.reduce((sum,value)=>sum+value,0),100);
  assert.ok(values.every((value,index)=>index===0||values[index-1]>value));
});

test("evidence scale maps recognition directly to the five rarity tiers",()=>{
  assert.equal(rarityFromEvidence({globalRecognition:5}),"Common");
  assert.equal(rarityFromEvidence({globalRecognition:4}),"Rare");
  assert.equal(rarityFromEvidence({globalRecognition:3}),"Niche");
  assert.equal(rarityFromEvidence({globalRecognition:2}),"Legendary");
  assert.equal(rarityFromEvidence({globalRecognition:0}),"Ball Knowledge");
  assert.equal(rarityFromEvidence({}),"Niche");
  assert.equal(rarityFromEvidence({globalRecognition:"unknown"}),"Niche");
});

test("repeat World Cup appearances do not make a player more famous",()=>{
  const rosters={teams:[
    {id:"one",players:[{name:"Rising Player",number:1,position:"GK"}]},
    {id:"two",players:[{name:"Rising Player",number:99,position:"FW"}]},
    {id:"three",players:[{name:"Global Star",number:2,position:"DF"}]},
    {id:"four",players:[{name:"Global Star",number:27,position:"GK"}]},
    {id:"five",players:[{name:"Global Star",number:8,position:"MF"}]}
  ]};
  assignRosterRarities(rosters,meta([
    {id:"one",year:2010,verified:true,teamDifficulty:"legendary"},
    {id:"two",year:2010,verified:true,teamDifficulty:"common"},
    {id:"three",year:2014,verified:true,teamDifficulty:"niche"},
    {id:"four",year:2018,verified:true,teamDifficulty:"legendary"},
    {id:"five",year:2022,verified:true,teamDifficulty:"common"}
  ]));
  assert.ok(rosters.teams.every(team=>team.players[0].rarity==="Niche"));
});

test("shirt number, position and team difficulty do not change a player's rarity",()=>{
  const first={id:"a",players:[{name:"One Tournament Player",number:1,position:"GK"}]};
  const second={id:"b",players:[{name:"One Tournament Player",number:99,position:"FW"}]};
  const rosters={teams:[first,second]};
  assignRosterRarities(rosters,meta([
    {id:"a",year:2018,verified:true,teamDifficulty:"common"},
    {id:"b",year:2022,verified:true,teamDifficulty:"legendary"}
  ]));
  assert.equal(first.players[0].rarity,"Niche");
  assert.equal(second.players[0].rarity,"Niche");
});

test("unverified squads neither receive nor influence verified player rarity",()=>{
  const rosters={teams:[
    {id:"verified",players:[{name:"One Appearance Player",rarity:"old"}]},
    {id:"practice",players:[{name:"One Appearance Player",rarity:"keep-this"}]}
  ]};
  assignRosterRarities(rosters,meta([
    {id:"verified",year:2022,verified:true},
    {id:"practice",year:2026,verified:false}
  ]));
  assert.equal(rosters.teams[0].players[0].rarity,"Niche");
  assert.equal(rosters.teams[1].players[0].rarity,"keep-this");
});

test("global household names are Common even with one verified appearance",()=>{
  const rosters={teams:[{id:"france-2018",players:[
    {name:"Kylian Mbappé",number:10,position:"FW"},
    {name:"N'Golo Kanté",number:13,position:"MF"},
    {name:"Lionel Messi",number:10,position:"FW"}
  ]}]};
  assignRosterRarities(rosters,meta([{id:"france-2018",year:2018,verified:true}]));
  assert.ok(rosters.teams[0].players.every(player=>player.rarity==="Common"));
});

test("curated fame levels distinguish global stars from specialist-level names",()=>{
  const rosters={teams:[{id:"test",players:[
    {name:"Lionel Messi"},
    {name:"Granit Xhaka"},
    {name:"Almoez Ali"},
    {name:"Rabah Madjer"},
    {name:"Marek Hamsik"},
    {name:"Hugo Sochurek"}
  ]}]};
  assignRosterRarities(rosters,meta([{id:"test",year:2026,verified:true}]));
  assert.deepEqual(rosters.teams[0].players.map(player=>player.rarity),["Common","Rare","Niche","Niche","Rare","Ball Knowledge"]);
});

test("reviewed player overrides take precedence over broad legacy lists",()=>{
  const rosters={teams:[{id:"reviewed",players:[
    {name:"Bruno Fernandes"},{name:"Aïssa Laïdouni"},{name:"Alexander Frei"},{name:"Aurtis Whitley"}
  ]}]};
  assignRosterRarities(rosters,meta([{id:"reviewed",year:2026,verified:true}]));
  assert.deepEqual(rosters.teams[0].players.map(player=>player.rarity),["Common","Rare","Legendary","Ball Knowledge"]);
});

test("recognizable international cult players are not incorrectly classified as deep-cut Legendary",()=>{
  const rosters={teams:[{id:"icons",players:[
    {name:"Tim Cahill"},{name:"Keisuke Honda"},{name:"Ali Daei"},
    {name:"Asamoah Gyan"},{name:"Papa Bouba Diop"},{name:"Dwight Yorke"}
  ]}]};
  assignRosterRarities(rosters,meta([{id:"icons",year:2010,verified:true}]));
  assert.deepEqual(rosters.teams[0].players.map(player=>player.rarity),["Rare","Rare","Rare","Rare","Niche","Rare"]);
});

test("unheralded Algeria 2010 squad members are not mislabeled Legendary",()=>{
  const rosters={teams:[{id:"algeria",players:[
    {name:"Joao Ricardo"},{name:"Lama"},{name:"Karim Ziani"}
  ]}]};
  assignRosterRarities(rosters,meta([{id:"algeria",year:2010,verified:true}]));
  assert.deepEqual(rosters.teams[0].players.map(player=>player.rarity),["Niche","Niche","Niche"]);
});

test("unlisted names use the conservative Niche fallback, not an appearance-count bonus",()=>{
  const rosters={teams:[{id:"one",players:[{name:"Unlisted Squad Player"}]},{id:"two",players:[{name:"Unlisted Squad Player"}]}]};
  assignRosterRarities(rosters,meta([{id:"one",year:2010,verified:true},{id:"two",year:2010,verified:true}]));
  assert.ok(rosters.teams.every(team=>team.players[0].rarity==="Niche"));
});

test("transliterated aliases do not affect a player's manually curated fame tier",()=>{
  const rosters={teams:[{id:"a",players:[{name:"Kjær"}]},{id:"b",players:[{name:"Kjaer"}]}]};
  assignRosterRarities(rosters,meta([{id:"a",year:2010,verified:true},{id:"b",year:2010,verified:true}]));
  assert.ok(rosters.teams.every(team=>team.players[0].rarity==="Niche"));
});

test("server rarity resolver uses the same verified-only fame assignments",()=>{
  const historical={tournaments:{
    2018:[
      {id:"france-2018",name:"France",players:[{name:"Kylian Mbappé"},{name:"Olivier Giroud"}]},
      {id:"practice-2018",name:"Practice",players:[{name:"Lionel Messi"}]}
    ]
  }};
  const worldCup2026={players:[{team:"Argentina",name:"Lionel Messi"}]};
  const audit={teams:{
    "france-2018":{status:"verified"},
    "practice-2018":{status:"unverified"},
    "argentina-2026":{status:"verified"}
  }};
  const resolve=createPlayerRarityResolver(historical,worldCup2026,{tiers:{}},audit);
  assert.equal(resolve({name:"Kylian Mbappé"},"france-2018"),"Common");
  assert.equal(resolve({name:"Lionel Messi"},"argentina-2026"),"Common");
  assert.equal(resolve({name:"Lionel Messi"},"practice-2018"),null);
});


test("second review batch keeps worldwide stars Common and distinguishes lower recognition tiers",()=>{
  const rosters={teams:[{id:"reviewed-batch-two",players:[
    {name:"Miroslav Klose"},{name:"Yaya Touré"},{name:"Ahn Jung-hwan"},
    {name:"Carlos Salcido"},{name:"Abdallah Al-Fakhouri"}
  ]}]};
  assignRosterRarities(rosters,meta([{id:"reviewed-batch-two",year:2026,verified:true}]));
  assert.deepEqual(rosters.teams[0].players.map(player=>player.rarity),["Common","Common","Rare","Rare","Ball Knowledge"]);
});


test("final review batch matches the intended fame tiers",()=>{
  const rosters={teams:[{id:"final-review",players:[
    {name:"Granit Xhaka"},{name:"Alistair Johnston"},{name:"Cristian Roldan"},
    {name:"Ludovic Magnin"},{name:"Christian Lara"},{name:"Ben Old"}
  ]}]};
  assignRosterRarities(rosters,meta([{id:"final-review",year:2026,verified:true}]));
  assert.deepEqual(rosters.teams[0].players.map(player=>player.rarity),["Rare","Rare","Rare","Rare","Niche","Niche"]);
});

test("globally famous France 2018 stars are Common, not rare recall picks",()=>{
  const rosters={teams:[{id:"france-2018",players:[
    {name:"Paul Pogba"},{name:"Antoine Griezmann"},{name:"N'Golo Kanté"}
  ]}]};
  assignRosterRarities(rosters,meta([{id:"france-2018",year:2018,verified:true}]));
  assert.deepEqual(rosters.teams[0].players.map(player=>player.rarity),["Common","Common","Common"]);
});


test("review ledger contains one deterministic tier per normalized player identity",()=>{
  assert.ok(RARITY_REVIEW_OVERRIDES instanceof Map);
  assert.ok(RARITY_REVIEW_OVERRIDES.size > 1000);
  for(const [name,tier] of RARITY_REVIEW_OVERRIDES){
    assert.ok(name.length>0);
    assert.ok(RARITY_TIERS.includes(tier), "invalid review tier for "+name);
  }
  const normalizedKeys=[...RARITY_REVIEW_OVERRIDES.keys()];
  assert.equal(new Set(normalizedKeys).size,normalizedKeys.length);
});

test("rarity distribution audit counts unique verified players, not repeat appearances",()=>{
  const rosters={teams:[
    {id:"one",players:[{name:"Lionel Messi"},{name:"Marek Hamsik"},{name:"Unlisted Player"}]},
    {id:"two",players:[{name:"Lionel Messi"},{name:"Unlisted Player"}]},
    {id:"practice",players:[{name:"Cristiano Ronaldo"}]}
  ]};
  const metadata=meta([
    {id:"one",verified:true},{id:"two",verified:true},{id:"practice",verified:false}
  ]);
  assignRosterRarities(rosters,metadata);
  const summary=summarizeRarityDistribution(rosters,metadata);
  assert.equal(summary.uniquePlayers,3);
  assert.equal(summary.appearances,5);
  assert.deepEqual(summary.counts,{Common:1,Rare:1,Niche:1,Legendary:0,"Ball Knowledge":0});
  assert.ok(Math.abs(Object.values(summary.percentages).reduce((sum,value)=>sum+value,0)-100)<=0.02);
  assert.deepEqual(summary.deviations,{Common:-6.67,Rare:3.33,Niche:13.33,Legendary:-7.5,"Ball Knowledge":-2.5});
});
