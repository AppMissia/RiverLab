const test=require('node:test');
const assert=require('node:assert/strict');
const P=require('../src/math');
const solve=require('../src/raises');
const field=require('../src/field');
const groups=P.matchups(require('../src/showdowns'));
const close=(a,b,t=1e-8)=>assert.ok(Math.abs(a-b)<t,a+' vs '+b);
const base={opener:'BTN',stacks:[39,40,12],pot:1.5,openKeys:P.presets[2].keys,
  openTo:3,threeTo:9,fourTo:20,iterations:1000};

test('Default tree has six distinct decision points and exact call EV',()=>{
  const r=solve(base,P);
  assert.deepEqual(r.nodes.map(n=>[n.actor,n.to,n.bank,n.due]),[
    [0,3,4.5,2],[1,9,12.5,6],[0,20,29.5,11],
    [1,40,60.5,20],[0,40,49.5,31],[1,40,43.5,37]]);
  assert.ok(r.gains[0]+r.gains[1]<.001);
  const root=r.nodes[0];
  for(const x of root.rows.filter(x=>['AA','AQs','72o','AKo'].includes(x.key))){
    const eq=field({board:[],seats:[{exact:x.hero},{keys:base.openKeys}]},P).players[0].eq;
    close(x.ev[1],eq*6.5-2);
  }
  for(const node of r.nodes){
    close(node.actions.reduce((s,x)=>s+x.rate,0),1);
    for(const a of node.actions)if(a.next!=null)close(node.reach*a.rate,r.nodes[a.next].reach);
    for(const x of node.rows){
      assert.ok(x.freq.every(f=>f>=0&&f<=1));
      close(x.freq.reduce((s,f)=>s+f,0),1);close(x.ev[0],0);
    }
  }
});

// Independent scalar game tree. Enumerate all pure plans separately for
// each private hand, average over every possible opponent before maximizing.
for(const mode of ['rake','ICM','PKO'])test('Reprice all decisions and brute-force both best responses with '+mode,()=>{
  const sb=mode!=='rake';
  const g={...base,stacks:[18,sb?15.5:16,9],opener:sb?'SB':'BTN',pot:2.5,
    openKeys:['AA','JJ','AKo','87s','A5s'],iterations:120,openTo:2.5,threeTo:6,fourTo:10,
    mtt:sb,prizes:[300,120,0],pko:mode==='PKO',bounties:[60,120,30],cashShare:50,
    rake:5,cap:.75};
  const {nodes,gains}=solve(g,P);
  const total=P.combos(g.openKeys).length*1225;
  const maps=nodes.map(n=>new Map(n.rows.map(x=>[x.key,x])));
  // Contributions fixed independently of the solver's returned tree.
  const prices=[[1,2.5],[6,2.5],[6,10],[16,10],[6,16],[16,2.5]];
  const child=[[1,5],[2,4],[3],[],[],[]];
  const posted=[1,sb?0.5:0];
  const factor=(i,j)=>groups[i].match[j].n/(1712304*total);
  const hands=[P.matrix.map((_,i)=>i),g.openKeys.map(x=>P.matrix.indexOf(x))];
  for(let k=0;k<2;k++){
    const cache=new Map();
    function settle(a,b){
      if(!g.mtt)return k?b:a;
      const end=[18+a,15.5+b,9];
      const key=end.join();
      if(!cache.has(key)){
        const bounty=end[1]===0?60:0;
        const prize=P.icm(end,g.prizes)[k];
        cache.set(key,prize+(g.pko?end[k]*(210-bounty)/45+(k?0:bounty):0));
      }
      return cache.get(key);
    }
    const value=prices.map((bets,id)=>{
      const paid=bets.map((x,i)=>x-posted[i]),pot=g.pot+paid[0]+paid[1];
      const folder=nodes[id].actor,refund=paid[folder];
      const fold=folder?settle(g.pot+refund,-refund):settle(-refund,g.pot+refund);
      const [a,b]=posted.map(p=>Math.max(...bets)-p);
      const bank=pot+Math.abs(bets[0]-bets[1]);
      const net=g.mtt?bank:bank-Math.min(.75,bank*.05);
      return [fold,settle(net-a,-b),settle(-a,net-b),settle(net/2-a,net/2-b)];
    });
    let plans=[{}];
    for(const n of nodes)if(n.actor===k)
      plans=plans.flatMap(plan=>n.actions.map((_,i)=>({...plan,[n.id]:i})));
    let gain=0;
    for(const own of hands[k]){
      const sums=plans.map(()=>0);
      const values=nodes.map(n=>n.actions.map(()=>0)),weights=nodes.map(()=>0);
      let current=0;
      for(const other of hands[1-k]){
        const [i,j]=k?[other,own]:[own,other],pair=groups[i].match[j];
        const rows=nodes.map((n,id)=>maps[id].get(P.matrix[n.actor?j:i]));
        const leaves=value.map(([fold,win,loss,tie])=>[fold,
          (pair.win*win+(pair.n-pair.win-pair.tie)*loss+pair.tie*tie)/pair.n]);
        function walk(id,reach,plan){
          if(plan&&id in plan){
            const move=plan[id];
            return move<2?leaves[id][move]:walk(child[id][move-2],reach,plan);
          }
          const freq=rows[id].freq;
          const v=leaves[id].concat(child[id].map((next,a)=>walk(next,reach*freq[a+2],plan)));
          if(!plan&&nodes[id].actor===k){
            weights[id]+=reach;
            v.forEach((pay,a)=>values[id][a]+=reach*(pay-v[0]));
          }
          return v.reduce((s,p,a)=>s+freq[a]*p,0);
        }
        const mass=factor(i,j);
        current+=mass*walk(0,mass,null);
        plans.forEach((plan,t)=>sums[t]+=mass*walk(0,mass,plan));
      }
      gain+=Math.max(...sums)-current;
      for(const n of nodes)if(n.actor===k){
        const x=maps[n.id].get(P.matrix[own]);
        close(weights[n.id],x.weight);
        if(x.weight>1e-15)x.ev.forEach((ev,a)=>close(values[n.id][a]/x.weight,ev));
      }
    }
    close(gains[k],gain);
  }
});
test('Validate min-raises, stack caps and omitted sizes, including short all-in',()=>{
  for(const bad of [{openTo:1.8},{threeTo:4.99},{fourTo:14.99},{fourTo:40},{threeTo:0},
    {mtt:true,stacks:[30,30],prizes:[100,50]},{openKeys:[]},{pot:1},{iterations:0},{rake:100}])
    assert.throws(()=>solve({...base,...bad},P));
  for(const [threeTo,fourTo,count] of [[0,0,2],[5,0,4],[5,7,6]]){
    const r=solve({...base,stacks:[6.5,20],threeTo,fourTo,iterations:5},P);
    assert.equal(r.nodes.length,count);
    close(r.cap,7.5);
    for(const node of r.nodes.filter(n=>n.allIn))close(node.to,7.5);
  }
});
