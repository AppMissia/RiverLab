// River after an OOP check. The IP decision includes a check and one to three
// mutually exclusive bet sizes. OOP observes the size before folding, calling or raising once.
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
  const canRaise=!!config.allowRaise;
  if(canRaise&&!(config.raiseTo>=2*Math.max(...sizes)))throw Error('Чек-рейз должен быть как минимум вдвое больше самой большой ставки.');
  const raised=canRaise?engine.payoffs({...config,bet:config.raiseTo}):null;
  const fixed=config.lock?new Set(config.lockKeys):null;
  const locked=b.map(h=>!!fixed?.has(engine.label(...h)));
  const qLock=config.lockCall/100,rLock=canRaise?config.lockRaise/100:0;
  if(fixed&&(!locked.some(Boolean)||!(qLock>=0&&rLock>=0&&qLock+rLock<=1)))
    throw Error('Проверьте выбранные руки и частоты колла и рейза. Их сумма не может быть больше 100%.');
  const payOrder=[2,1,0],respondOrder=[0,1,2];
  const branches=utilities.map((pay,size)=>{
    const t={bet:sizes[size],p:zeros(A).fill(1/(n+1)),q:zeros(B).fill(canRaise?1/3:.5),
      ipValues:payOrder.map(k=>pay.call[k][0]-pay.take[0]),
      oopValues:respondOrder.map(k=>pay.call[k][1]-pay.take[1]),
      dp:zeros(A),dq:zeros(B),sumP:zeros(A),sumQ:zeros(B),
      betRegret:zeros(A),foldRegret:zeros(B),callRegret:zeros(B),
      raise:zeros(B).fill(canRaise?1/3:0),dr:zeros(B),sumR:zeros(B),raiseRegret:zeros(B),
      stay:zeros(A).fill(.5),ds:zeros(A),sumS:zeros(A),stayRegret:zeros(A),giveRegret:zeros(A)};
    if(canRaise){
      // If IP folds to the check-raise, the unmatched chips come back to
      // OOP. The settled pot is the same as losing the original called bet.
      t.foldA=pay.call[0][0]-pay.take[0];
      t.foldB=pay.call[0][1]-pay.take[1];
      t.highA=payOrder.map(k=>raised.call[k][0]-pay.call[0][0]);
      t.highB=respondOrder.map(k=>raised.call[k][1]-pay.call[0][1]);
    }
    for(let j=0;j<B;j++)if(locked[j]){t.q[j]=qLock;t.raise[j]=rLock;}
    return t;
  });
  const checkRegret=zeros(A),tempA=zeros(A),tempB=zeros(B),joint=zeros(A);
  function ipValues(){
    for(const t of branches){
      facingB(t.q,...t.ipValues,t.dp);
      for(let i=0;i<A;i++)t.dp[i]+=base[i];
      if(canRaise){
        facingB(t.raise,t.foldA,t.foldA,t.foldA,tempA);
        facingB(t.raise,...t.highA,t.ds);
        for(let i=0;i<A;i++)t.dp[i]+=tempA[i]+t.stay[i]*t.ds[i];
      }
    }
  }
  function oopValues(){
    for(const t of branches){
      facingA(t.p,...t.oopValues,t.dq);
      if(canRaise){
        for(let i=0;i<A;i++)joint[i]=t.p[i]*t.stay[i];
        facingA(joint,...t.highB,t.dr);
        facingA(t.p,t.foldB,t.foldB,t.foldB,tempB);
        for(let j=0;j<B;j++)t.dr[j]+=tempB[j];
      }
    }
  }
  // Alternating CFR+ with realization-weighted linear averaging.
  for(let step=1;step<=iterations;step++){
    ipValues();
    for(let i=0;i<A;i++){
      let avg=0;
      for(const t of branches)avg+=t.p[i]*t.dp[i];
      let sum=checkRegret[i]=Math.max(0,checkRegret[i]-avg);
      for(const t of branches){
        t.sumP[i]+=step*t.p[i];
        if(canRaise){
          t.sumS[i]+=step*t.p[i]*t.stay[i];
          const left=t.giveRegret[i]=Math.max(0,t.giveRegret[i]-t.stay[i]*t.ds[i]);
          const right=t.stayRegret[i]=Math.max(0,t.stayRegret[i]+(1-t.stay[i])*t.ds[i]);
          t.stay[i]=left+right?right/(left+right):.5;
        }
        t.betRegret[i]=Math.max(0,t.betRegret[i]+t.dp[i]-avg);
        sum+=t.betRegret[i];
      }
      for(const t of branches)t.p[i]=sum?t.betRegret[i]/sum:1/(n+1);
    }
    oopValues();
    for(const t of branches)for(let j=0;j<B;j++){
      const avg=t.q[j]*t.dq[j]+t.raise[j]*t.dr[j];
      t.sumQ[j]+=step*t.q[j];t.sumR[j]+=step*t.raise[j];
      if(locked[j])continue;
      const fold=t.foldRegret[j]=Math.max(0,t.foldRegret[j]-avg);
      const call=t.callRegret[j]=Math.max(0,t.callRegret[j]+t.dq[j]-avg);
      const up=canRaise?(t.raiseRegret[j]=Math.max(0,t.raiseRegret[j]+t.dr[j]-avg)):0;
      const sum=fold+call+up;
      t.q[j]=sum?call/sum:canRaise?1/3:.5;
      t.raise[j]=sum?up/sum:canRaise?1/3:0;
    }
    if(step%50===0)progress(step/iterations);
  }
  const weight=iterations*(iterations+1)/2;
  for(const t of branches){
    for(let i=0;i<A;i++){
      t.p[i]=t.sumP[i]/weight;
      if(canRaise)t.stay[i]=t.sumP[i]?t.sumS[i]/t.sumP[i]:.5;
    }
    for(let j=0;j<B;j++){t.q[j]=t.sumQ[j]/weight;t.raise[j]=t.sumR[j]/weight;}
  }
  ipValues();oopValues();
  let gapA=0,gapB=0,unlockedGain=0,advantage=0;
  for(let i=0;i<A;i++){
    let best=0,avg=0;
    for(const t of branches){
      // A best response can change both the initial bet and the later call.
      best=Math.max(best,t.dp[i]+Math.max(0,t.ds[i])-t.stay[i]*t.ds[i]);
      avg+=t.p[i]*t.dp[i];
    }
    gapA+=best-avg;advantage+=avg;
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
    for(let j=0;j<B;j++){
      const gain=Math.max(0,t.dq[j],t.dr[j])-t.q[j]*t.dq[j]-t.raise[j]*t.dr[j];
      if(locked[j])unlockedGain+=gain;
      else gapB+=gain;
    }
    const line={bet:t.bet,ip:summarize(a,t.p,reach,t.dp),oop:summarize(b,t.q,called,t.dq)};
    if(canRaise){
      line.raise=summarize(b,t.raise,called,t.dr);
      facingB(t.raise,1,1,1,tempA);
      for(let i=0;i<A;i++){t.ds[i]*=t.p[i];tempA[i]*=t.p[i];}
      line.stay=summarize(a,t.stay,tempA,t.ds);
    }
    return line;
  });
  const check=Math.max(0,1-lines.reduce((s,l)=>s+l.ip.freq,0));
  return {lines,check,...lines[0],gapA:Math.max(0,gapA/total),gapB:Math.max(0,gapB/total),total,iterations,
    unlockedGain:Math.max(0,unlockedGain/total),advantage:advantage/total,locked:locked.filter(Boolean).length};
}
if(typeof module!=='undefined')module.exports=solve;
