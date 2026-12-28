const Records=recordsFactory(P),Scenarios=scenarioFactory(P);
let played=[],demo=false,gameType=0,positionFilter='Все',period=0,onlySpots=false,listPage=0;
let transfer=null,pendingBatch,hiddenTest=false,lockedThreshold=null,review=null;
try{played=JSON.parse(localStorage.getItem('riverlab-played')||'[]');}catch{}
const statPositions=Records.positionNames.concat('—');
const escaped=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const statDate=time=>new Date(time).toLocaleDateString('ru-RU',{timeZone:'UTC'});
const valueClass=value=>value>0?'good':value<0?'bad':'';
const sampleHands=()=>{
  // Illustrations for the dashboard only, never part of a player's own sample.
  const list=[];
  for(let i=0;i<60;i++){
    const j=i%10;
    const pos=['BTN','SB','BB','UTG','HJ','CO'][i%6];
    const net=[4.5,-.5,-1,0,0,-3,1.5,0,0,2,-9,-1,0,3.5,5,-1,2,0,-.5,0,0,0,1.5,-2,2.5,-3,6,0,0,1.5][i%30];
    const hero=P.parse(['AhKh','9c3d','KdQd','8h3c','5s2s','JhJc','AsQc','5h2h','6c2h','9d9c'][j]);
    const board=P.parse(['Qh9s4h2c8d','Ks7c2d','Jd9c6s4h','Js9h8s3s5d'][i%4]);
    const playedPost=[0,2,5,9].includes(j);
    list.push({id:String(i+1),time:Date.UTC(2025,0,1,10,i),depth:[12,20,46,100][i%4],mtt:false,pos,hero,
      board:playedPost?board:[],net,active:true,vpip:playedPost||j===6,pfr:j===0||j===6||j===9,threeBet:j===9?true:j%3===1?false:null,
      showdown:playedPost&&board.length===5&&net>0,
      spot:playedPost?{board,pot:6,bet:3,call:net>0}:null});
  }
  return list;
};
const samples=sampleHands();
function selectedHands(ignoreHand=false){
  let all=demo?samples:played.filter(h=>+h.mtt===gameType);
  const recent=period?new Set(all.slice(period===1?-100:-1000)):null;
  all=filteredReport(all,ignoreHand);
  if(recent)all=all.filter(h=>recent.has(h));
  if(onlySpots)all=all.filter(x=>x.spot);
  return all.filter(h=>depthMatches(h)&&(!opponent||Object.values(h.rivals||{}).includes(opponent)));
}
function stats(){
  cancelAudit();
  if(auditRange>=P.presets.length+ranges.length)auditRange=2;
  const data=selectedHands();
  const hands=data.filter(h=>positionFilter==='Все'||h.pos===positionFilter);
  const stats=Records.summary(hands);
  const fmt=x=>x===null?'—':pct(x);
  const example=played.some(x=>+x.mtt===gameType)?btn('Пример','demo','play','flat'):'';
  const actions=demo?btn('Закрыть пример','demo','','primary'):example+btn('Импорт .txt','import:txt','upload','primary');
  const train=hands.some(h=>h.spot)?btn('Тренировка','startDrills','trainer'):'';
  main.innerHTML=top('Статистика',train+actions)+`<div class="between filters">
    ${demo?'<span class="badge sim">Учебный пример · вымышленные данные</span>':segments(['Кэш','Турниры'],gameType,'gameType')}
    <div class="row">${segments(['Все','100 рук','1 000 рук'],period,'period')}${btn('Только решения','onlySpots','','chip '+(onlySpots?'on':''))}</div></div>`;
  if(!(demo||played.some(x=>+x.mtt===gameType))){
    main.innerHTML+=`<section class="emptyState">${icon('bars',52)}<h2>Загрузите историю рук PokerStars</h2>
      <p>Выберите текстовые файлы на английском языке. Увидите график результата в BB и статистику префлопа по позициям. Имена игроков останутся за пределами отчёта.</p>
      <div class="row">${btn('Выбрать файлы','import:txt','upload','primary')}${btn('Посмотреть пример','demo','play')}</div></section>`;
    return;
  }
  main.innerHTML+=reportControls()+reviewFilters()+`<section class="performance">
    <div class="between">${heading(positionFilter==='Все'?'Результат по раздачам':'Результат · '+positionFilter,'trend')}
    <button class="flat" data-act="statHelp">${icon('help',16)}Как читать</button></div>
    <div class="numbers">
    ${[['Раздач',num(stats.n,0)],['Итого, BB',signed(stats.net),valueClass(stats.net)],['BB / 100',stats.n?signed(stats.per100):'—'],['VPIP',fmt(stats.vpip)],['PFR',fmt(stats.pfr)],['3-бет',fmt(stats.threeBet)]].map(([label,value,cls])=>`<div>${label}<b class="${cls||''}">${value}</b></div>`).join('')}
    </div>
    ${stats.n?curveView(stats):'<p>В этой группе пока нет раздач.</p>'}
    <div class="between"><span>Макс. просадка <b>${num(stats.drawdown,2)} BB</b></span><span>Возможностей для 3-бета <b>${stats.opportunities}</b></span></div>
    <p>${gameType&&!demo?'Турнирные фишки пересчитаны в BB текущего уровня. Призовые и стоимость входа в расчёт не входят.':'Результат в больших блайндах с учётом рейка.'} ${stats.n<1000?'На небольшой выборке показатели могут сильно меняться.':''}</p>
    </section>
    <section><div class="between">${heading('По позициям','grid')}${btn('Все позиции','position:Все','','chip '+(positionFilter==='Все'?'on':''))}</div>
      <div class="overflow"><table><thead><tr><th>Место</th><th>Рук</th><th>VPIP</th><th>PFR</th><th>3-бет</th><th>Итого, BB</th><th>BB / 100</th></tr></thead>
      <tbody>${statPositions.map(pos=>{
        const group=Records.summary(data.filter(x=>x.pos===pos));
        return !group.n?'':`<tr class="${pos===positionFilter?'chosen':''}"><td>${btn(pos,'position:'+pos,'','flat')}</td><td>${group.n}</td><td>${fmt(group.vpip)}</td><td>${fmt(group.pfr)}</td><td>${fmt(group.threeBet)}</td><td class="${valueClass(group.net)}">${signed(group.net)}</td><td>${signed(group.per100)}</td></tr>`;
      }).join('')}</tbody></table></div>
    </section>
    ${insightView(hands)}${profilePanel(hands)}${auditPanel(hands)}<section id="played"></section>
    ${demo?'':`<div class="between clean">${btn('Удалить импорт','clearHands','trash','flat')}${btn('Новый импорт','import:txt','upload','flat')}</div>`}`;
  if($('#insights details'))$('#insights details').ontoggle=e=>{if(e.target.isConnected)showInsights=e.target.open;};
  if(stats.n)connectCurve(hands,stats);
  renderHands(hands);
}
function curveView(s,label='рук'){
  const hi=s.curve.reduce((a,b)=>Math.max(a,b)),lo=s.curve.reduce((a,b)=>Math.min(a,b)),span=hi-lo||1;
  const y=x=>15+170*(hi-x)/span;
  const points=s.curve.map((v,i)=>`${(i*960/s.n).toFixed(2)},${y(v).toFixed(2)}`).join(' ');
  return `<div class="chartWrap"><div id="pointLabel">${s.n} рук · ${signed(s.net)} BB</div>
    <div class="curve" tabindex="0" role="slider" aria-label="Накопленный результат по раздачам" aria-valuemin="0" aria-valuemax="${s.n}" aria-valuenow="${s.n}">
    <svg viewBox="0 0 960 200" preserveAspectRatio="none">
      <defs><linearGradient id="shade" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#51e2ae" stop-opacity=".25"/><stop offset="1" stop-color="#51e2ae" stop-opacity=".01"/></linearGradient></defs>
      ${[15,57.5,100,142.5,185].map(z=>`<path stroke="#353a45" stroke-dasharray="4 5" d="M0 ${z}H960"/>`).join('')}
      <polygon fill="url(#shade)" points="0,200 ${points} 960,200"/>
      <path stroke="#9aa5b8" opacity=".65" d="M0 ${y(0)}H960"/>
      <polyline points="${points}" stroke-linejoin="round" vector-effect="non-scaling-stroke" fill="none" stroke="var(--green)" stroke-width="2.5"/>
    </svg><i id="marker"></i><div class="labels"><span>${num(hi,1)}</span><span>${num((hi+lo)/2,1)}</span><span>${num(lo,1)}</span></div>
    </div><div class="between scale"><span>0</span><span>${num(s.n,0)} ${label}</span></div></div>`;
}
function connectCurve(hands,s,suffix='BB'){
  let index=s.n;
  const curve=$('.curve');
  function mark(i){
    index=Math.min(s.n,Math.max(0,i));
    const hand=hands[index-1];
    $('#marker').style.left=(100*index/s.n)+'%';
    curve.setAttribute('aria-valuenow',index);
    $('#pointLabel').textContent=(hand?'№ '+index+' · '+(hand.pos||moneyDay(hand.date))+' · '+signed(hand.net)+' '+suffix+' · ':'')+'Итого '+signed(s.curve[index])+' '+suffix;
  }
  mark(index);
  curve.onpointermove=curve.onpointerdown=e=>{
    const r=curve.getBoundingClientRect();
    mark(Math.round((e.clientX-r.left)/r.width*s.n));
  };
  curve.onkeydown=e=>{
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();mark(index+(e.key==='ArrowLeft'?-1:1));}
  };
}
function renderHands(hands){
  const start=listPage*20,shown=hands.slice().reverse().slice(start,start+20);
  $('#played').innerHTML=`<div class="between">${heading('Сыгранные руки','cards')}
    <div class="row">${start?btn('Назад','list:'+(listPage-1),'','flat'):''}${start+20<hands.length?btn('Далее','list:'+(listPage+1),'next','flat'):''}</div></div>
    <p>Кнопка «Разобрать» открывает последнее решение об оплате одной ставки после флопа против одного соперника. Диапазон задаётся вручную.</p>
    ${shown.map(h=>`<div class="record"><div>${statDate(h.time)} · ${h.pos}${h.events?.length?'<br>'+btn('Повтор','movie:'+h.id,'play','flat'):''}</div><div>${handText(h.hero)}</div><div>${handText(h.board)||'Префлоп'}</div>
      <b class="${valueClass(h.net)}">${signed(h.net)} BB</b>
      <div>${h.spot?btn('Разобрать','replay:'+h.id):h.showdown?'Вскрытие':'—'}</div></div>`).join('')}`;
}
function replay(id,keys){
  const h=(demo?samples:played).find(x=>x.id===id);
  if(!h?.spot)return;
  const {bet,pot,board,call}=h.spot;
  review={call,pos:h.pos,mtt:h.mtt,demo};
  game={...defaults(),keys:keys||[...P.matrix],hero:h.hero.slice(),board:board.slice(),pot,bet};
  graph=0;location.hash='analysis';
}
function statHelp(){
  showDialog('Статистика раздач',`<p>VPIP — доля рук, в которых вы добровольно вложили фишки до флопа. Обязательные блайнды и анте сами по себе не учитываются. PFR — доля рук с вашим рейзом до флопа. Знаменатель — руки с вашим действием.</p>
    <p>3-бет — доля ререйзов, когда перед вашим решением был ровно один чужой рейз. При отсутствии таких ситуаций выводится прочерк.</p>
    <p>Итог равен сумме полученных банков и возвратов за вычетом вложенных фишек. Каждая раздача делится на свой большой блайнд. BB / 100 — средний результат на сто раздач. Просадка — наибольшее снижение от предыдущего максимума.</p>
    <p>Кнопки «100 рук» и «1 000 рук» ограничивают выборку последними раздачами. Затем применяются фильтры решений и позиции. Нажмите позицию в таблице, чтобы перестроить график.</p>`);
}
function changeStats(key,v){
  profilePage=0;
  if(key==='resetFilters'||key==='gameType'||key==='demo'){clearReport();depthFilter=0;opponent='';}
  if(key==='resetFilters'){period=0;onlySpots=false;}
  if(key==='opponent')opponent=v||'';
  if(key==='gameType'){gameType=+v;demo=false;}
  if(key==='demo'){demo=!demo;period=0;onlySpots=false;}
  if(key==='period')period=+v;
  if(key==='onlySpots')onlySpots=!onlySpots;
  if(key==='position')positionFilter=v;
  if(['resetFilters','gameType','demo'].includes(key))positionFilter='Все';
  listPage=0;stats();
}
function storePlayed(list){
  try{localStorage.setItem('riverlab-played',JSON.stringify(list));played=list;return true;}
  catch{showDialog('Ошибка сохранения','<p>Не удалось записать историю в браузер. Проверьте доступное место. Прежние записи сохранены.</p>');return false;}
}
function importDialog(type){
  const txt=type==='txt';
  showDialog(txt?'Импорт PokerStars':'Импорт сценариев RiverLab',`<p>${txt?'Выберите файлы .txt с англоязычными историями NL Hold’em. Кэш и турниры будут разделены. Загружайте руки одного игрока.':'Выберите CSV, выгруженный в разделе «История». Эквити и EV будут рассчитаны заново.'}</p>
    <p>Данные обрабатываются в браузере. До подтверждения записи не добавляются.</p>
    ${txt?`<label class="alias"><input type="checkbox" id="useAliases" ${globalThis.crypto?.subtle?'checked':'disabled'}>
      ${globalThis.crypto?.subtle?'Объединять соперников под локальными псевдонимами':'Профили недоступны. Откройте приложение через HTTPS или localhost.'}</label>`:''}
    <input type="file" id="sourceFile" accept=".${type}" ${txt?'multiple':''}>
    <p id="importStatus" role="status"></p><div id="importReport"></div>`);
  $('#sourceFile').onchange=async e=>{
    const files=[...e.target.files];
    if(!files.length)return;
    if(files.reduce((sum,f)=>sum+f.size,0)>32*1024*1024){
      $('#importStatus').textContent='За один раз можно выбрать до 32 МБ.';return;
    }
    e.target.disabled=true;
    if(txt)$('#useAliases').disabled=true;
    $('#importStatus').textContent='Чтение файлов…';
    try{
      const source=await Promise.all(files.map(f=>f.text()));
      if(!modal.open || !e.target.isConnected)return;
      const workerCode=`const p=(${mathFactory.toString()})();const records=(${recordsFactory.toString()})(p);const scenarios=(${scenarioFactory.toString()})(p);
        onmessage=async({data})=>{try{
          const result=data.txt?await records.profileFile(data.text,data.salt):scenarios.parseFile(data.text,data.ids,(done,total)=>postMessage({done,total}));
          postMessage({result});
        }catch(error){postMessage({error:error.message});}}`;
      const url=URL.createObjectURL(new Blob([workerCode],{type:'text/javascript'}));
      transfer=new Worker(url);
      URL.revokeObjectURL(url);
      transfer.onmessage=({data})=>{
        if(data.done){$('#importStatus').textContent='Пересчёт '+data.done+' из '+data.total;return;}
        if(data.error){$('#importStatus').textContent=data.error;cancelImport();return;}
        const batch=data.result;
        const {fresh,duplicates,updated=0}=txt?Records.merge(played,batch.hands):batch;
        pendingBatch={txt,fresh};
        transfer.terminate();transfer=null;
        const skipped=Object.values(batch.errors).reduce((a,b)=>a+b,0);
        $('#importStatus').textContent=`Новых ${fresh.length-updated} · Обновлено ${updated} · Повторов ${duplicates} · Пропущено ${skipped}`;
        const cash=fresh.filter(x=>!(txt?x.mtt:x.g.mtt)).length;
        $('#importReport').innerHTML=Object.entries(batch.errors).map(([why,n])=>`<p>${escaped(why)} · ${n}</p>`).join('')+
          (fresh.length?`<p>Кэш ${cash} · Турниры ${fresh.length-cash}</p>${btn('Добавить','acceptImport','check','primary')}`:'')+btn('Другие файлы','import:'+type,'','flat');
      };
      transfer.onerror=()=>{cancelImport();$('#importStatus').textContent='Не удалось прочитать файл.';};
      transfer.postMessage({txt,salt:txt&&$('#useAliases').checked?aliasSalt():null,text:source.join('\n\n'),ids:txt?[]:saved.map(({g,time})=>Scenarios.inputFields(g,time).join(','))});
    }catch{if($('#importStatus'))$('#importStatus').textContent='Ошибка при чтении. Проверьте доступ к файлу.';}
  };
}
function cancelImport(){
  transfer?.terminate();transfer=null;pendingBatch=null;
}
function acceptImport(){
  if(!pendingBatch)return;
  const {txt,fresh}=pendingBatch;
  modal.close();
  if(txt){
    if(!storePlayed(Records.merge(played,fresh).all))return;
    demo=false;period=0;onlySpots=false;
    changeStats('gameType',+fresh[0].mtt);
  }else{
    if(!persist([...saved,...fresh].sort((a,b)=>b.time-a.time)))return;
    historyMode=+fresh[0].g.mtt;
    resetSplit();historyView();
  }
  notify('Обработано раздач · '+fresh.length);
}
function resetSplit(){hiddenTest=false;lockedThreshold=null;}
function testView(items){
  const groups=Scenarios.split(items);
  const train=hiddenTest?groups.early:items;
  const freeze=lockedThreshold!==null;
  const results=(list,limit)=>{
    const res=Scenarios.compare(list,limit),suffix=unit(list[0].g);
    return `<div>Коллов<strong>${res.calls} / ${list.length}</strong></div><div>EV стратегии<strong>${signed(res.avg)}${suffix}</strong></div><div>EV всегда колл<strong>${signed(res.always)}${suffix}</strong></div>`;
  };
  $('#limit').textContent=threshold;
  $('#test').innerHTML=results(train,threshold);
  $('#checkPolicy').innerHTML=`<div class="between">${segments(['Все сценарии','Разделить 70 / 30'],+hiddenTest,'partition')}
    ${hiddenTest?btn(freeze?'Изменить порог':'Проверить на новых','holdout',freeze?'undo':'check',freeze?'':'primary'):''}</div>
    ${hiddenTest?`<p>Первые ${train.length} уникальных сценариев используются для настройки, последние ${groups.late.length} отложены для проверки. Повторные сохранения исключены. Порядок задан временем первого сохранения.</p>`:''}
    ${freeze?`<h3>Контрольная выборка · порог ${lockedThreshold} п. п.</h3><div class="metrics">${results(groups.late,lockedThreshold)}</div><p>Если изменить правило после просмотра, выборка больше не будет независимой проверкой.</p>`:''}`;
  $('input[name=threshold]').disabled=freeze;
}
