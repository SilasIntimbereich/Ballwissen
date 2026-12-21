export const normalize=value=>String(value??"")
 .replace(/[æÆ]/g,"ae").replace(/[œŒ]/g,"oe").replace(/[øØ]/g,"o")
 .replace(/[łŁ]/g,"l").replace(/[ßẞ]/g,"ss").replace(/[đĐðÐ]/g,"d")
 .replace(/[þÞ]/g,"th").replace(/[ıİ]/g,"i")
 .normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]/g,"");

function distance(a,b){
 const matrix=Array.from({length:a.length+1},()=>Array(b.length+1).fill(0));
 for(let i=0;i<=a.length;i++)matrix[i][0]=i;
 for(let j=0;j<=b.length;j++)matrix[0][j]=j;
 for(let i=1;i<=a.length;i++){
  for(let j=1;j<=b.length;j++){
   const cost=a[i-1]===b[j-1]?0:1;
   matrix[i][j]=Math.min(matrix[i-1][j]+1,matrix[i][j-1]+1,matrix[i-1][j-1]+cost);
   if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1]){
    matrix[i][j]=Math.min(matrix[i][j],matrix[i-2][j-2]+1);
   }
  }
 }
 return matrix[a.length][b.length];
}

const surnameParticles=new Set(["da","das","de","del","della","der","den","di","dos","du","la","le","ter","ten","van","von","bin","al","el","st","zu","zum","zur"]);
function surnameForms(value){
 const words=String(value??"").trim().split(/\s+/).filter(Boolean);
 if(!words.length)return [];
 const forms=[normalize(words.at(-1))];
 // Preserve every valid compound-surname suffix, not only the longest one.
 // For "van der Vaart", both "der Vaart" and "van der Vaart" are accepted.
 for(let start=words.length-1;start>0&&surnameParticles.has(normalize(words[start-1]));start--){
  forms.push(normalize(words.slice(start-1).join(" ")));
 }
 return [...new Set(forms.filter(form=>form.length>=4))];
}
function nameTargets(player){
 return [player?.name,...(Array.isArray(player?.aliases)?player.aliases:[])]
  .filter(Boolean).map(normalize).filter(Boolean);
}
function surnameTargets(player){
 const aliases=Array.isArray(player?.aliases)?player.aliases:[];
 return [...new Set([...surnameForms(player?.name),...aliases.flatMap(surnameForms)])];
}
function fuzzyTargets(input,player){
 const targets=[...new Set([...nameTargets(player),...surnameTargets(player)])];
 return targets.some(target=>{
  const shortest=Math.min(input.length,target.length);
  return (shortest>=6&&distance(input,target)<=1)||
    (shortest>=10&&distance(input,target)<=2);
 });
}

export function matches(guess,player,squad=[player]){
 if(!player)return false;
 let raw=String(guess??"").trim();
 let requestedNumber=null;
 const trailingNumber=raw.match(/\s+#?(\d{1,2})$/);
 const leadingNumber=raw.match(/^#?(\d{1,2})\s+/);
 if(trailingNumber){
  requestedNumber=Number(trailingNumber[1]);
  raw=raw.slice(0,trailingNumber.index).trim();
 }else if(leadingNumber){
  requestedNumber=Number(leadingNumber[1]);
  raw=raw.slice(leadingNumber[0].length).trim();
 }
 if(requestedNumber!==null&&Number(player.number)!==requestedNumber)return false;
 const input=normalize(raw);
 if(!input)return false;
 const fullSquad=Array.isArray(squad)?squad:[player];
 const candidatesForGuess=requestedNumber===null?fullSquad:fullSquad.filter(candidate=>Number(candidate.number)===requestedNumber);
 const targets=nameTargets(player);
 if(targets.includes(input)){
  const candidates=candidatesForGuess.filter(candidate=>nameTargets(candidate).includes(input));
  // Duplicate canonical names are ambiguous too. Require a shirt number
  // rather than silently awarding the first player in roster order.
  return candidates.length===1&&candidates[0]===player;
 }

 const ownSurnames=surnameTargets(player);
 if(ownSurnames.includes(input)){
  const candidates=candidatesForGuess.filter(candidate=>surnameTargets(candidate).includes(input));
  if(candidates.length===1&&candidates[0]===player)return true;
 }
 if(input.length<4)return false;

 // Fuzzy matching is deliberately conservative: if a typo could point to
 // two players in this squad, ask for a more specific name instead of guessing.
 if(!fuzzyTargets(input,player))return false;
 const candidates=candidatesForGuess.filter(candidate=>fuzzyTargets(input,candidate));
 return candidates.length===1&&candidates[0]===player;
}
