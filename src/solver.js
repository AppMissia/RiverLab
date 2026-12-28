// River after an OOP check. The IP decision includes a check and one to three
// mutually exclusive bet sizes. OOP observes the size before calling or folding.
function solve(config, engine, progress=()=>{}) {
  const {board,ip,oop,iterations=1200}=config;
  if(board.length!==5 || new Set(board).size!==5) throw Error("Выберите пять разных карт борда.");
  const sizes=[config.bet,...(config.extraBets||[])],n=sizes.length;
  if(n>3||new Set(sizes).size!==n)throw Error('Укажите от одной до трёх разных ставок.');
  const utilities=sizes.map(bet=>engine.payoffs({...config,bet}));
  const a=engine.combos(ip,board),b=engine.combos(oop,board);
  const A=a.length,B=b.length;
  const zeros=size=>new Float64Array(size);
  // Group both ranges by hand strength once. For each hero combo, the sum
  // over opponents is the full weight minus both blocked card weights, plus
  // one copy of the identical combo, which was subtracted twice.
  const strengths=new Map();
  function group(range,side){
    range.forEach((hand,i)=>{
      const score=engine.evaluate(hand.concat(board));
      if(!strengths.has(score))strengths.set(score,[[],[]]);
      strengths.get(score)[side].push(i);
    });
  }
  group(a,0);group(b,1);
  const groups=[...strengths.keys()].sort((x,y)=>x-y).map(s=>strengths.get(s));
  function projection(source,target,side){
    const same=Array(2704).fill(-1);
    source.forEach(([x,y],i)=>same[x*52+y]=i);
    const match=target.map(([x,y])=>same[x*52+y]);
    const total=zeros(52),lower=zeros(52),equal=zeros(52);
    return function sum(weights,weak,tie,strong,out){
      total.fill(0);lower.fill(0);
      let all=0,less=0;
      for(let i=0;i<source.length;i++){
        const h=source[i],w=weights[i];
        total[h[0]]+=w;total[h[1]]+=w;all+=w;
      }
      for(const pair of groups){
        const src=pair[side],dst=pair[1-side];
        let eq=0;
        for(const i of src){
          const h=source[i],w=weights[i];
          equal[h[0]]+=w;equal[h[1]]+=w;eq+=w;
        }
        for(const j of dst){
          const x=target[j][0],y=target[j][1],both=match[j]<0?0:weights[match[j]];
          const tied=eq-equal[x]-equal[y]+both;
          const weaker=less-lower[x]-lower[y];
          const stronger=all-total[x]-total[y]+both-tied-weaker;
          out[j]=weak*weaker+tie*tied+strong*stronger;
        }
        for(const i of src){
          const h=source[i],w=weights[i];
          equal[h[0]]=0;equal[h[1]]=0;lower[h[0]]+=w;lower[h[1]]+=w;
        }
        less+=eq;
      }
    };
  }
  const facingB=projection(b,a,1),facingA=projection(a,b,0);
  const reach=zeros(A),ones=zeros(B).fill(1);
  facingB(ones,1,1,1,reach);
  const total=reach.reduce((s,x)=>s+x,0);
  if(!total)throw Error('Нет совместимых рук. Расширьте оба диапазона.');
  const base=zeros(A),u=utilities[0];
  facingB(ones,...[2,1,0].map(k=>u.take[0]-u.check[k][0]),base);
  const branches=utilities.map((pay,size)=>({
    bet:sizes[size],p:zeros(A).fill(1/(n+1)),q:zeros(B).fill(.5),
    ipValues:[2,1,0].map(k=>pay.call[k][0]-pay.take[0]),
    oopValues:[0,1,2].map(k=>pay.call[k][1]-pay.take[1]),
    dp:zeros(A),dq:zeros(B),sumP:zeros(A),sumQ:zeros(B),
    betRegret:zeros(A),foldRegret:zeros(B),callRegret:zeros(B)
  }));
  const checkRegret=zeros(A);
  function ipValues(){
    for(const t of branches){
      facingB(t.q,...t.ipValues,t.dp);
      for(let i=0;i<A;i++)t.dp[i]+=base[i];
    }
  }
  function oopValues(){
    for(const t of branches)facingA(t.p,...t.oopValues,t.dq);
  }
  // Alternating CFR+ with linear averaging. Each player's own reach prior
  // to their single decision is one. OOP advantages include the IP bet reach.
  for(let step=1;step<=iterations;step++){
    ipValues();
    for(let i=0;i<A;i++){
      let avg=0;
      for(const t of branches)avg+=t.p[i]*t.dp[i];
      let sum=checkRegret[i]=Math.max(0,checkRegret[i]-avg);
      for(const t of branches){
        t.sumP[i]+=step*t.p[i];
        t.betRegret[i]=Math.max(0,t.betRegret[i]+t.dp[i]-avg);
        sum+=t.betRegret[i];
      }
      for(const t of branches)t.p[i]=sum?t.betRegret[i]/sum:1/(n+1);
    }
    oopValues();
    for(const t of branches)for(let j=0;j<B;j++){
      const x=t.q[j],d=t.dq[j];
      t.sumQ[j]+=step*x;
      const fold=t.foldRegret[j]=Math.max(0,t.foldRegret[j]-x*d);
      const call=t.callRegret[j]=Math.max(0,t.callRegret[j]+(1-x)*d);
      t.q[j]=fold+call?call/(fold+call):.5;
    }
    if(step%50===0)progress(step/iterations);
  }
  const weight=iterations*(iterations+1)/2;
  for(const t of branches){
    for(let i=0;i<A;i++)t.p[i]=t.sumP[i]/weight;
    for(let j=0;j<B;j++)t.q[j]=t.sumQ[j]/weight;
  }
  ipValues();oopValues();
  let gapA=0,gapB=0;
  for(let i=0;i<A;i++){
    let best=0,avg=0;
    for(const t of branches){best=Math.max(best,t.dp[i]);avg+=t.p[i]*t.dp[i];}
    gapA+=best-avg;
  }
  function summarize(hands,prob,weights,delta){
    const rows=[];
    let sum=0,n=0;
    for(let i=0;i<hands.length;i++)if(weights[i]>1e-10){
      rows.push({hand:hands[i],freq:prob[i],delta:delta[i]/weights[i],weight:weights[i]});
      sum+=prob[i]*weights[i];n+=weights[i];
    }
    rows.sort((x,y)=>y.freq-x.freq);
    return {rows,freq:n?sum/n:null};
  }
  const lines=branches.map(t=>{
    const called=zeros(B);
    facingA(t.p,1,1,1,called);
    for(let j=0;j<B;j++)gapB+=Math.max(0,t.dq[j])-t.q[j]*t.dq[j];
    return {bet:t.bet,ip:summarize(a,t.p,reach,t.dp),oop:summarize(b,t.q,called,t.dq)};
  });
  const check=Math.max(0,1-lines.reduce((s,l)=>s+l.ip.freq,0));
  return {lines,check,...lines[0],gapA:Math.max(0,gapA/total),gapB:Math.max(0,gapB/total),total,iterations};
}
if(typeof module!=='undefined')module.exports=solve;
