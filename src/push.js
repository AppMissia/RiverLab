// All money already posted is sunk. The BB owes half a blind less than
// the SB. Values are relative to folding at each player's own decision.
function pushChart(g,P,progress=()=>{}){
  const {pot,mtt,prizes,stacks,keys,solveMode='call',iterations=1000}=g;
  if(!(pot>=1.5&&pot<=1e6))throw Error('В банке должно быть не менее 1,5 BB.');
  if(stacks.length<2||!stacks.slice(0,2).every(x=>x>0&&x<=1e6)||stacks[0]<=.5)
    throw Error('Проверьте стеки за спиной. У малого блайнда должно остаться больше 0,5 BB.');
  const fixed=solveMode==='call'?1:solveMode==='push'?0:-1;
  if(fixed<0&&(!Number.isInteger(iterations)||iterations<1||iterations>10000))
    throw Error('Выберите от 1 до 10 000 итераций.');
  const risk=Math.min(stacks[0],stacks[1]+.5),owed=risk===stacks[1]+.5?stacks[1]:risk-.5;
  const u=P.payoffs({...g,bet:risk,pot:pot-.5,stacks:stacks.map((x,i)=>i===1?x+.5:x)});
  const [a,b,...rest]=stacks;
  const steal=[a+pot,b,...rest],fold=[a,b+pot,...rest];
  const money=(s,w,l)=>{
    const bounty=g.pko?P.bountyValue(g,s,w,l).values:null;
    return P.icm(s,prizes).map((v,i)=>v+(bounty?.[i]||0));
  };
  const won=mtt?money(steal):[pot,0],lost=mtt?money(fold):[0,pot];
  const uncontested=won[0]-lost[0];
  // Called pot includes the unmatched half-blind in BB's contribution.
  const outcomes=mtt?[
    money([a-risk,b+pot+risk,...rest],1,0),
    money([a+(pot-.5)/2,b+(pot+.5)/2,...rest]),
    money([a+pot+owed,b-owed,...rest],0,1)
  ]:u.call.map(([sb,bb])=>[sb,bb+.5]);
  const groups=P.matchups(typeof showdowns!=='undefined'?showdowns:require('./showdowns'));
  const n=groups.length,vec=()=>new Float64Array(n);
  const sides=[0,1].map(()=>({freq:vec().fill(.5),yes:vec(),no:vec(),avg:vec(),diff:vec(),pay:new Float64Array(n*n)}));
  const [sb,bb]=sides;
  const denom=i=>groups[i].count*1225*1712304;
  const delta=outcomes.map(([x,y])=>[x-lost[0],y-won[1]]);
  const utility=(x,k)=>(x.win*delta[2][k]+x.tie*delta[1][k]+(x.n-x.win-x.tie)*delta[0][k])/x.n;
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){
    const x=groups[i].match[j];
    sb.pay[i*n+j]=x.n/denom(i)*(utility(x,0)-uncontested);
    bb.pay[j*n+i]=x.n/denom(j)*utility(x,1);
  }
  // Alternating CFR+. BB's counterfactual utility includes the probability
  // of a shove conditional on BB's cards, before normalising for display.
  function evaluate(k){
    const {pay,diff}=sides[k],other=sides[1-k].freq;
    for(let i=0;i<n;i++){
      let v=k?0:uncontested;
      for(let j=0;j<n;j++)v+=pay[i*n+j]*other[j];
      diff[i]=v;
    }
  }
  if(fixed>=0){
    const selected=new Set(keys);
    if(!P.matrix.some(x=>selected.has(x)))throw Error('Выберите хотя бы одну группу рук.');
    sides[fixed].freq.set(P.matrix.map(x=>+selected.has(x)));
    evaluate(1-fixed);
    sides[1-fixed].freq.set(sides[1-fixed].diff.map(x=>x>1e-10?1:x< -1e-10?0:.5));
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
      let reach=0,w=0,tie=0;
      for(let j=0;j<n;j++){
        const prob=sides[1-k].freq[j],x=match[j];
        reach+=prob*x.n;w+=prob*x.win;tie+=prob*x.tie;
      }
      const chance=reach/denom(i),freq=side.freq[i],raw=side.diff[i];
      gains[k]+=count/1326*(Math.max(0,raw)-freq*raw);
      if(k===0){push+=count/1326*freq;call+=count/1326*freq*chance;}
      const ev=k?(reach?raw/chance:null):raw;
      const netCall=!reach?null:k?ev:utility({win:w,tie,n:reach},0);
      return {key,hero,count,freq,ev,call:chance,netCall,eq:reach?(w+tie/2)/reach:null,
        win:reach?w/reach:null,tie:reach?tie/reach:null,needFold:netCall<0?-netCall/(uncontested-netCall):0};
    });
  });
  return {risk,owed,uncontested,rows:charts[0],bb:charts[1],push,call:push?call/push:null,
    showdown:call,gains,fixed,iterations:fixed<0?iterations:0};
}
if(typeof module!=='undefined')module.exports=pushChart;
