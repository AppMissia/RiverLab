const test=require('node:test');
const assert=require('node:assert/strict');
const {evaluateSpots,trainingGroups}=require('../src/audit');
const P=require('../src/math');
const hand=(hero,board,call=false)=>({hero:P.parse(hero),spot:{board:P.parse(board),pot:10,bet:5,call}});
test('Missed nut hand is costly against every model and uses no future cards',()=>{
  const h=hand('AhKh','QhJhTh2s7d');
  const [a,b]=evaluateSpots([h,{...h,board:P.parse('2s7dQs'),net:300}],P.presets[2].keys,P);
  assert.deepEqual(a.values,[15,15,15,15]);
  assert.equal(a.floor,15);
  assert.equal(a.split,false);
  assert.deepEqual(a,b);
});
test('Blocked custom ranges are skipped, chopped boards have half the pot as call EV',()=>{
  const h=hand('AhAd','AsAc2h4c7s');
  const [r]=evaluateSpots([h],['AA'],P);
  assert.equal(r.unavailable,true);
  const [tie]=evaluateSpots([hand('3s7h','AsKsQsJsTs',true)],['22'],P);
  assert.equal(tie.ev,5);
  assert.equal(tie.floor,0);
});
test('A range-sensitive call is not a robust error, identical models run once',()=>{
  let calls=0;
  const T={...P,decision(){return {ev:[-3,5,-2][calls++]};}};
  const [r]=evaluateSpots([hand('2c7d','AsKsJs3h5h',true)],P.presets[2].keys,T);
  assert.deepEqual(r.values,[-3,5,-3,-2]);
  assert.equal(calls,3);
  assert.equal(r.loss,3);
  assert.equal(r.split,true);
  assert.equal(r.floor,0);
});
test('Training groups require two misses on the same street for the same action, largest cost first',()=>{
  const row=(n,call,floor)=>({h:{spot:{board:Array(n),call}},floor});
  const items=[row(3,false,4),row(3,true,100),row(3,false,6),row(3,false,0),row(5,true,7),row(5,true,8),row(4,true,90),row(4,true,null)];
  const groups=trainingGroups(items);
  assert.deepEqual(groups.map(g=>[g.street,g.call,g.cost,g.checked]),[[5,true,15,2],[3,false,10,3]]);
  assert.deepEqual(groups[0].spots.map(s=>s.floor),[8,7]);
});
