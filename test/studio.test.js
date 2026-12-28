const test=require('node:test');
const assert=require('node:assert/strict');
const P=require('../src/math'),field=require('../src/field'),solve=require('../src/solver');
const {icmPressure,simulateRisk}=require('../src/risk');
const close=(x,y,e=1e-8)=>assert.ok(Math.abs(x-y)<e,x+' != '+y);
const seat=s=>({exact:P.parse(s)});
const sum=list=>list.reduce((a,b)=>a+b,0);
test('Exact range aggregation agrees with independent per-hand equity enumeration including blockers',()=>{
  for(const street of ['Qh9s4h','Qh9s4h2c','Qh9s4h2c8d']){
    const board=P.parse(street),seats=[{keys:['AA','98s','JTs']},{keys:['AA','AKs','JTs','QQ']}];
    const r=field({board,seats},P);
    let n=0,w=0,t=0;
    for(const hero of P.combos(seats[0].keys,board)){
      const a=P.analyze({hero,board,keys:seats[1].keys});
      n+=a.n;w+=a.win*a.n;t+=a.tie*a.n;
    }
    assert.ok(r.exact);close(r.total,n);
    close(r.players[0].win,w/n);close(r.players[1].tie,t/n);close(r.players[0].eq,(w+t/2)/n);
    close(sum(r.players.map(p=>p.eq)),1);
    for(const p of r.players){
      close(sum(p.made),1);
      close(sum(Object.values(p.groups).map(g=>g.n)),n);
    }
  }
});
test('Exact unfiltered flop covers 1,258,543,440 outcomes with symmetric shares',()=>{
  const r=field({board:P.parse('Qh9s4h'),seats:[{keys:P.matrix},{keys:P.matrix}]},P);
  assert.equal(r.total,1258543440);
  close(r.players[0].eq,.5);close(r.players[1].eq,.5);
  for(const v of r.next)if(v!=null)close(v,.5);
});
test('Equity by next card excludes blocked cards and agrees with the analyzer',()=>{
  const board=P.parse('Qh9s4h'),a=seat('AhKh'),keys=['QQ','AA','KJo'];
  const r=field({board,seats:[a,{keys}]},P),orig=P.analyze({hero:a.exact,board,keys});
  r.next.forEach((v,c)=>v===null?assert.equal(orig.next[c],null):close(v,orig.next[c]));
});
test('Multiway split distributes the pot only among tied winners',()=>{
  const r=field({board:P.parse('AhKdQcJs3h'),seats:[seat('Tc2d'),seat('Td2s'),seat('AsAd')],samples:3000},P);
  assert.deepEqual(r.players.map(x=>x.eq),[.5,.5,0]);
  const s=field({board:P.parse('AhKhQhJhTh'),seats:Array.from({length:6},()=>({keys:P.matrix})),samples:4000},P);
  s.players.forEach(x=>{close(x.eq,1/6);close(x.win,0);close(x.tie,1);});
});
test('Impossible collisions are rejected and simulations reproduce',()=>{
  assert.throws(()=>field({board:[],seats:[seat('AhKh'),seat('AhAc')]},P));
  assert.throws(()=>field({board:[],seats:[{keys:['AA']},{keys:['AA']},{keys:['AA']}],samples:100},P));
  const g={board:[],seats:[seat('AsAh'),{keys:['KK','KK','AKs']},{keys:P.matrix}],samples:15000};
  const r=field(g,P);assert.deepEqual(r,field(g,P));close(sum(r.players.map(x=>x.eq)),1);
});
const river={board:P.parse('AsJd7c4h2s'),ip:['AA','KQs','KK','AQo'],oop:['AJs','77','KQs','TT'],bet:3,extraBets:[6],pot:12,allowRaise:true,raiseTo:15,iterations:500};
const rate=(node,hand)=>node.rows.find(r=>String(r.hand)===String(hand))?.freq??0;
for(const config of [{rake:5,cap:2},{mtt:true,stacks:[30,15,9],prizes:[500,300,200]}]){
  test('Full check-raise best responses by enumeration under '+(config.mtt?'ICM':'rake'),()=>{
    const g={...river,...config},r=solve(g,P);
    const ip=P.combos(g.ip,g.board),oop=P.combos(g.oop,g.board);
    const high=P.payoffs({...g,bet:g.raiseTo});
    const choices=r.lines.map(l=>({u:P.payoffs({...g,bet:l.bet}),l,rows:oop.map(()=>[0,0,0])}));
    let n=0,base=0,ev=0,br=0,evB=0,brB=0;
    for(const a of ip){
      let check=0;
      const totals=r.lines.map(()=>[0,0]);
      oop.forEach((b,j)=>{
        if(a.some(c=>b.includes(c)))return;
        const rank=Math.sign(P.evaluate(a.concat(g.board))-P.evaluate(b.concat(g.board)))+1;
        n++;
        const ch=choices[0].u.check[rank][0];check+=ch;base+=ch;
        ev+=ch*(1-sum(r.lines.map(l=>rate(l.ip,a))));
        choices.forEach(({u,l,rows},k)=>{
          const p=rate(l.ip,a),q=rate(l.oop,b),up=rate(l.raise,b),stay=rate(l.stay,a);
          const f=1-q-up;
          const whenFold=u.call[0],call=u.call[rank],raised=high.call[rank];
          const foldToRaise=f*u.take[0]+q*call[0]+up*whenFold[0];
          const payRaise=f*u.take[0]+q*call[0]+up*raised[0];
          totals[k][0]+=foldToRaise;totals[k][1]+=payRaise;
          ev+=p*(stay*payRaise+(1-stay)*foldToRaise);
          const raiseEV=stay*raised[1]+(1-stay)*whenFold[1];
          rows[j][0]+=p*u.take[1];rows[j][1]+=p*call[1];rows[j][2]+=p*raiseEV;
          evB+=p*(f*u.take[1]+q*call[1]+up*raiseEV);
        });
      });
      br+=Math.max(check,...totals.flat());
    }
    for(const x of choices)for(const row of x.rows)brB+=Math.max(...row);
    close(r.advantage,(ev-base)/n);close(r.gapA,(br-ev)/n);close(r.gapB,(brB-evB)/n);
  });
}
test('Locked opponent keeps exact frequencies and raises cannot be too small',()=>{
  const r=solve({...river,lock:true,lockKeys:river.oop,lockCall:22,lockRaise:39},P);
  assert.equal(r.gapB,0);
  assert.ok(r.unlockedGain>0);
  for(const l of r.lines){close(l.oop.freq,.22);close(l.raise.freq,.39);}
  assert.throws(()=>solve({...river,raiseTo:10},P));
  assert.throws(()=>solve({...river,lock:true,lockKeys:river.oop,lockCall:99,lockRaise:30},P));
});
test('Winner-take-all risks are equal, only covering stacks earn a knockout',()=>{
  const r=icmPressure({stacks:[40,20,10],prizes:[700,0,0],bounties:[100,100,100]},P);
  for(const row of r.matrix)for(const x of row)if(x){close(x.threshold,.5);close(x.factor,1);}
  close(r.matrix[0][1].withKO,.4);close(r.matrix[1][0].withKO,.5);
});
test('ICM bubble premiums rise against a covering stack and conserve prizes',()=>{
  const r=icmPressure({stacks:[40,25,15,8],prizes:[500,300,200,0],bounties:[0,0,0,0]},P);
  close(sum(r.initial),1000);close(r.matrix[1][0].threshold,.7423511133151135);
  assert.ok(r.matrix[1][0].factor>r.matrix[0][1].factor);
});
test('Variance simulation has deterministic limits and distinguishes crossing zero from terminal loss',()=>{
  const g={capital:500,horizon:10,rate:-50,sd:0};
  const r=simulateRisk(g);
  close(r.bust,1);close(r.mean,0);close(r.dd95,500);
  const s=simulateRisk({...g,history:[7,7]});close(s.mean,570);close(s.negative,0);
  const two=simulateRisk({capital:1,horizon:2,history:[1,-1]});
  close(two.bust,.5,.04);close(two.negative,.25,.04);
  assert.throws(()=>simulateRisk({...g,history:[8]}));
});
const {groupSessions,trackerSummary}=require('../src/insights');
test('Cash breaks over 45 minutes and concurrent tournament IDs form separate sessions',()=>{
  const cash=[0,45,91].map(time=>({time:time*60000}));
  const mtt=['7','8','7'].map((tourId,time)=>({mtt:true,tourId,time}));
  assert.deepEqual(groupSessions(cash).map(r=>r.rows.length),[2,1]);
  assert.deepEqual(groupSessions(mtt).map(r=>r.rows.length),[2,1]);
});
test('Actual showdown and non-showdown winnings sum to the observed curve at every step',()=>{
  const rows=[1,2,3].map((net,i)=>({net,hero:P.parse('AhQh'),showdown:i!==1}));
  const s=trackerSummary(rows,P);
  assert.deepEqual(s.grid.AQs,{n:3,net:6});
  assert.equal(s.seen,2);close(s.sd,10);close(s.rate,200);
  s.total.forEach((v,i)=>close(v,s.show[i]+s.other[i]));
});
