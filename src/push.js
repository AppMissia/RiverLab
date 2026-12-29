// Seats are in decision order: shover, caller, then other tournament stacks.
// Stacks and pot are entered after forced contributions but before any open.
// Each player's utility is measured against folding at their own decision.
function pushChart(g,P,progress=()=>{}){
  const {mtt,prizes,keys,opener,solveMode='call',iterations=1000}=g;
  let {pot}=g;
  const stacks=g.stacks.slice();
  if(!(pot>=1.5&&pot<=1e6))throw Error('В банке должно быть не менее 1,5 BB.');
  if(stacks.length<2||!stacks.slice(0,2).every(x=>x>0&&x<=1e6))
    throw Error('Проверьте остатки стеков после обязательных взносов.');
  const fixed=solveMode==='call'?1:solveMode==='push'?0:-1;
  if(fixed<0&&(!Number.isInteger(iterations)||iterations<1||iterations>10000))
    throw Error('Выберите от 1 до 10 000 итераций.');
  let gap=.5;
  const opening=new Set(opener?g.openKeys:P.matrix);
  if(opener){
    if(!['SB','BTN'].includes(opener)||!P.matrix.some(h=>opening.has(h)))
      throw Error('Укажите позицию и диапазон открытия.');
    if(mtt&&opener==='BTN'&&stacks.length<3)throw Error('Для открытия с BTN нужны хотя бы три игрока, включая сбросившего SB.');
    const paid=g.openTo-(opener==='SB'?0.5:0);
    if(!Number.isFinite(g.openTo)||g.openTo<2)throw Error('Минимальный рейз до 2 BB.');
    if(paid>=stacks[1]||g.openTo>=stacks[0]+1)
      throw Error('После рейза у обоих игроков должны остаться фишки для пуша и колла.');
    pot+=paid;
    stacks[1]-=paid;
    gap=g.openTo-1;
  }else if(stacks[0]<=.5)throw Error('У малого блайнда должно остаться больше 0,5 BB.');
  // Effective cost difference is the amount it would take to call the open.
  // Compute from original contributions to preserve exact ties for PKO.
  let limit=opener?g.stacks[1]-(opener==='SB'?0.5:1):stacks[1]+.5;
  // Decimal BB values can differ by one rounding step after subtracting a
  // blind. Do not leave an effectively busted player alive in ICM or PKO.
  if(Math.abs(limit-stacks[0])<=4*Number.EPSILON*Math.max(1,limit))limit=stacks[0];
  const risk=Math.min(stacks[0],limit),owed=risk===limit?stacks[1]:risk-gap;
  const u=P.payoffs({...g,bet:risk,pot:pot-gap,stacks:stacks.map((x,i)=>i===1?limit:x)});
  const [a,b,...rest]=stacks;
  const steal=[a+pot,b,...rest],fold=[a,b+pot,...rest];
  const money=(s,w,l)=>{
    const bounty=g.pko?P.bountyValue(g,s,w,l).values:null;
    return P.icm(s,prizes).map((v,i)=>v+(bounty?.[i]||0));
  };
  const won=mtt?money(steal):[pot,0],lost=mtt?money(fold):[0,pot];
  const uncontested=won[0]-lost[0];
  // The caller has already invested the gap in the pot.
  const outcomes=mtt?[
    money([a-risk,b+pot+risk,...rest],1,0),
    money([a+(pot-gap)/2,b+(pot+gap)/2,...rest]),
    money([a+pot+owed,b-owed,...rest],0,1)
  ]:u.call.map(([jam,call])=>[jam,call+gap]);
  const groups=P.matchups(typeof showdowns!=='undefined'?showdowns:require('./showdowns'));
  const n=groups.length,vec=()=>new Float64Array(n);
  const sides=[0,1].map(()=>({freq:vec().fill(.5),yes:vec(),no:vec(),avg:vec(),diff:vec(),pay:new Float64Array(n*n)}));
  const [shover,caller]=sides;
  const denom=i=>groups[i].count*1225*1712304;
  // Condition the joint distribution on the observed opening range.
  // Given BB's cards, the opener's eligible combinations depend on blockers.
  const eligible=groups.map(x=>opening.has(x.key));
  const opened=groups.reduce((s,x,i)=>s+(eligible[i]?x.count:0),0)/1326;
  const mass=groups.map((g,i)=>opener?g.match.reduce((s,x,j)=>s+(eligible[j]?x.n:0),0):denom(i));
  const delta=outcomes.map(([x,y])=>[x-lost[0],y-won[1]]);
  const utility=(x,k)=>(x.win*delta[2][k]+x.tie*delta[1][k]+(x.n-x.win-x.tie)*delta[0][k])/x.n;
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){
    const x=groups[i].match[j];
    if(!eligible[j])continue;
    shover.pay[i*n+j]=x.n/mass[i]*(utility(x,0)-uncontested);
    caller.pay[j*n+i]=x.n/denom(j)*utility(x,1);
  }
  // Alternating CFR+. The caller's counterfactual utility includes the probability
  // of a shove conditional on the caller's cards, before normalising for display.
  function evaluate(k){
    const {pay,diff}=sides[k],other=sides[1-k].freq;
    for(let i=0;i<n;i++){
      let v=k?0:uncontested;
      for(let j=0;j<n;j++)v+=pay[i*n+j]*other[j];
      diff[i]=v;
    }
  }
  function available(k,i){return !k||eligible[i];}
  if(fixed>=0){
    const selected=new Set(keys);
    if(!P.matrix.some((x,i)=>selected.has(x)&&available(fixed,i)))
      throw Error(opener&&fixed===1?'Диапазоны колла и открытия не пересекаются.':'Выберите хотя бы одну группу рук.');
    sides[fixed].freq.set(P.matrix.map((x,i)=>+(selected.has(x)&&available(fixed,i))));
    evaluate(1-fixed);
    sides[1-fixed].freq.set(sides[1-fixed].diff.map((x,i)=>!available(1-fixed,i)?0:x>1e-10?1:x< -1e-10?0:.5));
  }else{
    for(let t=1;t<=iterations;t++){
      for(let k=0;k<2;k++){
        evaluate(k);
        const {freq,yes,no,avg,diff}=sides[k];
        for(let i=0;i<n;i++){
          yes[i]=Math.max(0,yes[i]+(1-freq[i])*diff[i]);
          no[i]=Math.max(0,no[i]-freq[i]*diff[i]);
          freq[i]=yes[i]+no[i]?yes[i]/(yes[i]+no[i]):.5;
          avg[i]+=freq[i]*t;
        }
      }
      if(t%100===0)progress(t/iterations);
    }
    for(const s of sides)for(let i=0;i<n;i++)s.freq[i]=s.avg[i]/(iterations*(iterations+1)/2);
  }
  let push=0,call=0;
  const gains=[0,0];
  const charts=sides.map((side,k)=>{
    evaluate(k);
    return groups.map(({key,hero,match,count},i)=>{
      if(!available(k,i))return {key,hero,count,excluded:true,freq:0,ev:null,call:null,eq:null,tie:null};
      let reach=0,w=0,tie=0;
      for(let j=0;j<n;j++){
        if(!k&&!eligible[j])continue;
        const prob=sides[1-k].freq[j],x=match[j];
        reach+=prob*x.n;w+=prob*x.win;tie+=prob*x.tie;
      }
      const chance=reach/(k?denom(i):mass[i]),freq=side.freq[i],raw=side.diff[i];
      const weight=count/1326*(k?1:mass[i]/denom(i))/opened;
      gains[k]+=weight*(Math.max(0,raw)-freq*raw);
      if(k===0){push+=weight*freq;call+=weight*freq*chance;}
      const ev=k?(reach?raw/chance:null):raw;
      const netCall=!reach?null:k?ev:utility({win:w,tie,n:reach},0);
      return {key,hero,count,freq,ev,call:chance,netCall,eq:reach?(w+tie/2)/reach:null,
        win:reach?w/reach:null,tie:reach?tie/reach:null,needFold:netCall<0?-netCall/(uncontested-netCall):0};
    });
  });
  return {pot,opened,risk,owed,uncontested,rows:charts[0],bb:charts[1],push,call:push?call/push:null,
    showdown:call,gains,fixed,iterations:fixed<0?iterations:0};
}
if(typeof module!=='undefined')module.exports=pushChart;
