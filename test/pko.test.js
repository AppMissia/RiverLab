const test=require('node:test');
const assert=require('node:assert/strict');
const P=require('../src/math');
const {icmPressure}=require('../src/risk');
const csv=require('../src/scenarios')(P);
const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-7,x+' vs '+y);
const g={mtt:true,pko:true,pot:10,bet:12,stacks:[24,12,8,5],prizes:[500,300,200,0],cashShare:50,bounties:[30,200,50,20],
  hero:P.parse('As9c'),board:P.parse('Qh9s4h2c8d'),keys:P.presets[1].keys};
const sum=a=>a.reduce((s,x)=>s+x,0);
const odds=(win,tie=0)=>({win,tie,lose:1-win-tie,eq:win+tie/2});
test('PKO divides the eliminated bounty and never distributes more than the pool',()=>{
  for(const cashShare of [0,25,50,100]){
    const b=P.bountyValue({...g,cashShare},[46,0,8,5],0,1);
    close(b.paid,200*cashShare/100);
    close(b.added+b.paid,200);
    close(b.future[0],46/59*(300-b.paid));
    close(b.values[1],0);
    close(sum(b.values),300);
  }
});
test('EV of a call is a weighted payoff difference including ties and fold equity in the pool',()=>{
  const r=odds(.34,.14),d=P.decision(g,r);
  const fold=P.icm([24,22,8,5],g.prizes)[0]+300*24/59;
  const win=P.icm([46,0,8,5],g.prizes)[0]+100+200*46/59;
  const tie=P.icm([29,17,8,5],g.prizes)[0]+300*29/59;
  const loss=P.icm([12,34,8,5],g.prizes)[0]+300*12/59;
  close(d.ev,.34*win+.14*tie+.52*loss-fold);
  close(d.ev,d.pko.baseEV+d.pko.futureEV+d.pko.cashEV);
  close(d.pko.knockOutChance,.34);
  close(d.pko.exitChance,0);
  close(P.decision(g,odds(d.threshold-.07,.14)).ev,0);
});
test('Immediate payment requires actual elimination and excludes a chopped pot',()=>{
  const partial=P.decision({...g,bet:11.99},odds(.6));
  close(partial.pko.cash,0);close(partial.pko.knockOutChance,0);
  const tie=P.decision(g,odds(0,1));
  close(tie.pko.cashEV,0);close(tie.pko.knockOutChance,0);
  const short=P.decision({...g,stacks:[12,24,8,5]},odds(.3,.1));
  close(short.pko.cash,0);close(short.pko.exitChance,.6);close(short.outcomes[0],0);
});
test('Last two players receive the entire pool between them regardless of the split',()=>{
  for(const cashShare of [0,50,100]){
    const h={...g,cashShare,stacks:[12,12],prizes:[500,300],bounties:[5,150]};
    const d=P.decision(h,odds(.44));
    close(d.outcomes[2],655);close(d.outcomes[0],300);
    close(d.threshold,12/34);
    close(icmPressure(h,P).matrix[0][1].withKO,.5);
  }
});
test('All pressure cells break even at their displayed PKO threshold',()=>{
  const m=icmPressure(g,P).matrix;
  for(let i=0;i<m.length;i++)for(let j=0;j<m.length;j++){
    if(i===j)continue;
    const x=m[i][j];
    close(x.win*x.withKO+x.lose*(1-x.withKO),x.before);
    close(x.cash+x.added,g.stacks[i]>=g.stacks[j]?g.bounties[j]:0);
    assert.ok(x.withKO>0&&x.withKO<1);
  }
});
test('Zero bounties recover ICM and the example reverses the chip-independent prize decision',()=>{
  const r=P.analyze(g),d=P.decision(g,r);
  const zero=P.decision({...g,bounties:[0,0,0,0]},r);
  const plain=P.decision({...g,pko:false},r);
  close(plain.ev,zero.ev);close(plain.threshold,zero.threshold);
  close(d.pko.baseEV,plain.ev);
  assert.ok(plain.ev<0&&d.ev>0);
});
test('Invalid splits and incomplete bounty vectors cannot be evaluated',()=>{
  for(const bad of [{cashShare:101},{cashShare:-1},{cashShare:NaN},{bounties:[1,2]},{bounties:[0,0,-1,0]}]){
    assert.throws(()=>P.decision({...g,...bad},odds(.5)));
    assert.throws(()=>icmPressure({...g,...bad},P));
  }
});
test('PKO history round-trips mixed modes and distinguishes bounty inputs',()=>{
  const items=[g,{...g,cashShare:75},{...g,pko:false},{...g,mtt:false}].map(g=>{
    const r=P.analyze(g);return {g,r,d:P.decision(g,r),time:1000};
  });
  const text=csv.exportData(items);
  const parsed=csv.parseFile(text,[]);
  assert.equal(parsed.fresh.length,4);
  assert.equal(csv.split(parsed.fresh).n,4);
  assert.equal(parsed.fresh[1].g.cashShare,75);
  assert.deepEqual(parsed.fresh[0].g.bounties,g.bounties);
  parsed.fresh.forEach((x,i)=>close(x.d.ev,items[i].d.ev));
  assert.equal(csv.parseFile(text.replace('30/200/50/20','30/200'),[]).fresh.length,3);
});
