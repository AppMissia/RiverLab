const test=require('node:test');
const assert=require('node:assert/strict');
const P=require('../src/math');
const field=require('../src/field');
const push=require('../src/push');
const groups=P.matchups(require('../src/showdowns'));
const close=(a,b,e=1e-9)=>assert.ok(Math.abs(a-b)<e,a+' vs '+b);
const both={pot:1.5,stacks:[9.5,9],solveMode:'both'};
const exact=hand=>({exact:P.parse(hand)});
const deal=(a,b)=>field({board:[],seats:[a,b]},P);
test('All class pairs exhaust the possible deals, including splits and card removal',()=>{
  for(const [i,g] of groups.entries()){
    assert.equal(g.match.reduce((s,x)=>s+x.n,0),g.count*1225*1712304);
    for(const [j,x] of g.match.entries()){
      const y=groups[j].match[i];
      assert.equal(x.tie,y.tie);
      assert.equal(x.win+y.win+x.tie,x.n);
    }
  }
  const any={keys:P.matrix},r=deal(any,any);
  assert.equal(r.total,2781381002400);
  assert.equal(r.players[0].eq,.5);
  assert.equal(r.players[1].groups.AKo.combos,12);
  const aa=deal(exact('AsAh'),any);
  assert.equal(aa.total,1225*1712304);
  assert.equal(aa.players[1].groups.AA.combos,1);
  close(aa.players[0].eq,.852037133021);
  close(deal(any,exact('AcAd')).players[1].eq,aa.players[0].eq);
});
test('Independent JS board enumeration agrees with the C++ table for each AA vs KK suit pattern combined',()=>{
  const aa=exact('AhAs'),kings=['KhKs','KhKd','KcKd'];
  const runs=kings.map(k=>deal(aa,exact(k)));
  for(const r of runs){assert.equal(r.total,1712304);assert.equal(r.exact,true);}
  const r=deal({keys:['AA']},{keys:['KK']});
  assert.equal(r.total,36*1712304);
  close(r.players[0].eq,.81946050467674);
  for(const prop of ['win','tie','eq']){
    const [a,b,c]=runs.map(r=>r.players[0][prop]);
    close((a+4*b+c)/6,r.players[0][prop]);
  }
});
// Reprice every decision independently from terminal stack distributions.
// SB and BB started with 10 blinds. The cash example pays .30 BB on a call.
for(const mode of ['cash','rake','ICM','PKO']){
  test('Both best response gains, reach and conditional EV for '+mode,()=>{
    const mtt=['ICM','PKO'].includes(mode),pko=mode==='PKO';
    const g={...both,mtt,pko,stacks:[9.5,9,5],prizes:[500,300,0],
      rake:mode==='rake'?5:0,cap:.3,cashShare:50,bounties:[80,120,50]};
    const r=push(g,P);
    function money(a,b,k){
      if(!mtt)return k?b:a;
      const cash=pko?(a===0?40:b===0?60:0):0;
      const chips=k?b:a;
      return P.icm([a,b,5],g.prizes)[k]+(pko?chips*(250-cash)/25+(chips?cash:0):0);
    }
    const pot=mode==='rake'?19.7:20;
    const gains=[0,0];
    let show=0,shove=0;
    for(const k of [0,1]){
      const active=k?r.bb:r.rows,other=k?r.rows:r.bb;
      const fold=k?money(11,9,k):money(9.5,10.5,k);
      const steal=money(11,9,k)-fold;
      const win=money(pot,0,k)-fold,loss=money(0,pot,k)-fold,tie=money(pot/2,pot/2,k)-fold;
      for(const [i,x] of active.entries()){
        assert.ok(x.freq>=0&&x.freq<=1);
        let ev=0,reach=0;
        const total=x.count*1225*1712304;
        for(const [j,y] of other.entries()){
          const m=k?groups[j].match[i]:groups[i].match[j];
          reach+=m.n*y.freq/total;
          ev+=(y.freq*(m.win*win+m.tie*tie+(m.n-m.win-m.tie)*loss)+(1-y.freq)*m.n*steal)/total;
        }
        close(reach,x.call);
        close(ev,k?x.ev*reach:x.ev);
        gains[k]+=x.count*(Math.max(0,ev)-ev*x.freq)/1326;
        if(!k){shove+=x.freq*x.count/1326;show+=x.freq*x.count*reach/1326;}
      }
      close(gains[k],r.gains[k]);
    }
    close(r.push,shove);close(r.call,show/shove);close(r.showdown,show);
    if(mode==='cash'){
      close(shove,.58284,.0001);close(r.call,.36638,.0001);
      assert.ok(gains[0]+gains[1]<.0001);
    }
  });
}
test('Lock either player and limit calls to the shorter stack',()=>{
  for(const solveMode of ['push','call']){
    const r=push({...both,stacks:[20,4],keys:['AA'],solveMode},P);
    const [locked,free]=solveMode==='push'?[r.rows,r.bb]:[r.bb,r.rows];
    assert.equal(r.risk,4.5);assert.equal(r.owed,4);
    for(const x of locked)assert.equal(x.freq,Number(x.key==='AA'));
    for(const x of free)if(Math.abs(x.ev)>1e-9)assert.equal(x.freq,Number(x.ev>0));
    close(r.gains[1-r.fixed],0);
    close(free.find(x=>x.key==='AA').call,1/1225);
    close(free.find(x=>x.key==='KK').call,6/1225);
    assert.throws(()=>push({...both,keys:[],solveMode},P));
  }
  assert.throws(()=>push({...both,iterations:0},P));
  assert.throws(()=>push({...both,stacks:[.5,5]},P));
});
