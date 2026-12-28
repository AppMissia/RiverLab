const studioTabs=()=>`<div class="labTabs studioTabs">${[['analysis','Раздача'],['field','Эквити 2–6 игроков'],['pressure','Риск ICM'],['variance','Дисперсия']].map(([id,title])=>`<a href="#${id}" class="${page===id?'active':''}">${title}</a>`).join('')}</div>`;
function newField(){
  const g={board:P.parse('Qh9s4h'),seats:3,samples:60000,hand0:P.parse('AhKh')};
  for(let i=0;i<6;i++)g['group'+i]=P.presets[i===1?1:2].keys;
  return g;
}
let fieldGame=newField(),fieldResult=null,fieldSeat=0,fieldWorker=null;
const colors=['#51e2ae','#948aff','#63adff','#ffb966','#ee839d','#cbd2e5'];
const fieldList=()=>Array.from({length:fieldGame.seats},(_,i)=>({exact:fieldGame['hand'+i],keys:fieldGame['group'+i]}));
function fieldDead(key){
  const g=fieldGame;
  return (key==='board'?[]:g.board).concat(fieldList().flatMap((x,i)=>key==='hand'+i||key==='group'+i?[]:x.exact||[]));
}
function stopField(){fieldWorker?.terminate();fieldWorker=null;}
function resetField(){stopField();fieldResult=null;fieldSeat=0;}
function fieldView(){
  const g=fieldGame;
  main.innerHTML=top('Эквити за столом',btn('Взять из анализа','fieldCopy','analysis'))+studioTabs()+`<div class="layout studioLayout">
    <section><div class="between">${heading('Состав стола','cards')}<label>Игроков <select name="fieldSeats">${bookOptions([2,3,4,5,6],g.seats)}</select></label></div>
    <div class="between board"><h3>${street(g.board.length)}</h3>${btn('Сбросить борд','fieldClear','undo','flat')}</div>
    ${cardRow(g.board,5,'board')}
    <div class="fieldPlayers">${fieldList().map((s,i)=>`<div class="fieldSeat" style="--seat:${colors[i]}">
      <b>${i?'Игрок '+(i+1):'Вы'}</b>${cardRow(s.exact||[],2,'hand'+i,true)}
      ${btn(s.exact?'Задать диапазон':rangeName(s.keys),'range:group'+i,'grid',s.exact?'flat':'')}</div>`).join('')}</div>
    <div class="between fieldRun"><label ${g.seats===2?'hidden':''}>Симуляций <select name="fieldSamples">${bookOptions([20000,60000,250000],g.samples)}</select></label>${btn('Рассчитать','fieldRun','play','primary')}</div>
    <p>Нажмите на карты для точной руки или выберите диапазон. Для двоих точный расчёт доступен с префлопа. Для трёх и более игроков используется симуляция.</p>
    </section><section id="fieldReport"></section></div><section id="fieldDetails" hidden></section>`;
  fieldReport();
}
function runField(){
  resetField();
  const code=`const showdowns=${fieldGame.seats===2&&!fieldGame.board.length?JSON.stringify(showdowns):'[]'};const P=(${mathFactory.toString()})();const run=(${fieldEquity.toString()});onmessage=e=>{try{postMessage({r:run(e.data,P,x=>postMessage({x}))})}catch(error){postMessage({error:error.message})}}`;
  const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
  const worker=fieldWorker=new Worker(url);URL.revokeObjectURL(url);
  worker.onmessage=({data})=>{
    if(worker!==fieldWorker)return;
    if(data.x){$('#fieldProgress').textContent=pct(data.x,0);return;}
    stopField();fieldResult=data.r;fieldReport(data.error);
  };
  worker.onerror=()=>{if(worker===fieldWorker){stopField();fieldReport('Расчёт прерван браузером.');}};
  worker.postMessage({board:fieldGame.board,seats:fieldList(),samples:fieldGame.samples});
  fieldReport();
}
function fieldReport(error=''){
  const r=fieldResult,box=$('#fieldReport'),detail=$('#fieldDetails');
  detail.hidden=!r;
  if(!r){
    box.innerHTML=`<div class="emptyState">${icon('pie',52)}<h2>${error?'Проверьте данные':fieldWorker?'Считаем <span id="fieldProgress">0%</span>':'Сравните руки и диапазоны'}</h2>
      <p>${escaped(error)||'Эквити показывает среднюю долю общего банка с учётом дележей. Побочные банки и дальнейшие ставки исключены.'}</p>
      ${fieldWorker?btn('Остановить','fieldStop'):btn('Рассчитать','fieldRunNow','play')}</div>`;
    return;
  }
  const names=r.players.map((_,i)=>i?'Игрок '+(i+1):'Вы');
  let offset=0;
  const arcs=r.players.map((x,i)=>{
    const s=offset;offset+=x.eq;
    return `<circle cx="60" cy="60" r="50" pathLength="100" stroke="${colors[i]}" stroke-width="13" fill="none" stroke-dasharray="${x.eq*100} 100" stroke-dashoffset="${-s*100}" transform="rotate(-90 60 60)"/>`;
  }).join('');
  box.innerHTML=`<div class="between">${heading('Доли банка','pie')}<span class="badge ${r.exact?'':'sim'}">${r.exact?'Точный расчёт':'Монте-Карло'}</span></div>
    <div class="shareChart"><div><svg viewBox="0 0 120 120">${arcs}</svg><strong>${pct(r.players[0].eq)}<small>Ваше эквити</small></strong></div>
    <div>${r.players.map((x,i)=>`<div class="between seatShare" style="--seat:${colors[i]}"><span>${names[i]}</span><b>${pct(x.eq,2)}</b></div>`).join('')}</div></div>
    <table><thead><tr><th>Место</th><th>Победа</th><th>Делёж</th><th>Эквити</th></tr></thead><tbody>${r.players.map((x,i)=>`<tr><td>${names[i]}</td><td>${pct(x.win)}</td><td>${pct(x.tie)}</td><td style="color:${colors[i]}">${pct(x.eq,2)}</td></tr>`).join('')}</tbody></table>
    <p>${num(r.total,0)} ${r.exact?'исходов с учётом блокеров.':'симуляций. Приближённая погрешность вашего эквити при 95% доверии ±'+num(100*r.players[0].margin,2)+' п. п.'} Общий банк делится поровну между всеми победителями.</p>
    ${r.exact&&fieldGame.board.length>0&&fieldGame.board.length<5?`<h3>Эквити на следующей карте</h3><div class="nextGrid">${r.next.map((v,c)=>({v,c})).filter(x=>x.v!==null).sort((a,b)=>b.v-a.v).map(x=>`<button data-act="fieldNext:${x.c}">${short(x.c)} ${pct(x.v)}</button>`).join('')}</div><p>Выберите карту для пересчёта.</p>`:''}`;
  const spot=r.players[fieldSeat];
  detail.innerHTML=`<div class="between">${heading('Структура диапазона','grid')}<div class="row"><select name="fieldSeat" aria-label="Участник разбора">${names.map((n,i)=>`<option value="${i}" ${fieldSeat===i?'selected':''}>${n}</option>`).join('')}</select>${btn('CSV','fieldCsv','download','flat')}</div></div>
    <div class="solverDetail"><div><h3>Эквити по стартовым рукам</h3><div class="matrix fieldMap">${P.matrix.map(k=>{
      const x=spot.groups[k],v=x?x.share/x.n:0;
      return x?`<button data-act="fieldInspect:${k}" style="background:rgba(81,226,174,${.08+v*.92});color:${v>.55?'#141920':'#e0efff'}" title="${pct(v,2)}">${k}</button>`:`<button disabled>${k}</button>`;
    }).join('')}</div><p id="fieldInspect">Выберите группу для просмотра её эквити и веса.</p></div>
    <div><h3>Сила руки сейчас</h3>${fieldGame.board.length?`<div class="dist">${P.names.map((label,i)=>`<div>${label}<div class="meter"><i style="width:${spot.made[i]*100}%"></i></div><b>${pct(spot.made[i],1)}</b></div>`).join('')}</div>`:'<p>Добавьте флоп, чтобы увидеть распределение комбинаций.</p>'}
    <p>Учитываются блокеры и совместимость диапазонов. В симуляции редкие группы могут получить мало наблюдений или не попасть в выборку.</p></div></div>`;
}
function fieldAction(key,v){
  switch(key){
    case 'fieldCopy':
      fieldGame={...newField(),board:game.board.slice(),seats:2,hand0:game.hero.slice(),hand1:game.exact?.slice(),group1:game.keys.slice()};break;
    case 'fieldClear':fieldGame.board=[];break;
    case 'fieldRun':case 'fieldRunNow':runField();return;
    case 'fieldStop':break;
    case 'fieldNext':fieldGame.board.push(+v);fieldViewAfterChange();runField();return;
    case 'fieldInspect':{
      const x=fieldResult.players[fieldSeat].groups[v];
      $('#fieldInspect').textContent=v+' · эквити '+pct(x.share/x.n,2)+' · вес '+pct(x.n/fieldResult.total,2)+' · '+num(x.n,0)+' исходов';
      return;
    }
    case 'fieldCsv':{
      const rows=['seat,group,outcomes,equity,weight'];
      fieldResult.players.forEach((s,i)=>Object.entries(s.groups).forEach(([k,x])=>rows.push([i+1,k,x.n,x.share/x.n,x.n/fieldResult.total].join(','))));
      downloadCsv('RiverLab-equity.csv',rows.join('\n'));return;
    }
  }
  fieldViewAfterChange();
}
function fieldViewAfterChange(){resetField();fieldView();}

