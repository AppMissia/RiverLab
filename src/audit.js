// Only the information available at the original decision enters the model.
// Preset comparisons are sensitivity checks, not a probability distribution.
function evaluateSpots(hands,keys,P,progress=()=>{}){
  const models=[keys,...P.presets.slice(1).map(r=>r.keys)];
  return hands.map((h,i)=>{
    const {board,pot,bet,call}=h.spot,cache=new Map();
    const values=models.map(range=>{
      const key=range.join(' ');
      if(cache.has(key))return cache.get(key);
      const g={hero:h.hero,board,pot,bet,keys:range};
      try{
        const ev=P.decision(g,P.analyze(g)).ev;
        cache.set(key,ev);
        return ev;
      }catch{return null;}
    });
    progress((i+1)/hands.length);
    const ev=values[0];
    if(ev===null)return {id:h.id,unavailable:true};
    const loss=v=>Math.max(0,call?-v:v);
    const floor=values.includes(null)?null:Math.min(...values.map(loss));
    const split=Math.min(...values)<-1e-8&&Math.max(...values)>1e-8;
    return {id:h.id,pos:h.pos,ev,loss:loss(ev),floor,split,values};
  });
}
function trainingGroups(rows){
  const groups=new Map();
  for(const row of rows){
    const {board,call}=row.h.spot;
    const street=board.length,key=street+'-'+call;
    if(!groups.has(key))groups.set(key,{street,call,checked:0,cost:0,spots:[]});
    const group=groups.get(key);
    if(row.floor==null)continue;
    group.checked++;
    if(row.floor>1e-8){
      group.spots.push(row);
      group.cost+=row.floor;
    }
  }
  return [...groups.values()].filter(x=>x.spots.length>=2)
    .sort((a,b)=>b.cost-a.cost).map(x=>({...x,spots:x.spots.sort((a,b)=>b.floor-a.floor)}));
}
if(typeof module!=='undefined')module.exports={evaluateSpots,trainingGroups};
