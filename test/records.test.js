const test=require('node:test');
const assert=require('node:assert/strict');
const poker=require('../src/math');
const records=require('../src/records')(poker);
const scenarios=require('../src/scenarios')(poker);
const fixture=require('node:fs').readFileSync(__dirname+'/example.txt','utf8');
const {hands,errors}=records.parseFile(fixture);
const [cash,tournament]=hands;
test('Sample cash: blind, raise-to, bet returned and rake',()=>{
  assert.deepEqual(errors,{});
  assert.equal(cash.net,7.2);
  assert.equal(cash.pos,'BB');
  assert.equal(cash.vpip,true);
  assert.equal(cash.pfr,true);
  assert.equal(cash.threeBet,true);
  assert.equal(cash.board.length,5);
  assert.deepEqual(cash.spot,{board:poker.parse('Qh9s4h'),pot:12,bet:2,call:true});
  assert.ok(!JSON.stringify(hands).includes('Example'));
});
test('Tournament: ante, fold facing a bet and no 3-bet opportunity',()=>{
  assert.equal(tournament.mtt,true);
  assert.equal(tournament.net,-2.1);
  assert.equal(tournament.pos,'BTN');
  assert.equal(tournament.threeBet,null);
  assert.equal(tournament.spot.pot,4.8);
  assert.equal(tournament.spot.call,false);
});
test('Unbalanced and incomplete hands are skipped',()=>{
  const bad=records.parseFile(fixture.replace('Rake $0.40','Rake $0.50').split('Total pot 480')[0]);
  assert.equal(bad.hands.length,0);
  assert.equal(Object.values(bad.errors).reduce((s,x)=>s+x),2);
  assert.equal(records.parseFile('wrong').hands.length,0);
});
test('Duplicate rows in a batch and repeated imports',()=>{
  const b=records.merge([tournament],[cash,cash,tournament]);
  assert.equal(b.duplicates,2);
  assert.deepEqual(b.all,hands);
  assert.deepEqual(records.parseFile('\uFEFF'+fixture.replaceAll('\n','\r\n')).hands,hands);
});
test('VPIP, PFR and three-bet have distinct denominators and drawdown tracks peaks',()=>{
  const folded={...cash,threeBet:false,vpip:false,pfr:false,net:-1};
  const stats=records.summary([cash,folded,folded,{...cash,threeBet:null,net:1.5}]);
  assert.equal(stats.n,4);
  assert.equal(stats.vpip,.5);
  assert.equal(stats.pfr,.5);
  assert.equal(stats.threeBet,1/3);
  assert.equal(stats.drawdown,2);
  assert.equal(stats.net,6.7);
  assert.equal(records.summary([tournament]).threeBet,null);
});
test('Blinds are not voluntary, no decisions are inferred when everyone folds',()=>{
  const text=fixture.slice(0,fixture.indexOf('Example A: raises'))+
    'Example A: folds\nUncalled bet ($0.25) returned to Example Hero\nExample Hero collected $0.50 from pot\n*** SUMMARY ***\nTotal pot $0.50 | Rake $0';
  const [walk]=records.parseFile(text).hands;
  assert.equal(walk.net,.5);
  assert.equal(walk.active,false);
  assert.equal(walk.vpip,false);
  assert.equal(walk.spot,null);
});
const g={hero:poker.parse('AhKd'),board:poker.parse('Qh9s4h2c8d'),pot:12,bet:6,keys:['AA','KK','QQ'],mtt:true,stacks:[18,22,30],prizes:[500,300,200]};
function item(game,time=1){
  const r=poker.analyze(game);
  return {g:game,time,r,d:poker.decision(game,r)};
}
test('Round trip exact combos, ranges, MTT, cash and ignore supplied EV',()=>{
  const data=[item(g),item({...g,mtt:false,exact:poker.parse('QdKs')})];
  const csv=scenarios.exportData(data).replace(/,[^,\n]+$/gm,m=>m===',EV'?m:',1234567');
  const {fresh,errors}=scenarios.parseFile(csv,[]);
  assert.deepEqual(errors,{});
  assert.equal(fresh.length,2);
  assert.deepEqual(fresh.map(x=>x.d.ev),data.map(x=>x.d.ev));
  assert.deepEqual(fresh[1].g.exact,data[1].g.exact);
  const ids=fresh.map(x=>scenarios.inputFields(x.g,x.time).join(','));
  assert.equal(scenarios.parseFile(csv,ids).duplicates,2);
});
test('Reject malformed CSV and overlapping cards',()=>{
  assert.throws(()=>scenarios.parseFile('no header',[]));
  for(const change of ['AhAh','Qh8s','<script>']){
    assert.equal(scenarios.parseFile(scenarios.exportData([item(g)]).replace('AhKd',change),[]).fresh.length,0);
  }
});
test('Chronological split uses unique scenarios regardless of range ordering',()=>{
  const set=Array.from({length:10},(_,i)=>item({...g,pot:12+i},i));
  const groups=scenarios.split([item({...g,keys:[...g.keys].reverse()},99),...set.reverse()]);
  assert.equal(groups.n,10);
  assert.deepEqual(groups.early.map(x=>x.time),[0,1,2,3,4,5,6]);
  assert.deepEqual(groups.late.map(x=>x.time),[7,8,9]);
  const decisions=[{r:{eq:.35},d:{threshold:.30,ev:3}},{r:{eq:.1},d:{threshold:.2,ev:-2}}];
  assert.deepEqual(scenarios.compare(decisions,5),{calls:1,avg:1.5,always:.5});
});
