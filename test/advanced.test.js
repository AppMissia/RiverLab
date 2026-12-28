const test=require('node:test');
const assert=require('node:assert/strict');
const P=require('../src/math'),solve=require('../src/solver'),csv=require('../src/scenarios')(P);
const close=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);
const deal={pot:12,bet:6,hero:P.parse('KhAh'),board:P.parse('Qh9s4h2c8d'),keys:['AA','KK','AKo','AJs']};
const mtt={...deal,mtt:true,stacks:[25,14,8,20,11,32],prizes:[500,300,200,100,0,0]};

test('Exact ICM agrees with enumerating all six-player finishing orders',()=>{
  const ev=mtt.stacks.map(()=>0);
  function visit(remaining,prob){
    if(!remaining.length)return;
    const total=remaining.reduce((s,i)=>s+mtt.stacks[i],0);
    for(const i of remaining){
      const p=prob*mtt.stacks[i]/total;
      ev[i]+=mtt.prizes[ev.length-remaining.length]*p;
      visit(remaining.filter(j=>j!==i),p);
    }
  }
  visit([0,1,2,3,4,5],1);
  P.icm(mtt.stacks,mtt.prizes).forEach((v,i)=>close(v,ev[i]));
});
test('Ten-player prize conservation, zero stack and heads-up threshold',()=>{
  const prizes=[500,250,125,125,0,0,0,0,0,0];
  const stacks=Array(10).fill(20);
  P.icm(stacks,prizes).forEach(x=>close(x,100));
  stacks[3]=0;
  const result=P.icm(stacks,prizes);
  close(result[3],0);close(result.reduce((a,b)=>a+b),1000);
  const d=P.decision({...mtt,prizes:[400,200],stacks:[15,18]},P.analyze(deal));
  close(d.odds,d.threshold);
  assert.throws(()=>P.payoffs({...mtt,prizes:[2,1]}));
  assert.throws(()=>P.payoffs({...mtt,prizes:[200,100,120,0,0,0]}));
});
test('Rake changes marginal calls, is capped and is shared on a tie',()=>{
  const d=P.decision({...deal,rake:5,cap:1},{eq:.255,win:.255,tie:0,lose:.745});
  close(d.rake,1);close(d.threshold,6/23);assert.ok(d.chip>0&&d.ev<0);
  const pay=P.payoffs({...deal,rake:5});
  close(pay.take[0],11.4);close(pay.call[1][0],5.4);close(pay.call[1][1],5.4);
  assert.throws(()=>P.payoffs({...deal,rake:100}));
});
test('Old CSV is readable. New CSV retains rake settings and six seats',()=>{
  const cells=[{...deal,rake:5,cap:1},mtt].map((g,time)=>{
    const r=P.analyze(g);
    return {g,time,r,d:P.decision(g,r)};
  });
  const data=csv.exportData(cells),read=csv.parseFile(data,[]).fresh;
  assert.equal(read[0].g.cap,1);assert.equal(read[0].g.rake,5);
  assert.deepEqual(read[1].g.stacks,mtt.stacks);
  const legacy=data.split('\n').slice(0,2).map(line=>line.split(',').filter((_,i)=>i!==9&&i!==10).join(',')).join('\n');
  assert.equal(csv.parseFile(legacy,[]).fresh[0].g.rake,0);
});
for(const setup of [mtt,{...deal,rake:5,cap:.85}]){
  test('Multi-size best responses match exhaustive compatible deals — '+(setup.mtt?'ICM':'rake'),()=>{
    const g={...setup,ip:['AA','KK','AKo','AJs','JTs','99'],oop:['AA','AKo','JJ','QJs','54s'],extraBets:[4,10],iterations:500};
    const r=solve(g,P);
    const a=P.combos(g.ip,g.board),b=P.combos(g.oop,g.board);
    const lines=r.lines.map(line=>({
      p:new Map(line.ip.rows.map(x=>[String(x.hand),x])),
      q:new Map(line.oop.rows.map(x=>[String(x.hand),x])),
      u:P.payoffs({...g,bet:line.bet}),deltaB:new Map()
    }));
    let total=0,gapA=0,gapB=0;
    for(const hand of a){
      let count=0;
      const diff=lines.map(()=>0);
      for(const other of b){
        if(other.some(c=>hand.includes(c)))continue;
        count++;total++;
        const k=1+Math.sign(P.evaluate(hand.concat(g.board))-P.evaluate(other.concat(g.board)));
        lines.forEach(({p,q,u,deltaB},i)=>{
          const call=q.get(String(other)).freq;
          diff[i]+=call*u.call[k][0]+(1-call)*u.take[0]-u.check[k][0];
          deltaB.set(String(other),(deltaB.get(String(other))||0)+p.get(String(hand)).freq*(u.call[k][1]-u.take[1]));
        });
      }
      let sum=0,avg=0;
      lines.forEach(({p},i)=>{
        const x=p.get(String(hand));
        close(x.delta,diff[i]/count);avg+=x.freq*diff[i];sum+=x.freq;
      });
      assert.ok(sum<=1.00000001);
      gapA+=Math.max(0,...diff)-avg;
    }
    for(const {q,deltaB} of lines)for(const [key,d] of deltaB){
      gapB+=Math.max(0,d)-q.get(key).freq*d;
    }
    close(r.gapA,gapA/total);close(r.gapB,gapB/total);assert.equal(r.total,total);
    close(r.check+r.lines.reduce((s,l)=>s+l.ip.freq,0),1);
    assert.throws(()=>solve({...g,extraBets:[g.bet]},P));
  });
}
