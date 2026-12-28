let depthFilter=0,opponent='',profilePage=0,auditJob=null,auditRows=[],auditRange=2;
const opponentName=id=>'Игрок '+String(id).slice(0,8).toUpperCase();
function aliasSalt(){
  try{
    let salt=localStorage.getItem('riverlab-local-id');
    if(!salt){salt=Array.from(crypto.getRandomValues(new Uint32Array(4))).join('.');localStorage.setItem('riverlab-local-id',salt);}
    return salt;
  }catch{return null;}
}
function depthMatches(h){
  if(!depthFilter)return true;
  if(h.depth==null)return false;
  return [true,h.depth<15,h.depth>=15&&h.depth<40,h.depth>=40&&h.depth<80,h.depth>=80][depthFilter];
}
function reviewFilters(){
  return `<div class="between depth"><label>Ваш стек до блайндов <select name="depthFilter">${['Любой','< 15 BB','15–40 BB','40–80 BB','80+ BB'].map((v,i)=>`<option value="${i}" ${i===depthFilter?'selected':''}>${escaped(v)}</option>`).join('')}</select></label>
    ${opponent?btn(opponentName(opponent)+' ×','opponent','','chip on'):''}${btn('Сбросить фильтры','resetFilters','undo','flat')}</div>`;
}
function profilePanel(data){
  const profiles=Records.profiles(data),me=profiles.find(x=>x.id==='me');
  if(!me)return '';
  const rivals=profiles.filter(x=>x!==me);
  const score=s=>`<b>${pct(s.value)}</b> <span>${s.yes}/${s.n}</span>`;
  const titles=['Контбет флопа','Фолд на контбет','Агрессия','До вскрытия'];
  const rows=rivals.slice(profilePage*10,profilePage*10+10);
  return `<section id="profiles">
    <div class="between">${heading('После флопа','bars')}${btn('Как читать','profileHelp','help','flat')}</div>
    <div class="postStats">${['cbet','foldCbet','af','wtsd'].map((k,i)=>`<div>${titles[i]}${score(me[k])}</div>`).join('')}</div>
    <details ${opponent||profilePage?'open':''}><summary>Профили соперников · ${rivals.length}</summary>
    <p>Нажмите на псевдоним, чтобы оставить только раздачи с этим игроком за столом. Доли показаны вместе с числом наблюдений.</p>
    ${rows.length?`<div class="overflow"><table><thead><tr><th>Соперник</th><th>Рук</th><th>VPIP</th><th>PFR</th><th>3-бет</th><th>Контбет</th><th>Фолд на контбет</th><th>Агрессия</th></tr></thead>
    <tbody>${rows.map(x=>`<tr><td>${btn(opponentName(x.id),'opponent:'+x.id,'','flat')}</td><td>${x.n}</td>${['vpip','pfr','three','cbet','foldCbet','af'].map(k=>`<td>${score(x[k])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <div class="row">${profilePage?btn('Назад','profilePage:'+(profilePage-1)):''}${(profilePage+1)*10<rivals.length?btn('Далее','profilePage:'+(profilePage+1)):''}</div>`:'<p>Повторите импорт исходных файлов с включёнными профилями.</p>'}</details></section>`;
}
function profileHelp(){
  showDialog('После флопа',`<p>Контбет — ставка последнего агрессора префлопа, когда до него на флопе ещё не ставили. Фолд на контбет учитывается при ответе на такую ставку до первого рейза.</p>
  <p>Агрессия — доля ставок и рейзов среди всех действий после флопа, включая чеки, коллы и фолды. «До вскрытия» показывает долю вскрытий среди ваших выходов на флоп.</p>
  <p>Под каждым процентом указаны число событий и число возможностей. При нуле возможностей показан прочерк. Малые выборки и фильтры по действиям сильно влияют на эти оценки.</p>
  <p>Псевдонимы постоянны внутри этого браузера для одного и того же ника PokerStars. Они обозначают присутствие за столом, в том числе когда игрок сразу сделал фолд. Сырые ники не записываются.</p>`);
}
function auditPanel(hands){
  const count=hands.filter(h=>h.spot).length;
  if(!count)return '';
  return `<section id="audit"><div class="between">${heading('Проверка решений','analysis')}<small>До ${Math.min(100,count)} последних рук</small></div>
    <p>Сравните ваши коллы и фолды после флопа с выбранным диапазоном и тремя контрольными диапазонами. Расчёт в BB без будущих ставок, рейка и ICM. Упущенное EV зависит от выбранного диапазона.</p>
    <div class="between"><label>Диапазон соперника <select name="auditRange">${[...P.presets,...ranges].map((r,i)=>`<option value="${i}" ${i===auditRange?'selected':''}>${rangeLabel(r)}</option>`).join('')}</select></label>${btn('Проверить решения','auditStart','play','primary')}</div>
    <div id="auditReport"></div></section>`;
}
function cancelAudit(){
  auditJob?.terminate();auditJob=null;
  auditRows=[];
}
function runAudit(){
  cancelAudit();
  const hands=availableDrills().slice(-100);
  const group=[...P.presets,...ranges][auditRange]||P.presets[2];
  const source=`const p=(${mathFactory.toString()})();const evaluate=(${evaluateSpots.toString()});onmessage=e=>postMessage({rows:evaluate(e.data.hands,e.data.keys,p,v=>postMessage({progress:v}))})`;
  const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
  const worker=auditJob=new Worker(url);URL.revokeObjectURL(url);
  const box=$('#auditReport');
  box.innerHTML=`<p>Проверяю <b id="auditProgress"></b> ${btn('Остановить','auditStop','','flat')}</p>`;
  worker.onmessage=({data})=>{
    if(worker!==auditJob||!box.isConnected)return;
    if(data.progress!=null){$('#auditProgress').textContent=pct(data.progress,0);return;}
    cancelAudit();
    const ids=new Map(hands.map(h=>[h.id,h]));
    auditRows=data.rows.filter(x=>!x.unavailable).sort((a,b)=>b.loss-a.loss).map(x=>({...x,h:ids.get(x.id)}));
    const missed=auditRows.filter(x=>x.loss>1e-8);
    const total=missed.reduce((s,x)=>s+x.loss,0);
    box.innerHTML=`<div class="postStats"><div>Проверено<b>${auditRows.length}</b></div><div>Расхождения<b>${missed.length}</b></div><div>Упущено<b>${num(total,2)} BB</b></div><div>Пропущено<b>${hands.length-auditRows.length}</b></div></div>
      ${missed.length?btn('Повторить расхождения','drillMissed','trainer'):''}
      <p>Упущенное EV по позициям · ${statPositions.map(pos=>{
        const subset=auditRows.filter(x=>x.pos===pos);
        return subset.length?pos+' '+num(subset.reduce((s,x)=>s+x.loss,0),2)+' BB ('+subset.length+')':'';
      }).filter(Boolean).join(' · ')||'—'}</p>
      <div id="trainingPlan"></div><div id="auditDetail"></div>`;
    showTrainingPlan();
    auditDetails(0);
  };
  worker.onerror=()=>{cancelAudit();box.textContent='Не удалось рассчитать выборку.';};
  worker.postMessage({hands,keys:group.keys});
}

function showTrainingPlan(){
  const groups=trainingGroups(auditRows);
  const changes=auditRows.filter(x=>x.split).length;
  $('#trainingPlan').innerHTML=`<h3>План тренировок</h3>
    <p>Сравниваем основной диапазон с тремя вариантами «Узкий», «Средний» и «Любые две». Число решений, где выбор меняется при смене диапазона, — ${changes}. В план входят только повторные расхождения на одной улице при всех проверенных диапазонах.</p>
    ${groups.map((g,i)=>`<div class="practiceCard between">
      <div><b>${street(g.street)} · ${g.call?'Коллы':'Фолды'}</b>
      <div>Расхождения · ${g.spots.length} из ${g.checked}</div></div>
      <span>Оценка упущенного EV <b>${num(g.cost,2)} BB</b></span>
      ${btn('Тренировка · '+g.spots.length,'drillGroup:'+i,'trainer',i?'':'primary')}</div>`).join('')||'<p>Пока нет двух похожих расхождений. Проверьте больше раздач или расширьте фильтры.</p>'}
    ${groups.length?'<p>Для каждой руки берём наименьшую потерю EV среди моделей и складываем эти потери. Тренировка использует основной диапазон. Малая выборка не доказывает систематическую ошибку.</p>':''}`;
}
function auditDetails(index){
  const rows=auditRows.slice(index,index+10);
  $('#auditDetail').innerHTML=rows.map(({h,loss,ev,values,floor,split})=>`<div class="between auditLine">
    <div>${handText(h.hero)} · ${h.pos} · ${street(h.spot.board.length)} · ${h.spot.call?'Колл':'Фолд'}
      <div class="${floor>1e-8?'bad':''}">${floor==null?'Неполная проверка':split?'Зависит от диапазона':floor>1e-8?'Расхождение во всех моделях':'Нет устойчивого расхождения'}</div></div>
    <details><summary>EV колла ${signed(ev)} BB · Упущено ${num(loss,2)} BB</summary>
    ${values.slice(1).map((v,i)=>`<div>${P.presets[i+1].name} · ${v==null?'нет рук':signed(v)+' BB'}</div>`).join('')}</details>
    ${btn('Разобрать','auditOpen:'+h.id,'','chip')}</div>`).join('')+
    (auditRows.length>10?`<div class="between auditPager">${index?btn('Назад','auditPage:'+(index-10)):''} ${index+1}–${index+rows.length} из ${auditRows.length} ${index+10<auditRows.length?btn('Далее','auditPage:'+(index+10)):''}</div>`:'');
}