const prizeGame={stacks:[40,25,15,8],prizes:[500,300,200,0],bounties:[0,0,0,0],alternate:[0,0,0,0],pko:false,cashShare:50};
let duel=[1,0];
function pressureView(){
  const g=prizeGame;
  main.innerHTML=top('Риск ICM',btn('Из турнира в анализе','riskCopy','analysis'))+studioTabs()+`<div class="pressureLayout">
    <section><div class="between">${heading('Финальный стол','cards')}<label>Игроков <select name="riskCount">${bookOptions([2,3,4,5,6,7,8,9,10],g.stacks.length)}</select></label></div>
    <div class="pkoSwitch">${segments(['Фиксированная выплата','PKO'],+g.pko,'riskFormat')}</div>
    <p>Стеки до обязательных ставок. Призы по местам, стек и награда по игрокам. ${g.pko?'Введите полные баунти, включая свою награду.':'Укажите только немедленную выплату за выбивание.'}</p>
    ${g.pko?`<div class="pkoPercent">${field('Выплата сразу','riskShare',g.cashShare,'%')}<p>Остаток прибавляется к награде за победителя раздачи.</p></div>`:''}
    <div class="prizeInputs"><b>№</b><b>Стек, BB</b><b>Приз, $</b><b>Баунти, $</b>
    ${g.stacks.map((x,i)=>`<strong>${i+1}</strong>${['stacks','prizes','bounties'].map((key,j)=>`<input type="number" inputmode="decimal" min="0" step="any" name="risk_${key}_${i}" aria-label="${['Стек','Приз','Баунти'][j]} ${i+1}" value="${g[key][i]}">`).join('')}`).join('')}</div>
    <p>Модель сравнивает пас с равным по фишкам риском двух игроков без мёртвых денег и ничьих. Один из них ставит весь меньший стек. ${g.pko?'Будущие награды оцениваются по доле фишек. Чемпион забирает и свою награду.':'Рост наград не учитывается.'}</p>
    ${btn('Скачать матрицу CSV','riskCsv','download','full')}
    </section><section id="riskResult"></section></div>`;
  drawPressure();
}
function drawPressure(){
  const box=$('#riskResult');
  let data;
  try{data=icmPressure(prizeGame,P);}catch(e){box.innerHTML=heading('Проверьте данные','info')+'<p>'+escaped(e.message)+'</p>';return;}
  const [i,j]=duel,x=data.matrix[i][j],u=x.before;
  box.innerHTML=heading('Эквити для безубыточного олл-ина','grid')+`<p>Строка — ваш номер, столбец — соперник. Выберите пару, чтобы увидеть расчёт. В ячейках уже учтены введённые баунти.</p>
    <div class="overflow"><table class="riskTable"><thead><tr><th>№</th>${data.matrix.map((_,k)=>`<th>${k+1}</th>`).join('')}</tr></thead><tbody>
    ${data.matrix.map((row,a)=>`<tr><th>${a+1}</th>${row.map((y,b)=>`<td>${!y?'—':`<button data-act="duel:${a}-${b}" class="${a===i&&b===j?'chosenPair':''}" style="background:hsla(${Math.max(0,Math.min(161,160-580*(y.withKO-.5)))},46%,35%,.65)">${pct(y.withKO)}</button>`} </td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <div class="between duelHead"><h2>Игрок ${i+1} против № ${j+1}</h2><span class="badge">Риск ${num(x.risk,1)} BB</span></div>
    <div class="postStats"><div>Порог ICM<b>${pct(x.threshold)}</b></div><div>С баунти<b>${pct(x.withKO)}</b></div><div>Премия ICM<b>${signed((x.threshold-.5)*100,1)} п. п.</b></div><div>Баббл-фактор<b>${x.factor===null?'∞':num(x.factor,2)}</b></div></div>
    <div class="duelBars">${[['Сейчас',u],['Победа',x.win],['Поражение',x.lose]].map(([label,value],k)=>`<div>${label}<div class="meter"><i style="width:${100*value/x.win}%;background:${[colors[1],colors[0],'#f57884'][k]}"></i></div><b>${num(value,2)} $</b></div>`).join('')}</div>
    ${prizeGame.pko?`<div class="pkoBreakdown"><div class="between"><b>Немедленная выплата</b><b>${num(x.cash,2)} $</b></div>
      <div class="between"><span>Рост вашего баунти</span><b>${num(x.added,2)} $</b></div>
      <div class="between"><span>Порог только с выплатой</span><b>${pct(x.immediate)}</b></div>
      <div class="between"><span>Порог с будущими баунти</span><b class="good">${pct(x.withKO)}</b></div></div>`:''}
    <p>${x.cash&&!prizeGame.pko?'Победа приносит дополнительно '+num(x.cash,2)+' $ за выбивание. ':''}Баббл-фактор — отношение потери к выигрышу в призовых ICM без баунти. Премия сравнивает порог ICM с 50% по фишкам.</p>`;
}
const varianceGame={capital:3000,horizon:500,rate:3,sd:85,source:0};
function varianceView(){
  const g=varianceGame,real=g.source!==0;
  const list=real?ledgerRows():[];
  const unit=real?currency:'BB';
  main.innerHTML=top('Дисперсия',`<a href="#bank">Журнал банкролла ${icon('next')}</a>`)+studioTabs()+`<div class="pressureLayout">
    <section>${heading('Параметры модели','trend')}
    <div class="varianceTabs">${segments(['Кэш в BB','Из журнала'],g.source,'riskSource')}</div>
    ${real?`<p>${bookType?'Турниры':'Кэш'} · ${currency} · ${escaped(bookRoom||'Все румы')} · записей ${list.length}. Изменить выборку можно в разделе «Банкролл».</p>`:''}
    <div class="money">${field('Начальный банкролл','var_capital',g.capital,unit)}${field(real?'Число записей':'Блоки по 100 рук','var_horizon',g.horizon,'')}</div>
    ${real?'':`<div class="money">${field('Винрейт','var_rate',g.rate,'BB/100')}${field('Ст. отклонение','var_sd',g.sd,'BB/100')}</div>`}
    <p>${real?'Каждая запись журнала выбирается случайно с возвращением. Одна запись — кэш-сессия или турнир. Малая выборка может не отражать редкие крупные потери или выигрыши.':'Для каждого блока из 100 рук результат моделируется нормальным распределением с указанными средним и стандартным отклонением. Пример можно заменить своими данными.'}</p>
    ${btn('Смоделировать','riskRun','play','primary full')}</section><section id="varianceReport"></section></div>`;
  if(!real)$('[name=var_rate]').removeAttribute('min');
  varianceReport();
}
function varianceReport(){
  const g=varianceGame,real=g.source>0,suffix=real?' '+currency:' BB',box=$('#varianceReport');
  let r;
  try{r=simulateRisk({...g,history:real?ledgerRows().map(x=>x.net):null});}
  catch(e){box.innerHTML=heading('Проверьте данные','info')+'<p>'+escaped(e.message)+'</p>';return;}
  const lo=Math.min(...r.bands.map(b=>b.lo),0),hi=Math.max(...r.bands.map(b=>b.hi)),last=r.bands.at(-1);
  const x=b=>(b.t/g.horizon*640).toFixed(2),y=v=>(15+210*(hi-v)/(hi-lo)).toFixed(2);
  const points=key=>r.bands.map(b=>x(b)+','+y(b[key]));
  box.innerHTML=heading('Диапазон результатов','trend')+`<p>${num(r.paths,0)} траекторий · ${num(g.horizon*(real?1:100),0)} ${real?'записей':'рук'}</p>
   <div class="between"><small>${num(hi,0)}${suffix}</small><span class="good">Медиана</span></div>
   <svg class="fan" viewBox="0 0 640 240" preserveAspectRatio="none" role="img" aria-label="Медиана и центральные 90 процентов траекторий в каждой точке">
   ${[15,67.5,120,172.5,225].map(h=>`<path d="M0 ${h}h640" stroke="#353a45" stroke-dasharray="4 5"/>`).join('')}
   <polygon points="${points('lo').concat(points('hi').reverse()).join(' ')}" fill="#9084fa" opacity=".25"/>
   <path stroke="#ee7b89" stroke-dasharray="6 5" d="M0 ${y(0)}h640"/><polyline points="${points('median').join(' ')}" stroke="#51e2ae" stroke-width="3" fill="none"/></svg>
   <div class="between"><small>${num(lo,0)}${suffix}</small><span>5–95% в каждой точке</span></div>
   <div class="postStats"><div>Финиш в минусе<b>${pct(r.negative)}</b></div><div>Достигли нуля<b>${pct(r.bust)}</b></div><div>Медиана итога<b>${num(last.median,0)}</b></div><div>Просадка P95<b>${num(r.dd95,0)}</b></div></div>
   <p>В конце 90% результатов в пределах ${num(last.lo,0)}…${num(last.hi,0)}${suffix}. В 5% сценариев максимальная просадка превышает примерно ${num(r.dd95,0)}${suffix}. Ноль проверяется в конце каждого шага, затем путь продолжается. Модель предполагает независимые результаты и постоянные условия.</p>`;
}
function studioAction(key,v){
  if(key.startsWith('field')){fieldAction(key,v);return true;}
  switch(key){
    case 'riskFormat':{
      const g=prizeGame;
      if(g.pko!==!!+v){
        [g.bounties,g.alternate]=[g.alternate,g.bounties];
        g.pko=!!+v;pressureView();
      }
      break;
    }
    case 'riskCsv':{
      let data;
      try{data=icmPressure(prizeGame,P);}catch(e){notify(e.message);break;}
      const rows=['mode,player,opponent,risk_bb,icm_threshold,instant_threshold,total_threshold,cash,growth,before,win,loss'];
      data.matrix.forEach((row,i)=>row.forEach((x,j)=>{
        if(x)rows.push([prizeGame.pko?'PKO':'KO',i+1,j+1,x.risk,x.threshold,x.immediate,x.withKO,x.cash,x.added,x.before,x.win,x.lose].join(','));
      }));
      downloadCsv('RiverLab-ICM.csv',rows.join('\n'));break;
    }
    case 'riskCopy':
      if(!game.mtt){notify('Сначала задайте турнирные стеки и выплаты в разделе «Раздача».');break;}
      Object.assign(prizeGame,{stacks:game.stacks.slice(),prizes:game.prizes.slice(),bounties:game.pko?game.bounties.slice():game.stacks.map(()=>0),
        pko:!!game.pko,cashShare:game.pko?game.cashShare:50,alternate:game.stacks.map(()=>0)});
      duel=[0,1];pressureView();break;
    case 'duel':duel=v.split('-').map(Number);drawPressure();break;
    case 'groupFilter':
      reportFilters.hand=reportFilters.hand===v?'':v||'';showInsights=true;changeStats('report');
      $('#insights')?.scrollIntoView();break;
    case 'riskMeasured':{
      const summary=trackerSummary(selectedHands(),P);
      varianceGame.source=0;varianceGame.rate=+summary.rate.toFixed(3);varianceGame.sd=+summary.sd.toFixed(3);
      location.hash='variance';break;
    }
    case 'riskRun':varianceReport();break;
    case 'riskSource':varianceGame.source=+v;varianceView();break;
    case 'riskBook':varianceGame.source=1;location.hash='variance';break;
    default:return false;
  }
  return true;
}
function studioInput(name,value){
  if(reportInput(name,value))return true;
  if(name==='fieldSeat'){fieldSeat=+value;fieldReport();}
  else if(name==='fieldSeats'){
    for(let i=+value;i<6;i++)delete fieldGame['hand'+i];
    fieldGame.seats=+value;fieldViewAfterChange();
  }else if(name==='fieldSamples'){fieldGame.samples=+value;fieldViewAfterChange();}
  else if(name==='riskShare'){prizeGame.cashShare=value===''?NaN:+value;drawPressure();}
  else if(name==='riskCount'){
    const g=prizeGame;
    resizeField(g,+value);
    g.alternate=Array.from({length:+value},(_,i)=>g.alternate[i]??0);
    duel=[0,1];pressureView();
  }else if(name?.startsWith('risk_')){
    const [,k,i]=name.split('_');
    prizeGame[k][i]=value===''?NaN:+value;drawPressure();
  }else if(name?.startsWith('var_')){
    varianceGame[name.slice(4)]=value===''?NaN:+value;
    $('#varianceReport').innerHTML='<div class="emptyState"><h2>Параметры изменены</h2><p>Нажмите «Смоделировать», чтобы обновить график.</p></div>';
  }else return false;
  return true;
}
function raiseOptions(g){
  return `<div class="treeOptions">
    <label><input type="checkbox" name="allowRaise" ${g.allowRaise?'checked':''}> Разрешить чек-рейз</label>
    ${g.allowRaise?`<div class="money">${field('Чек-рейз до','raiseTo',g.raiseTo)}</div><p>Один итоговый размер для всех ставок. После рейза вы выбираете колл или фолд. Минимум — две наибольшие ставки.</p>`:''}
    <label><input type="checkbox" name="lock" ${g.lock?'checked':''}> Зафиксировать ответ соперника</label>
    ${g.lock?`<div class="between"><span>Группы рук</span>${btn(rangeName(g.lockKeys),'range:lockKeys','grid')}</div>
    <div class="money">${field('Колл','lockCall',g.lockCall,'%')}${g.allowRaise?field('Чек-рейз','lockRaise',g.lockRaise,'%'):''}</div>
    <p>Выбранные руки из диапазона OOP отвечают с этими частотами при любом размере ставки. Остаток — фолд. Для других рук солвер ищет стратегию.</p>`:''}</div>`;
}
const routeKeys=['ip','oop','raise','stay'];
const actionTitles=['Ставка','Колл','Чек-рейз','Ответный колл'];
const actionNotes=['ставки перед чеком','колла перед фолдом','чек-рейза перед фолдом','колла перед фолдом после чек-рейза'];
function raiseReport(r,line){
  const up=line.raise?.freq||0,fold=line.oop.freq==null?null:Math.max(0,1-line.oop.freq-up);
  return `<h3>Ответ на ставку ${line.bet} BB</h3><div class="split" style="display:flex"><i style="width:${100*line.oop.freq}%"></i>${line.raise?`<i style="background:var(--yellow);width:${100*up}%"></i>`:''}</div>
    <div class="between branchColors"><b class="good">Колл ${pct(line.oop.freq)}</b>${line.raise?`<b style="color:var(--yellow)">Рейз ${pct(line.raise.freq)}</b>`:''}<b style="color:var(--purple)">Фолд ${pct(fold)}</b></div>
    ${line.stay?`<p>Ваш колл на чек-рейз до ${river.raiseTo} BB · <b>${pct(line.stay.freq)}</b></p>`:''}
    <p>EV стратегии по сравнению с чеком всех рук <b>${signed(r.advantage,4)}${unit(river)}</b>.</p>
    ${river.lock?`<p>Ответ задан для ${r.locked} комбинаций. Ошибка рассчитана для свободных действий. Если снять ограничение, соперник может дополнительно улучшить EV на ${num(r.unlockedGain,4)}${unit(river)}.</p>`:''}`;
}
