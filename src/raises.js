// Heads-up continuation after an observed open. A flat call ends betting
// and runs the board to showdown. Positions are BB, opener, then bystanders.
function solveRaises(g,P,progress=()=>{}){
  const {opener,openTo,threeTo,fourTo,stacks,pot,mtt,prizes,iterations=500}=g;
  const opening=new Set(g.openKeys);
  if(!['BTN','SB'].includes(opener)||!P.matrix.some(h=>opening.has(h)))
    throw Error('Выберите позицию и руки открытия.');
  if(!Number.isInteger(iterations)||iterations<1||iterations>5000)throw Error('Нужно от 1 до 5 000 итераций.');
  if(!(pot>=1.5&&pot<=1e6)||!stacks.slice(0,2).every(x=>x>0&&x<=1e6)||stacks.length<2)
    throw Error('Проверьте стеки и банк. В банке должно быть не менее 1,5 BB.');
  if(mtt&&opener==='BTN'&&stacks.length<3)throw Error('При открытии BTN укажите также стек сбросившего SB.');
  // Validate the same payout, rake and stack rules as the other solvers.
  P.payoffs({...g,bet:Math.min(stacks[0],stacks[1])});
  const posted=[1,opener==='SB'?0.5:0];
  const depth=posted.map((p,i)=>p+stacks[i]);
  const cap=Math.min(...depth),eps=8*Number.EPSILON*Math.max(1,cap);
  if(!Number.isFinite(openTo)||openTo<2||openTo>=cap-eps)
    throw Error('Укажите открытие от 2 BB и меньше эффективного стека.');
  for(const [size,min,name] of [[threeTo,2*openTo-1,'3-бет'],[fourTo,2*threeTo-openTo,'4-бет']]){
    if(size===0)continue;
    if(!Number.isFinite(size)||size<min-eps||size>=cap-eps)
      throw Error(name+' должен быть от '+Number(min.toFixed(6))+' BB и меньше '+Number(cap.toFixed(6))+' BB. Для отключения размера укажите 0.');
  }
  if(!threeTo&&fourTo)throw Error('Для обычного 4-бета сначала задайте 3-бет.');
  const groups=P.matchups(typeof showdowns!=='undefined'?showdowns:require('./showdowns'));
  const seats=[groups,groups.filter(x=>opening.has(x.key))];
  const N=seats.map(side=>side.length),vec=n=>new Float64Array(n);
  const total=seats[1].reduce((s,x)=>s+x.count,0)*1225*1712304;
  const prob=[vec(N[0]*N[1]),vec(N[0]*N[1])];
  const pairs=[];
  for(let i=0;i<N[0];i++)for(let j=0;j<N[1];j++){
    const x=seats[1][j].match[i]; // win is from the opener's perspective.
    const a=i*N[1]+j,b=j*N[0]+i;
    prob[0][a]=prob[1][b]=x.n/total;
    pairs.push({a,b,win:x.win/total,tie:x.tie/total,lose:(x.n-x.win-x.tie)/total});
  }
  // Utility at each leaf. Uncalled chips are returned and only matched
  // showdowns pay rake. A PKO is paid only if the loser has zero chips.
  function money(changes,winner){
    if(!mtt)return changes;
    const end=stacks.map((x,i)=>i<2?x+changes[i]:x);
    if(winner!=null&&Math.abs(end[1-winner])<eps)end[1-winner]=0;
    const bounty=g.pko?P.bountyValue(g,end,winner,winner==null?-1:1-winner).values:null;
    return P.icm(end,prizes).slice(0,2).map((v,i)=>v+(bounty?.[i]||0));
  }
  const offset=money([0,pot]);
  const relative=pay=>pay.map((v,i)=>v-offset[i]);
  const showdownsBySize=new Map();
  function showdown(to){
    if(showdownsBySize.has(to))return showdownsBySize.get(to);
    const paid=posted.map(p=>to-p),bank=pot+paid[0]+paid[1];
    const net=bank-(mtt?0:Math.min(bank*(g.rake||0)/100,g.cap||Infinity));
    const [won,lost,split]=[[net,0],[0,net],[net/2,net/2]].map((shares,index)=>
      relative(money(shares.map((x,i)=>x-paid[i]),index<2?index:null)));
    const tables=prob.map(p=>vec(p.length));
    for(const {a,b,win,tie,lose} of pairs){
      tables[0][a]=won[0]*lose+lost[0]*win+split[0]*tie;
      tables[1][b]=won[1]*lose+lost[1]*win+split[1]*tie;
    }
    showdownsBySize.set(to,tables);
    return tables;
  }
  // Each raise has a unique history. Retain both the small raise and jam
  // when legal, and keep direct jam responses separate from later jams.
  const nodes=[];
  function build(actor,previous,to,level,allIn){
    const id=nodes.length,n=N[actor],other=1-actor;
    const cost=previous-posted[actor];
    const fold=relative(money(actor?[pot+cost,-cost]:[-cost,pot+cost]));
    const node={id,actor,level,allIn,to,bank:pot+cost+to-posted[other],due:to-previous,
      fold,call:showdown(to),actions:[],value:N.map(vec),scratch:vec(n)};
    nodes.push(node);
    node.actions.push({name:'fold'},{name:'call'});
    if(!allIn){
      const small=level===2?threeTo:level===3?fourTo:0;
      if(small)node.actions.push({name:'raise',to:small,child:build(other,to,small,level+1,false)});
      node.actions.push({name:'jam',to:cap,child:build(other,to,cap,level+1,true)});
    }
    for(const action of node.actions){
      action.freq=vec(n).fill(1/node.actions.length);
      action.regret=vec(n);action.sum=vec(n);action.ev=vec(n);
      action.reach=vec(n);
    }
    return node;
  }
  const root=build(0,1,openTo,2,false);
  const ones=N.map(n=>vec(n).fill(1));
  // CFR+ with alternating updates. Counterfactual values include chance
  // and the other player's reach only. Average policies use own reach.
  function dot(matrix,row,v){
    let y=0;
    for(let j=0;j<v.length;j++)y+=matrix[row+j]*v[j];
    return y;
  }
  function walk(node,k,own,opp,t,best){
    const {actor,actions,value,scratch}=node,out=value[k],n=N[k],m=N[1-k];
    const us=actor===k;
    out.fill(0);
    for(const a of actions){
      const reach=us?own:opp;
      for(let i=0;i<reach.length;i++)a.reach[i]=reach[i]*a.freq[i];
      if(a.child){
        const v=walk(a.child,k,us?a.reach:own,us?opp:a.reach,t,best);
        if(us)a.ev.set(v);
        else for(let i=0;i<n;i++)out[i]+=v[i];
      }else{
        const fold=a.name==='fold',table=fold?prob[k]:node.call[k],scale=fold?node.fold[k]:1;
        for(let i=0;i<n;i++){
          const v=scale*dot(table,i*m,us?opp:a.reach);
          if(us)a.ev[i]=v;
          else out[i]+=v;
        }
      }
    }
    if(!us)return out;
    for(let i=0;i<n;i++){
      let v=best?-Infinity:0;
      for(const a of actions)v=best?Math.max(v,a.ev[i]):v+a.freq[i]*a.ev[i];
      out[i]=v;
      if(t){
        let norm=0;
        for(const a of actions){
          a.sum[i]+=t*a.reach[i];
          a.regret[i]=Math.max(0,a.regret[i]+a.ev[i]-v);
          norm+=a.regret[i];
        }
        for(const a of actions)a.freq[i]=norm?a.regret[i]/norm:1/actions.length;
      }else if(!best){
        scratch[i]=dot(prob[k],i*m,opp);
        node.own=own;
      }
    }
    return out;
  }
  const traverse=(k,t=0,best=false)=>walk(root,k,ones[k],ones[1-k],t,best).reduce((s,v)=>s+v,0);
  for(let t=1;t<=iterations;t++){
    traverse(0,t);traverse(1,t);
    if(t%50===0)progress(t/iterations);
  }
  for(const {actor,actions} of nodes)for(let i=0;i<N[actor];i++){
    let norm=0;
    for(const a of actions)norm+=a.sum[i];
    for(const a of actions)a.freq[i]=norm?a.sum[i]/norm:1/actions.length;
  }
  const gains=[0,1].map(k=>{
    const best=traverse(k,0,true);
    return Math.max(0,best-traverse(k));
  });
  const result=nodes.map(({id,actor,level,allIn,to,bank,due,actions,own,scratch})=>{
    const totals=actions.map(()=>0);
    let reach=0;
    const rows=seats[actor].map(({key,hero},i)=>{
      const weight=own[i]*scratch[i];
      reach+=weight;
      const freq=actions.map((a,j)=>{
        totals[j]+=weight*a.freq[i];
        return a.freq[i];
      });
      const ev=actions.map(a=>scratch[i]?(a.ev[i]-actions[0].ev[i])/scratch[i]:null);
      return {key,hero,weight,freq,ev};
    });
    return {id,actor,level,allIn,to,bank,due,reach,rows,
      actions:actions.map(({name,to,child},j)=>({name,to,next:child?.id,rate:reach?totals[j]/reach:null}))};
  });
  return {nodes:result,gains,iterations,cap};
}
if(typeof module!=='undefined')module.exports=solveRaises;
