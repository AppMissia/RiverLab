// Use the exported local hand time consistently with the importer's UTC labels.
function trackerSummary(hands,P){
  const grid={},show=[0],other=[0],total=[0];
  let mean=0,m2=0,n=0,seen=0;
  for(const h of hands){
    const key=P.label(...h.hero);
    const cell=grid[key]??={n:0,net:0};
    cell.n++;cell.net+=h.net;
    show.push(show[n]+(h.showdown?h.net:0));other.push(other[n]+(h.showdown?0:h.net));
    total.push(total[n]+h.net);
    n++;seen+=+!!h.showdown;
    const change=h.net-mean;mean+=change/n;m2+=change*(h.net-mean);
  }
  return {grid,show,other,total,seen,n,rate:100*mean,sd:n>1?10*Math.sqrt(m2/(n-1)):null};
}
function groupSessions(list){
  const groups=[],mtt=new Map();
  let cash;
  for(const h of list){
    const id=h.mtt&&h.tourId;
    let row=id?mtt.get(id):cash;
    if(!row||(!id&&h.time-row.end>45*60000)){
      row={start:h.time,end:h.time,id,rows:[]};groups.push(row);
      if(id)mtt.set(id,row);else cash=row;
    }
    row.end=h.time;row.rows.push(h);
  }
  return groups;
}
if(typeof module!=='undefined')module.exports={trackerSummary,groupSessions};
let reportFilters={session:0,stake:'',kind:0,hand:''},showInsights=false;
function clearReport(){
  reportFilters={session:0,stake:'',kind:0,hand:''};showInsights=false;
}
const stakeOf=h=>h.currency&&h.bb?h.currency+' · BB '+h.bb:'Без валюты';
function filteredReport(list,ignoreHand){
  const f=reportFilters;
  if(f.session)list=groupSessions(list)[f.session-1]?.rows||[];
  if(f.stake)list=list.filter(h=>stakeOf(h)===f.stake);
  if(f.kind)list=list.filter(h=>f.kind===1?h.showdown:!h.showdown);
  if(!ignoreHand&&f.hand)list=list.filter(h=>P.label(...h.hero)===f.hand);
  return list;
}
function reportControls(){
  const list=demo?samples:played.filter(h=>+h.mtt===gameType),f=reportFilters,groups=groupSessions(list);
  const stakes=[...new Set(list.map(stakeOf))];
  return `<div class="row reportControls"><select name="sessionReport" aria-label="Сессия или турнир"><option value="0">Все сессии · ${groups.length}</option>
    ${groups.map((r,i)=>`<option value="${i+1}" ${i+1===f.session?'selected':''}>${r.id?'№ '+r.id:statDate(r.start)+' '+new Date(r.start).toISOString().slice(11,16)} · ${r.rows.length} рук</option>`).reverse().join('')}</select>
    ${gameType||demo?'':`<select name="stakeReport" aria-label="Лимит"><option value="">Все лимиты</option>${bookOptions(stakes,f.stake)}</select>`}
    <select name="kindReport" aria-label="Вскрытие">${['Все исходы','Со вскрытием','Без вскрытия'].map((s,i)=>`<option value="${i}" ${i===f.kind?'selected':''}>${s}</option>`).join('')}</select>
    ${f.hand?btn(f.hand+' ×','groupFilter','','chip on'):''}</div>`;
}
function insightView(hands){
  const t=trackerSummary(hands,P);
  const data=reportFilters.hand?trackerSummary(selectedHands(true).filter(h=>positionFilter==='Все'||positionFilter===h.pos),P):t;
  if(!data.n)return '';
  const paths=[t.total,t.show,t.other],colors=['#51e2ae','#6caeff','#f47b90'];
  const high=Math.max(...paths.map(a=>a.reduce((v,x)=>Math.max(v,x),0)));
  const low=Math.min(...paths.map(a=>a.reduce((v,x)=>Math.min(v,x),0)));
  const y=x=>14+(high-x)*183/(high-low||1);
  const max=Math.max(.01,...Object.values(data.grid).map(x=>Math.abs(x.net)));
  const cash=!demo&&!gameType;
  const sampleError=t.sd===null?null:1.96*t.sd*Math.sqrt(100/t.n);
  return `<section id="insights"><details ${showInsights?'open':''}>
    <summary>Разбор по стартовым рукам и вскрытиям</summary>
    <div class="solverDetail"><div><h3>Итог по рукам · BB</h3>
    <div class="matrix fieldMap">${P.matrix.map(k=>{
      const c=data.grid[k];
      if(!c)return `<button disabled>${k}</button>`;
      const tint=c.net<0?'232,85,107':c.net>0?'41,184,144':'110,115,126';
      return `<button data-act="groupFilter:${k}" class="${k===reportFilters.hand?'selected':''}" title="${k} · ${signed(c.net)} BB · ${c.n} рук" style="background:rgba(${tint},${.22+.67*Math.sqrt(Math.abs(c.net)/max)})">${k}</button>`;
    }).join('')}</div>
    <p>Зелёные группы принесли прибыль, красные — убыток. Нажмите ячейку для фильтрации всего отчёта. Яркость зависит от общей суммы, частоты сдачи и размера выборки.</p></div>
    <div><h3>Динамика · ${reportFilters.hand||'все группы'} · ${t.n} рук</h3>
    <div class="between"><small>${signed(high)} BB</small>${reportFilters.hand?btn('Все руки','groupFilter','','chip'):''}</div>
    <svg class="fan" viewBox="0 0 640 210" preserveAspectRatio="none" role="img" aria-label="Динамика выигрыша со вскрытием и без него">
    <path stroke="#838b9a" stroke-dasharray="5 5" d="M0 ${y(0)}h640"/>
    ${paths.map((a,i)=>`<polyline stroke="${colors[i]}" stroke-width="2.4" fill="none" points="${a.map((x,j)=>(j*640/(t.n||1)).toFixed(2)+','+y(x).toFixed(2)).join(' ')}"/>`).join('')}</svg>
    <small>${signed(low)} BB</small>
    ${paths.map((a,i)=>`<div class="between resultKey" style="color:${colors[i]}"><span>${['Всего','Со вскрытием','Без вскрытия'][i]} · ${[t.n,t.seen,t.n-t.seen][i]}</span><b>${signed(a.at(-1))} BB</b></div>`).join('')}
    ${cash&&sampleError!==null?`<p>Стандартное отклонение ${num(t.sd,1)} BB/100. Ориентировочный 95%-ный интервал винрейта при независимых раздачах ${signed(t.rate-sampleError,1)}…${signed(t.rate+sampleError,1)} BB/100. На малых или отобранных по исходу выборках оценка ненадёжна.</p>
      ${t.n>=100&&!reportFilters.kind&&!reportFilters.hand&&positionFilter==='Все'&&!onlySpots?btn('Перенести в дисперсию','riskMeasured','trend'):''}`:''}
    </div></div>
    <p>Кэш-сессия заканчивается при перерыве более 45 минут. Турниры группируются по номеру. Расчёт использует размеченные при импорте вскрытия. Модельный EV и фактический результат могут различаться.</p>
    </details></section>`;
}
function reportInput(name,value){
  if(name==='sessionReport')reportFilters.session=+value;
  else if(name==='stakeReport')reportFilters.stake=value;
  else if(name==='kindReport')reportFilters.kind=+value;
  else return false;
  changeStats('report');return true;
}
