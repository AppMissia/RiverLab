const test = require("node:test");
const assert = require("node:assert/strict");
const P = require("../src/math");
const solve = require("../src/solver");
const close = (x,expected,eps=1e-9)=>assert.ok(Math.abs(x-expected)<eps, x+' vs '+expected);
const score=str=>P.evaluate(P.parse(str));
const flop={hero:P.parse("AhKh"),board:P.parse("Qh9s4h"),keys:P.matrix};
const cash={pot:12,bet:6};
const mtt={pot:12,bet:12,mtt:true,stacks:[12,32,3],prizes:[500,300,200]};

test('All 2,598,960 five-card hands have the known category frequencies',()=>{
  const hist=Array(9).fill(0);
  for(let a=0;a<48;a++)for(let b=a+1;b<49;b++)for(let c=b+1;c<50;c++)
    for(let d=c+1;d<51;d++)for(let e=d+1;e<52;e++)hist[P.evaluate([a,b,c,d,e])>>20]++;
  assert.deepEqual(hist,[1302540,1098240,123552,54912,10200,5108,3744,624,40]);
});
test('Wheel, full house with two trips, three pairs, flush and kickers',()=>{
  assert.ok(score('Ah2s3h4c5h')<score('6h2s3h4c5h'));
  assert.equal(score('AhAcAdKhKcKd2s'),score('AhAcAdKhKc'));
  assert.equal(score('AhAcKsKh8d8c9d'),score('AhAcKsKh9d'));
  assert.ok(score('AhKh9h8h3h')>score('AhKh9h8h2h'));
  assert.ok(score('AhAcQsKs9h')>score('AhAcQsKs8h'));
  assert.equal(score('AsKsQsJsTs9s8s')>>20,8);
});
test('Best of 21 five-card subsets agrees with direct seven-card score',()=>{
  let seed=173;
  for(let k=0;k<5000;k++){
    const deck=P.deck.slice(),hand=[];
    while(hand.length<7){
      seed=seed*16807%2147483647;
      hand.push(deck.splice(seed%deck.length,1)[0]);
    }
    let best=-1;
    for(let i=0;i<7;i++)for(let j=0;j<i;j++)
      best=Math.max(best,P.evaluate(hand.filter((_,n)=>n!==i&&n!==j)));
    assert.equal(P.evaluate(hand),best);
  }
});
test('Ranges and dead cards',()=>{
  assert.equal(new Set(P.matrix).size,169);
  assert.equal(P.combos(P.matrix).length,1326);
  assert.equal(P.combos(['AA','AKs','AKo']).length,22);
  assert.equal(P.combos(['AA','AKs'],P.parse('Ah')).length,6);
  assert.throws(()=>P.analyze({...flop,exact:P.parse('AhKs')}));
});
test('Flop enumeration and conditional equity on each street',()=>{
  const r=P.analyze(flop);
  assert.equal(r.n,1081*990);
  close(r.win+r.tie+r.lose,1);
  close(r.hist.reduce((a,b)=>a+b),1);
  close(r.next.reduce((a,b)=>a+b,0)/47,r.eq);
  const card=P.card('Jh'),turn=P.analyze({...flop,board:flop.board.concat(card)});
  close(r.next[card],turn.eq);
  assert.equal(turn.n,1035*44);
  assert.equal(turn.next[card],null);
  assert.equal(P.analyze({...flop,exact:P.parse('AsAd')}).n,990);
});
test('Royal flush on board always splits',()=>{
  const r=P.analyze({...flop,board:P.parse('AsKsQsJsTs')});
  assert.equal(r.n,990);assert.equal(r.tie,1);assert.equal(r.eq,.5);
  close(P.decision(cash,r).ev,6);
});
test('Preflop sampling is reproducible and AA has about 85% equity vs random',()=>{
  const deal={...flop,hero:P.parse('AsAh'),board:[]};
  const r=P.analyze(deal);
  close(r.eq,.852,.006);
  assert.equal(r.eq,P.analyze(deal).eq);
  assert.ok(P.decision(cash,r).margin>0);
});
test('ICM conserves prize pool and treats zero stack as third',()=>{
  const pool=P.icm([25,40,12],mtt.prizes);
  close(pool.reduce((x,y)=>x+y),1000);
  close(P.icm([0,40,12],mtt.prizes)[0],200);
  close(P.icm([10,10,10],mtt.prizes)[1],1000/3);
  assert.throws(()=>P.payoffs({...mtt,bet:13}));
});
test('Chip-positive call can lose tournament value',()=>{
  const r=P.analyze({hero:P.parse('As9c'),board:P.parse('Qh9s4h2c8d'),keys:P.presets[1].keys});
  const d=P.decision(mtt,r);
  close(d.chip,2.322580645);close(d.ev,-35.19139144,1e-6);
  assert.ok(r.eq>d.odds && r.eq<d.threshold);
});
test('Polarized pot-sized bet against a bluff catcher',()=>{
  const s=solve({ip:['AA','22'],oop:['QQ'],board:P.parse('Ks9h8c6d3s'),bet:10,pot:10},P);
  assert.equal(s.total,36+36);
  close(s.ip.freq,.75,.001);close(s.oop.freq,.5,.001);
  assert.ok(s.gapA+s.gapB<.001);
  for(const row of s.ip.rows)close(row.freq,P.label(...row.hand)==='AA'?1:.5,.001);
});
test('Solver accounts for card removal and incompatible ranges',()=>{
  const config={...mtt,ip:['AA'],oop:['AKs'],board:P.parse('Ks9h8c6d3s'),iterations:300};
  const r=solve(config,P);
  assert.equal(r.total,9);
  assert.ok(Number.isFinite(r.gapA+r.gapB));
  assert.throws(()=>solve({...config,board:P.parse('AsAh8c6d3s')},P));
});
