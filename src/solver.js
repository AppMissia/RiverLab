// River subgame after an initial check. IP checks back or bets, OOP folds or calls.
// One information set per legal combo and player. Uniform prior over compatible deals.
function solve(config, engine, progress=()=>{}) {
  const {board,ip,oop,iterations=1200}=config;
  if(board.length!==5 || new Set(board).size!==5) throw Error("Выберите пять разных карт борда.");
  const u=engine.payoffs(config);
  const a=engine.combos(ip,board), b=engine.combos(oop,board);
  const scores=hands=>hands.map(h=>engine.evaluate(h.concat(board)));
  const A=scores(a), B=scores(b);
  const pairs=new Uint8Array(a.length*b.length);
  const reachA=new Float64Array(a.length), reachB=new Float64Array(b.length);
  let total=0;
  for(let i=0;i<a.length;i++)for(let j=0;j<b.length;j++){
    if(a[i].includes(b[j][0])||a[i].includes(b[j][1])) continue;
    pairs[i*b.length+j]=A[i]>B[j]?3:A[i]===B[j]?2:1;
    total++;reachA[i]++;reachB[j]++;
  }
  if(!total)throw Error("Нет совместимых рук. Расширьте оба диапазона.");
  const zeros=n=>new Float64Array(n);
  const p=zeros(a.length).fill(.5), q=zeros(b.length).fill(.5);
  const dp=zeros(a.length), dq=zeros(b.length);
  const pSum=zeros(a.length), qSum=zeros(b.length);
  const rp0=zeros(a.length), rp1=zeros(a.length), rq0=zeros(b.length), rq1=zeros(b.length);
  const base=[0], bet=[0], call=[0];
  for(let k=0;k<3;k++){
    base.push(u.take[0]-u.check[k][0]);
    bet.push(u.call[k][0]-u.take[0]);
    call.push(u.call[k][1]-u.take[1]);
  }
  // Unnormalised action value differences. OOP reach includes the IP bet.
  function differences(step){
    dq.fill(0);
    for(let i=0;i<a.length;i++){
      let d=0,offset=i*b.length;
      for(let j=0;j<b.length;j++){
        const k=pairs[offset+j];
        d+=base[k]+q[j]*bet[k];
      }
      dp[i]=d;
    }
    // Alternating CFR+: OOP responds to the freshly updated IP strategy.
    if(step) update(p,dp,rp0,rp1,pSum,step);
    for(let i=0;i<a.length;i++){
      const offset=i*b.length;
      if(!p[i])continue;
      for(let j=0;j<b.length;j++)dq[j]+=p[i]*call[pairs[offset+j]];
    }
  }
  function update(strategy,delta,r0,r1,sum,weight){
    for(let k=0;k<strategy.length;k++){
      const x=strategy[k];
      sum[k]+=weight*x;
      r0[k]=Math.max(0,r0[k]-x*delta[k]);
      r1[k]=Math.max(0,r1[k]+(1-x)*delta[k]);
      strategy[k]=r0[k]+r1[k]?r1[k]/(r0[k]+r1[k]):.5;
    }
  }
  for(let step=1;step<=iterations;step++){
    differences(step);
    update(q,dq,rq0,rq1,qSum,step);
    if(step%50===0)progress(step/iterations);
  }
  const weight=iterations*(iterations+1)/2;
  for(let i=0;i<p.length;i++)p[i]=pSum[i]/weight;
  for(let j=0;j<q.length;j++)q[j]=qSum[j]/weight;
  differences();
  const gap=(delta,prob)=>delta.reduce((s,d,i)=>s+Math.max(0,d)-prob[i]*d,0)/total;
  const reachCall=zeros(b.length);
  for(let i=0;i<a.length;i++)for(let j=0;j<b.length;j++)if(pairs[i*b.length+j])reachCall[j]+=p[i];
  function summarize(hands,prob,reach,delta){
    const rows=[];
    let sum=0,n=0;
    for(let i=0;i<hands.length;i++)if(reach[i]>1e-10){
      rows.push({hand:hands[i],freq:prob[i],delta:delta[i]/reach[i],weight:reach[i]});
      sum+=prob[i]*reach[i];n+=reach[i];
    }
    rows.sort((x,y)=>y.freq-x.freq);
    return {rows,freq:n?sum/n:null};
  }
  return {ip:summarize(a,p,reachA,dp),oop:summarize(b,q,reachCall,dq),
    gapA:gap(dp,p),gapB:gap(dq,q),total,iterations};
}
if(typeof module!=="undefined")module.exports=solve;
