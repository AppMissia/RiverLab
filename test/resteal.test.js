const test=require('node:test');
const assert=require('node:assert/strict');
const P=require('../src/math'),solve=require('../src/push');
const grid=P.matchups(require('../src/showdowns'));
const close=(x,y,eps=1e-9)=>assert.ok(Math.abs(x-y)<eps,x+' vs '+y);
const base={stacks:[14,15,6],opener:'BTN',openTo:2.5,openKeys:P.presets[2].keys,solveMode:'both',pot:1.5};
test('Size comparison is conditional on an open, with the folded small blind in the pot',()=>{
  for(const [openTo,ev] of [[2,.075],[2.5,.151],[3,.171]]){
    const r=solve({...base,openTo},P);
    close(r.pot,openTo+1.5);close(r.owed,15-openTo);close(r.risk,14);
    const a5=r.rows.find(x=>x.key==='A5s');
    close(a5.ev,ev,.0005);
    const called=30.5*a5.eq-14;
    close(a5.ev,called*a5.call+(1-a5.call)*(1.5+openTo));
    assert.ok(r.gains[0]+r.gains[1]<.0001);
  }
});
test('A fixed calling range intersects the opening range and uses conditional blockers',()=>{
  const g={...base,openKeys:['AA','KK'],solveMode:'call',keys:['AA','QQ'],rake:5,cap:.4};
  const r=solve(g,P);
  close(r.opened,12/1326);
  for(const [key,chance] of [['AA',1/7],['KK',6/7],['AKs',.5],['A2o',1/3]]){
    const x=r.rows.find(x=>x.key===key);
    close(x.call,chance);
    close(x.netCall,30.1*x.eq-14);
    close(x.ev,chance*x.netCall+(1-chance)*4);
  }
  assert.equal(r.bb.filter(x=>!x.excluded).length,2);
  assert.equal(r.bb.find(x=>x.key==='QQ').ev,null);
  assert.equal(r.bb.find(x=>x.key==='KK').freq,0);
  close(r.gains[0],0);
});
// Price each outcome directly from the final stacks and reweight the
// strategies by counting all compatible pairs of concrete pocket cards.
for(const opener of ['BTN','SB'])test('Independent PKO terminal payouts, conditional EV and best responses vs '+opener,()=>{
  const btn=opener==='BTN',chips=btn?30.5:30;
  const g={...base,opener,openKeys:['AA','QQ','A5s','KQo','JTs','66','ATo','K9s','T9s'],
    mtt:true,pko:true,bounties:[50,90,40],cashShare:50,prizes:[500,300,0],stacks:[14,btn?15:14.5,6]};
  const r=solve(g,P);
  const value=(a,k)=>{
    const b=chips-a,paid=a===0?25:b===0?45:0;
    const stack=k?b:a;
    return P.icm([a,b,6],g.prizes)[k]+(stack?paid:0)+(180-paid)*stack/(chips+6);
  };
  const total=P.combos(g.openKeys).length*1225;
  let reach=0,calls=0;
  const gain=[0,0];
  const data=r.bb.map(()=>({ev:0,weight:0}));
  const outcome=[0,chips/2,chips].map(a=>[value(a,0)-value(14,0),value(a,1)-value(chips-12.5,1)]);
  const steal=value(chips-12.5,0)-value(14,0);
  close(steal,r.uncontested);
  for(const [i,x] of r.rows.entries()){
    const legal=P.combos(g.openKeys,x.hero);
    let sum=0,actions=0;
    for(const [j,y] of r.bb.entries()){
      if(!g.openKeys.includes(y.key))continue;
      const matches=legal.filter(h=>P.label(...h)===y.key).length*x.count;
      const m=grid[i].match[j];
      const ev=k=>(m.win*outcome[2][k]+m.tie*outcome[1][k]+(m.n-m.win-m.tie)*outcome[0][k])/m.n;
      sum+=matches*(y.freq*ev(0)+(1-y.freq)*steal);
      actions+=matches*y.freq;
      data[j].ev+=matches*x.freq*ev(1);
      data[j].weight+=matches*x.freq;
    }
    close(sum/(x.count*legal.length),x.ev);
    close(actions/(x.count*legal.length),x.call);
    gain[0]+=(Math.max(0,sum)-x.freq*sum)/total;
    reach+=x.count*legal.length*x.freq/total;
    calls+=actions*x.freq/total;
  }
  for(const [i,y] of r.bb.entries())if(!y.excluded){
    const {weight,ev}=data[i];
    close(y.ev,ev/weight);
    close(y.call,weight/(1225*y.count));
    gain[1]+=(Math.max(0,ev)-y.freq*ev)/total;
  }
  close(reach,r.push);close(calls,r.showdown);close(calls/reach,r.call);
  close(gain[0],r.gains[0]);close(gain[1],r.gains[1]);
});
test('Short stacks, partial all-in raises, antes and a locked BB',()=>{
  for(const stacks of [[14,3],[2,15]]){
    const r=solve({...base,pot:2.5,stacks,solveMode:'push',keys:['AA']},P);
    close(r.risk,2);close(r.owed,.5);close(r.pot,5);
    close(r.gains[1],0);
    const kk=r.bb.find(x=>x.key==='KK');
    close(kk.call,6/1225);close(kk.ev,kk.eq*7.5-.5);
  }
  for(const bad of [{openKeys:[]},{openTo:1.9},{openTo:15},{stacks:[1.5,20]},
    {opener:'UTG'},{mtt:true,stacks:[5,8],prizes:[100,0]},
    {openKeys:['TT'],keys:['QQ'],solveMode:'call'}])assert.throws(()=>solve({...base,...bad},P));
});
test('Equal fractional stacks allow a knockout on either side of a PKO',()=>{
  const g={...base,mtt:true,pko:true,stacks:[3.1,4.1,6],prizes:[100,50,0],bounties:[120,30,50],cashShare:50};
  const zero=[];
  solve(g,{...P,bountyValue:(game,stacks,w,l)=>{
    if(l!=null)zero.push(stacks[l]);
    return P.bountyValue(game,stacks,w,l);
  }});
  assert.deepEqual(zero,[0,0]);
});
