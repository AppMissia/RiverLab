const test=require('node:test');
const assert=require('node:assert/strict');
const P=require('../src/math');
const turn=require('../src/turn');
const push=require('../src/push');
const records=require('../src/records')(P);
const fixture=require('node:fs').readFileSync(__dirname+'/example.txt','utf8');
const close=(x,y,eps=1e-7)=>assert.ok(Math.abs(x-y)<eps,x+' vs '+y);
const base={ip:['AA','JTs'],oop:['AA','KK','QJs'],board:P.parse('Qh9s4h2c'),pot:10,bet:5,riverBet:7,iterations:80};
const frequency=(summary,hand)=>summary.rows.find(r=>String(r.hand)===String(hand)).freq;
for(const mode of [{rake:5,cap:1.1},{mtt:true,prizes:[500,300,200],stacks:[12,22,6]}]){
  test('Independent two-street best responses for '+(mode.mtt?'ICM':'cash with rake'),()=>{
    const g={...base,...mode},r=turn(g,P);
    const A=P.combos(g.ip,g.board),B=P.combos(g.oop,g.board);
    const u=P.payoffs(g);
    let n=0,evA=0,evB=0,bestA=0,bestB=0;
    // For each possible own hand, enumerate complete terminal payoffs against
    // the returned mixed policy. Maximize only after summing hidden cards.
    const aValues=A.map(()=>[0,0]),bValues=B.map(()=>[0,0,0]);
    for(const c of P.deck.filter(c=>!g.board.includes(c))){
      const ar=A.map(()=>[[0,0],[0,0]]),br=B.map(()=>[[0,0],[0,0]]);
      for(let i=0;i<A.length;i++)for(let j=0;j<B.length;j++){
        const a=A[i],b=B[j];
        if(new Set([...a,...b,c]).size!==5)continue;
        const x=frequency(r.ip,a),y=frequency(r.oop,b);
        const k=Math.sign(P.evaluate(a.concat(g.board,c))-P.evaluate(b.concat(g.board,c)))+1;
        n++;
        evA+=x*(1-y)*u.take[0];evB+=x*(1-y)*u.take[1];
        aValues[i][1]+=(1-y)*u.take[0];bValues[j][0]+=x*u.take[1];
        for(let route=0;route<=1;route++){
          const l=r.routes[route].find(l=>l.card===c);
          const p=frequency(l.ip,a),q=frequency(l.oop,b);
          const invested=g.bet*route;
          const ret=(extra,win,seat)=>{
            const total=invested+extra;
            const payout=win===0?[-total,g.pot+total]:win===2?[g.pot+total,-total]:[g.pot/2,g.pot/2];
            if(g.mtt)return P.icm([g.stacks[0]+payout[0],g.stacks[1]+payout[1],g.stacks[2]],g.prizes)[seat];
            const share=seat?1-win/2:win/2;
            return payout[seat]-share*Math.min(g.cap,(g.pot+2*total)*g.rake/100);
          };
          const ai=route?x:1-x,bj=route?y:1;
          const check=ret(0,k,0),bet=(1-q)*ret(0,2,0)+q*ret(g.riverBet,k,0);
          const fold=(1-p)*ret(0,k,1)+p*ret(0,2,1);
          const call=(1-p)*ret(0,k,1)+p*ret(g.riverBet,k,1);
          evA+=ai*bj*((1-p)*check+p*bet);evB+=ai*bj*((1-q)*fold+q*call);
          ar[i][route][0]+=bj*check;ar[i][route][1]+=bj*bet;
          br[j][route][0]+=ai*fold;br[j][route][1]+=ai*call;
        }
      }
      ar.forEach((routes,i)=>routes.forEach((v,t)=>aValues[i][t]+=Math.max(...v)));
      br.forEach((routes,j)=>routes.forEach((v,t)=>bValues[j][t+1]+=Math.max(...v)));
    }
    for(const v of aValues)bestA+=Math.max(...v);
    for(const v of bValues)bestB+=v[1]+Math.max(v[0],v[2]);
    close(r.gapA,(bestA-evA)/n);close(r.gapB,(bestB-evB)/n);
    assert.equal(n,r.total);
    close(r.routes[0].reduce((s,x)=>s+x.ip.reach,0)/n,1-r.ip.freq);
    close(r.routes[1].reduce((s,x)=>s+x.ip.reach,0)/n,r.ip.freq*r.oop.freq);
  });
}
test('Two-street constraints enforce range size and stacks',()=>{
  assert.throws(()=>turn({...base,ip:P.matrix,oop:P.matrix},P));
  assert.throws(()=>turn({...base,mtt:true,stacks:[11,12],prizes:[100,0]},P));
});
const pushSetup={pot:1.5,stacks:[9.5,15,6],prizes:[500,300,200],keys:['AA']};
test('Small blind risk, blockers and rake-free uncontested win',()=>{
  const r=push({...pushSetup,rake:6},P);
  assert.equal(r.rows.length,169);
  assert.equal(r.uncontested,1.5);
  close(r.risk,9.5);close(r.owed,9);
  const aa=r.rows.find(x=>x.key==='AA'),kk=r.rows.find(x=>x.key==='KK');
  close(aa.call,1/1225);close(kk.call,6/1225);
  close(kk.netCall,kk.eq*18.8-9.5);
  close(kk.ev,kk.call*kk.netCall+(1-kk.call)*1.5);
});
test('ICM shove uses the short big blind and the actual posted blind asymmetry',()=>{
  const g={...pushSetup,mtt:true,stacks:[15,4,6],pot:2,keys:P.presets[0].keys};
  const r=push(g,P);
  close(r.risk,4.5);
  const x=r.rows[0],result=require('../src/field')({board:[],seats:[{exact:x.hero},{keys:g.keys}]},P).players[0];
  const prize=(a,b)=>P.icm([a,b,6],g.prizes)[0];
  close(x.netCall,result.win*prize(21,0)+(1-result.win-result.tie)*prize(10.5,10.5)+result.tie*prize(15.75,5.25)-prize(15,6));
  close(r.uncontested,prize(17,4)-prize(15,6));
});
test('Profile aliases are local and never contain nicknames',async()=>{
  const first=await records.profileFile(fixture,'one'),repeat=await records.profileFile(fixture,'one');
  const another=await records.profileFile(fixture,'two');
  assert.equal(first.hands[0].depth,100);
  assert.equal(first.hands[1].depth,30);
  assert.equal(first.hands[0].rivals[1],first.hands[1].rivals[1]);
  assert.equal(first.hands[0].rivals[1],repeat.hands[0].rivals[1]);
  assert.notEqual(first.hands[0].rivals[1],another.hands[0].rivals[1]);
  assert.ok(!JSON.stringify(first).includes('Example'));
  assert.deepEqual((await records.profileFile(fixture,null)).hands[0].rivals,{});
});
test('Postflop actions use opportunities and a prior bet prevents a c-bet',async()=>{
  const {hands}=await records.profileFile(fixture,'test');
  const [me]=records.profiles(hands);
  assert.deepEqual(me.cbet,{n:1,yes:0,value:0});
  assert.equal(me.foldCbet.n,0);
  const modified={...hands[1],events:[[0,1,'raises'],[0,0,'calls'],[3,null,'board'],[3,0,'checks'],[3,1,'bets'],[3,0,'folds']]};
  const rows=records.profiles([modified]);
  assert.equal(rows[0].foldCbet.value,1);
  assert.equal(rows[1].cbet.value,1);
  assert.equal(rows[0].af.value,0);
});
test('Two-street solver converges on the default example and handles blockers',()=>{
  const g={...base,ip:P.presets[0].keys,oop:P.presets[1].keys,pot:12,bet:6,riverBet:9,iterations:200};
  const r=turn(g,P);
  assert.equal(r.total,184580);
  assert.ok(r.gapA>=0&&r.gapB>=0&&r.gapA+r.gapB<.01);
  for(const lines of r.routes){
    assert.equal(lines.length,48);
    for(const {card,ip,oop} of lines){
      assert.ok(!g.board.includes(card));
      for(const {hand,freq} of [...ip.rows,...oop.rows]){
        assert.ok(!hand.includes(card));
        assert.ok(freq>=0&&freq<=1);
      }
    }
  }
});
test('Reimport enriches old hands in place, avoiding double counting',async()=>{
  const {hands}=await records.profileFile(fixture,'test');
  const legacy=hands.map(({depth,rivals,canThree,...h})=>h);
  const first=records.merge(legacy,hands);
  assert.equal(first.updated,2);
  assert.equal(first.all.length,2);
  assert.equal(records.summary(first.all).net,records.summary(legacy).net);
  const second=records.merge(first.all,records.parseFile(fixture).hands);
  assert.equal(second.duplicates,2);
  assert.deepEqual(second.all,hands);
});
test('The preflop chart uses all 1,225 combinations for an unfiltered BB',()=>{
  const r=push({...pushSetup,keys:P.matrix},P);
  for(const x of r.rows){
    assert.equal(x.call,1);close(x.netCall,x.ev);
    assert.equal(P.label(...x.hero),x.key);
  }
});
