// Folded to the small blind. Stacks are behind AFTER blinds and antes.
// SB pushes an effective stack S; BB has posted 0.5 BB more and owes S-0.5.
function pushChart(g,P,progress=()=>{}){
  const {pot,mtt,prizes,stacks,keys,samples=6000}=g;
  if(!(pot>=1.5&&pot<=1e6))throw Error('В банке должно быть не менее 1,5 BB.');
  if(!stacks.slice(0,2).every(x=>x>0&&x<=1e6)||stacks[0]<=.5)throw Error('Проверьте стеки за спиной. У малого блайнда должно остаться больше 0,5 BB.');
  const risk=Math.min(stacks[0],stacks[1]+.5);
  const config={...g,bet:risk,pot:pot-.5,stacks:stacks.map((x,i)=>i===1?x+.5:x)};
  const u=P.payoffs(config);
  const uncontested=mtt?P.icm([stacks[0]+pot,...stacks.slice(1)],prizes)[0]-u.fold[0]:pot;
  const rows=P.matrix.map((key,i)=>{
    const hero=[P.card(key[0]+'s'),P.card(key[1]+(key.endsWith('s')?'s':'h'))];
    const count=P.combos(keys,hero).length;
    const call=count/1225;
    const r=count?P.analyze({hero,board:[],keys},samples):null;
    const called=r?P.decision(config,r):null;
    const ev=(1-call)*uncontested+call*(called?.ev||0);
    const margin=(called?.margin||0)*call;
    const needFold=called?.ev<0?-called.ev/(uncontested-called.ev):0;
    if(i%10===0)progress((i+1)/169);
    return {key,hero,call,eq:r?.eq??null,netCall:called?.ev??null,ev,margin,needFold};
  });
  return {risk,owed:risk-.5,uncontested,rows,samples};
}
if(typeof module!=='undefined')module.exports=pushChart;
