const turnGame={board:P.parse('Qh9s4h2c'),pot:12,bet:6,riverBet:9,mtt:false,stacks:[20,32,8],prizes:[500,300,200],
  ip:P.presets[0].keys,oop:P.presets[1].keys,iterations:200};
const pushGame={board:[],pot:1.5,mtt:true,stacks:[9.5,16,6],prizes:[500,300,200],keys:P.presets[2].keys,solveMode:"both",iterations:1000};
const restealGame={...structuredClone(pushGame),mtt:false,stacks:[14,15,6],opener:'BTN',openTo:2.5,openKeys:P.presets[2].keys,keys:P.presets[1].keys};
const preSeats=g=>g.opener?['BB',g.opener]:['SB','BB'];
const calcResults={turn:null,push:null,resteal:null,raises:null};
let calcTask=null,route=0,riverCard=-1,turnSide=0,viewStreet=0,pushHand='A5s';
const labTabs=()=>`<div class="labTabs">${[['solver','Ривер'],['turn','Тёрн и ривер'],['push','Пуш или фолд'],['resteal','Рестил BB'],['raises','3-бет и 4-бет']].map(([id,title])=>`<a href="#${id}" class="${id===page?'active':''}">${title}</a>`).join('')}</div>`;
function lab(){
  const g=active(),isTurn=page==='turn';
  const controls=isTurn?`<p>Игра один на один. Соперник начинает каждую улицу с чека. Вы можете чекнуть или поставить, он отвечает коллом или фолдом.</p>
    <div class="between board"><h3>Борд на тёрне</h3>${btn('Случайный','random','shuffle','flat')}</div>
    ${cardRow(g.board,4,'board')}
    <div class="money">${['ip','oop'].map((k,i)=>`<div><h3>${i?'Соперник · OOP':'Вы · IP'}</h3>${btn(rangeName(g[k]),'range:'+k,'grid','full')}</div>`).join('')}</div>
    <div class="triple">${field('Банк','pot',g.pot)}${field('Тёрн','bet',g.bet)}${field('Ривер','riverBet',g.riverBet)}</div>
    <p>Один размер ставки на каждой улице. Для игры нужны стеки, покрывающие обе ставки. Максимум 25 000 пар рук.</p>`:
    page==='raises'?raiseSetup(g):pushSetupView(g);
  const name='iterations';
  main.innerHTML=top(isTurn?'Тёрн и ривер':page==='raises'?'3-бет и 4-бет':g.opener?'Рестил с BB':'Пуш или фолд',labTabs())+`<div class="layout lab">
    <section><div class="between">${heading(isTurn?'Две улицы':g.opener?'Открытие '+g.opener:'Префлоп · SB против BB','cards')}${modeBar(g)}</div>
    ${controls}${tableRules(g,!isTurn)}${isTurn?'':bountyInputs(g,true)}
    <div class="between actions"><label ${isTurn||page==='raises'||g.solveMode==='both'?'':'hidden'}>Итерации <select name="${name}">${(isTurn?[50,200,500]:[250,1000,5000]).map(n=>`<option ${n===g[name]?'selected':''}>${n}</option>`).join('')}</select></label>
      ${btn('Рассчитать','compute','play','primary')}</div>
    </section><section id="labResult"></section></div><section id="labDetail" hidden></section>`;
  labReport();
}
function cancelCalculation(){
  pushQuiz=null;raiseQuiz=null;calcTask?.terminate();calcTask=null;
}
function invalidateLab(){
  cancelCalculation();
  calcResults[page]=null;if(page==='raises')raiseNode=0;
  if($('#labResult'))labReport();
}
function compute(){
  invalidateLab();
  const source=`const showdowns=${page!=='turn'?JSON.stringify(showdowns):'[]'};const p=(${mathFactory.toString()})(); const run=(${(page==='turn'?solveTurn:page==='raises'?solveRaises:pushChart).toString()});
    onmessage=e=>{try{
      const g=e.data;
      if(${page==='raises'}){
        postMessage({result:run(g,p,x=>postMessage({progress:x}))});return;
      }
      const sizes=g.opener?[...new Set([g.openTo,2,2.5,3])].filter((v,i)=>!i||v<Math.min(g.stacks[0]+1,g.stacks[1]+(g.opener==='SB'?0.5:0))):[null];
      const results=sizes.map((v,i)=>run(v===null?g:{...g,openTo:v},p,x=>postMessage({progress:(i+x)/sizes.length})));
      const result=results[0];
      if(g.opener)result.sizes=results.map((r,i)=>({to:sizes[i],push:r.push,call:r.call,ev:[r.rows,r.bb].map(list=>list.map(x=>x.ev))})).sort((a,b)=>a.to-b.to);
      postMessage({result});
    }catch(error){postMessage({error:error.message})}}`;
  const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
  const worker=calcTask=new Worker(url);
  URL.revokeObjectURL(url);
  worker.onmessage=({data})=>{
    if(calcTask!==worker)return;
    if(data.progress){$('#labProgress').textContent=pct(data.progress,0);return;}
    cancelCalculation();calcResults[page]=data.result||null;
    route=0;viewStreet=0;riverCard=-1;turnSide=0;
    labReport(data.error);
  };
  worker.onerror=()=>{cancelCalculation();labReport('Не удалось запустить расчёт.');};
  worker.postMessage(active());labReport();
}
function labReport(error=''){
  const r=calcResults[page],isTurn=page==='turn';
  if(!$('#labResult'))return;
  $('#labDetail').hidden=true;
  if(!r){
    $('#labResult').innerHTML=`<div class="emptyState">${icon(isTurn?'solver':'grid',55)}<h2>${calcTask?'Расчёт <span id="labProgress">0%</span>':error?'Проверьте сценарий':isTurn?'Как изменится игра на ривере?':'Карта 169 стартовых рук'}</h2><p>${escaped(error)||(isTurn?'Алгоритм CFR+ перебирает все совместимые руки и карты ривера. Посмотрите, как первая ставка меняет обе стратегии.':page==='raises'?'Сравните фолд, колл, повышение и олл-ин. Выберите решение в дереве, чтобы увидеть матрицу рук и EV действий.':page==='resteal'?'Сравните ответный пуш BB и фолд после открытия. В матрице колла доступны только руки открытия. Обычный колл BB и другие 3-беты исключены.':'Рассчитайте пуш SB и колл BB. Для каждого сочетания рук учтены все возможные борды. Другие размеры рейза и лимп не рассматриваются.')}</p>${calcTask?btn('Остановить','cancelLab'):''}</div>`;
    return;
  }
  if(page==='raises'){treeReport(r);return;}
  if(!isTurn){pushReport(r);return;}
  const show=r.routes[route];
  if(riverCard<0||!show.some(l=>l.card===riverCard&&l.ip.reach))riverCard=show.find(l=>l.ip.reach)?.card??-1;
  const line=show.find(l=>l.card===riverCard);
  const bar=(title,x,y)=>`<h3>${title}</h3><div class="split"><i style="width:${(x||0)*100}%"></i></div><div class="between"><b class="good">Ставка ${pct(x)}</b><span>Колл в ответ ${pct(y)}</span></div>`;
  $('#labResult').innerHTML=heading('Стратегия на двух улицах','solver')+`<p>${num(r.total,0)} исходов · ${r.iterations} итераций</p>
    ${bar('Тёрн · '+turnGame.bet+' BB',r.ip.freq,r.oop.freq)}
    <div class="mtt"><h3>Как сыграли тёрн?</h3>${segments(['Чек — чек','Ставка — колл'],route,'route')}
    <h3>Карта ривера</h3><div class="riverDeck">${[0,1,2,3].flatMap(s=>Array.from({length:13},(_,i)=>{
      const c=48-i*4+s,l=show.find(z=>z.card===c);
      return `<button data-act="runout:${c}" class="${c===riverCard?'selected':''}" ${l?.ip.reach?'':'disabled'}>${short(c)}</button>`;
    })).join('')}</div>
    ${line?bar('Ривер · '+turnGame.riverBet+' BB',line.ip.freq,line.oop.freq):'<p>Эта ветка недоступна.</p>'}</div>
    <div class="call neutral"><div><b>Ошибка равновесия ${num(r.gapA+r.gapB,4)}${unit(turnGame)}</b><p>Возможное улучшение стратегии по двум улицам вместе. ${turnGame.mtt||turnGame.rake?'При ICM или рейке сходимость не гарантирована.':'Увеличьте число итераций для уточнения.'}</p></div></div>`;
  const node=viewStreet?line:r,seat=node?.[turnSide?'oop':'ip'];
  $('#labDetail').hidden=false;
  $('#labDetail').innerHTML=`<div class="between">${heading('Частоты комбинаций','grid')}${segments(['Тёрн','Ривер'],viewStreet,'streetView')}${segments(['Вы','Соперник'],turnSide,'turnSide')}</div>
    <p>${turnSide?'Колл против ставки':'Ставка после чека'} на ${viewStreet?'ривере '+(line?short(line.card):''):'тёрне'}. Показаны комбинации, которые могут дойти до этого решения.</p>
    <div class="comboList">${seat?.rows.map(row=>`<div>${handText(row.hand)}<b>${pct(row.freq)}</b></div>`).join('')||'Нет доступных рук'}</div>`;
}
let pushSeat=0,pushQuiz=null;
function pushSetupView(g){
  const [jam,caller]=preSeats(g);
  const intro=g.opener?`<div class="between preHead openerRow"><h3>Кто открылся</h3>${segments(['BTN','SB'],+(g.opener==='SB'),'openSeat')}</div>
    <p>${g.opener==='BTN'?'Баттон открывается, SB сбрасывает.':'Малый блайнд открывается.'} BB выбирает между пушем и фолдом. Укажите банк и стеки после блайндов и анте, до рейза.</p>
    <div class="money">${field('Рейз до','openTo',g.openTo)}
      <div><h3>Открытие ${caller} · ${pct(P.combos(g.openKeys).length/1326)}</h3>
      ${btn(rangeName(g.openKeys),'range:openKeys','grid','full')}</div></div>
    <p>Размер рейза включает уже поставленный блайнд. Обычный колл BB и другие размеры 3-бета исключены.</p>`:
    '<p>Все до SB сбросили карты. Укажите банк с блайндами 0,5 / 1 BB и анте. Стеки — остатки после обязательных взносов.</p>';
  return `${intro}
    <div class="preMode">${segments(['Обе стратегии','Задать колл '+caller,'Задать пуш '+jam],['both','call','push'].indexOf(g.solveMode),'preMode')}</div>
    ${g.solveMode==='both'?`<p>${jam} выбирает пуш или фолд. ${caller} отвечает коллом или фолдом. Частоты действий уточняются на каждой итерации.</p>`:
    `<h3>${g.solveMode==='call'?'Диапазон колла '+caller:'Диапазон пуша '+jam} · ${pct(P.combos(g.keys).length/1326)} до блокеров</h3>
      ${btn(rangeName(g.keys),'range:keys','grid','full')}<p>${g.opener&&g.solveMode==='call'?'В колл войдут только руки, которые есть и в открытии, и в колле.':'Выбранные руки всегда играются активно.'} Для другой стороны рассчитывается лучший ответ.</p>`}
    <div class="prePot">${field(g.opener?'Банк до рейза':'Банк с блайндами','pot',g.pot)}
      <div><h3>Одинаковые стеки до блайндов</h3><div class="row">${[5,10,15,20].map(v=>btn(v+' BB','preDepth:'+v,'','chip')).join('')}</div></div>
    </div>
    ${g.mtt?'':`<div class="money">${field('Остаток '+jam,'s0',g.stacks[0])}${field('Остаток '+caller,'s1',g.stacks[1])}</div>`}`;
}
const preSide=r=>pushSeat?r.bb:r.rows;
const preMoney=v=>v===null?'—':signed(v,3)+unit(active());
function pushReport(r){
  const rows=preSide(r),g=active(),[jam,caller]=preSeats(g);
  const x=rows.find(y=>!y.excluded&&y.key===pushHand)||rows.find(y=>!y.excluded);
  const drills=rows.filter(trainable);
  const sizeReport=r.sizes?`<div class="sizeReport"><h3>Рейз ${caller} · ${x.key} у ${pushSeat?caller:jam}</h3>
    <table><thead><tr><th>До</th><th>Пуш BB</th><th>Колл</th><th>EV ${x.key}</th></tr></thead>
    <tbody>${r.sizes.map(size=>{
      const ev=size.ev[pushSeat][P.matrix.indexOf(x.key)];
      return `<tr class="${size.to===g.openTo?'chosen':''}"><td>${btn(num(size.to,2)+' BB','openSize:'+size.to,'','flat')}</td>
        <td>${pct(size.push)}</td><td>${pct(size.call)}</td><td class="${valueClass(ev)}">${preMoney(ev)}</td></tr>`;
    }).join('')}</tbody></table>
    <p>Частоты по диапазонам после открытия и EV выбранной руки относительно фолда. Нажмите на размер рейза для пересчёта. Диапазон открытия одинаков для всех строк.</p></div>`:'';
  const action=pushSeat?'Колл':'Пуш',seat=pushSeat?caller:jam,locked=pushSeat===r.fixed;
  const box=$('#labResult');
  if(pushQuiz){quizReport(box);return;}
  const fixed=r.fixed>=0;
  box.innerHTML=`<div class="between preHead">${heading('Частоты действий','grid')}${segments(['Пуш '+jam,'Колл '+caller],pushSeat,'preSeat')}</div>
    <div class="preRates">${[['Пуш '+jam,r.push],['Колл на пуш',r.call],['Вскрытие',r.showdown]].map(([label,v])=>`<div>${label}<strong>${pct(v)}</strong></div>`).join('')}</div>
    <div class="matrix pushMap">${rows.map(y=>{
      if(y.excluded)return `<button disabled title="${y.key} · Вне открытия">${y.key}</button>`;
      const width=(100*y.freq).toFixed(3);
      return `<button data-act="inspect:${y.key}" title="${y.key} · ${action} ${pct(y.freq,2)} · EV ${preMoney(y.ev)}" aria-pressed="${y===x}" class="${y===x?'selected':''}" style="--play:${width}%">${y.key}</button>`;
    }).join('')}</div>
    <div class="between pushLegend"><span class="good">● ${action} ${seat}</span><span>${pushSeat&&g.opener?'Серый — вне открытия':'Ширина цвета — частота'}</span><span class="bad">● Фолд</span></div>
    <div class="between preHead"><h2>${handText(x.hero)} ${x.key}</h2><b class="${valueClass(x.ev)}">EV ${preMoney(x.ev)}</b></div>
    <div class="split"><i style="width:${x.freq*100}%"></i></div>
    <div class="between"><span class="good">${action} ${pct(x.freq,2)}</span><span>Фолд ${pct(1-x.freq,2)}</span></div>
    <p>${locked?'Заданный диапазон. ':''}EV действия относительно фолда. ${pushSeat?'Пуш '+jam:'Колл '+caller} с учётом блокеров ${pct(x.call,2)}. Эквити при вскрытии ${pct(x.eq,2)} · Делёж ${pct(x.tie,2)}.</p>
    ${pushSeat?'':`<p>EV при колле ${preMoney(x.netCall)} · При фолде ${caller} ${preMoney(r.uncontested)}. Для безубыточного пуша нужно не менее ${pct(x.needFold)} фолдов ${caller}.</p>`}
    <div class="row preButtons">${locked||!drills.length?'':btn('Тренировка · '+Math.min(10,drills.length),'preQuiz','trainer','primary')}${btn('Обе матрицы CSV','preCsv','download')}</div>`;
  $('#labDetail').hidden=false;
  $('#labDetail').innerHTML=`<div class="between preHead">${heading(fixed?'Ответ на заданный диапазон':'Проверка стратегий','bars')}<span class="badge">${r.iterations?num(r.iterations,0)+' итераций CFR+':'Точный ответ'}</span></div>
    ${g.opener?`<p>В банке после рейза ${num(r.pot,2)} BB. Частоты и прибавки рассчитаны для раздач с открытием ${caller}.</p>`:''}
    <p>Риск ${jam} ${num(r.risk,2)} BB · Доплата ${caller} ${num(r.owed,2)} BB. Для каждой совместимой пары карт учтены все 1 712 304 борда. ${g.opener?'Без колла BB и других 3-бетов.':'Лимпы и промежуточные рейзы исключены.'}</p>
    <div class="preGap">${r.gains.map((gain,i)=>`<div>${r.fixed===i?'При снятии фиксации':'Возможная прибавка'} ${i?caller:jam}<b>${num(gain,6)}${unit(g)}</b></div>`).join('')}</div>
    <p>${fixed?'Для фиксированной стороны показана выгода от перехода к лучшему ответу.':'Сумма возможных улучшений за раздачу (NashConv) · '+num(r.gains[0]+r.gains[1],6)+unit(g)+'. Стратегия приближённая. '+(g.mtt||g.rake?'При ICM, баунти или рейке сходимость не гарантирована.':'Увеличьте число итераций и сравните результаты.')}</p>
    ${sizeReport}${g.opener?btn('Перенести в 3-бет и 4-бет','expandTree','solver') : ''} ${btn('Сохранить '+seat+' от 50%','keepPush','save')}<p>В библиотеку попадут группы с частотой от 50%. Точные частоты обоих игроков сохраняются в CSV.</p>`;
}
const trainable=x=>x.ev!=null&&Math.abs(x.ev)>1e-6;
function quizReport(box){
  const g=active(),[jam,caller]=preSeats(g);
  const q=pushQuiz,x=q.cards[q.index],action=pushSeat?'Колл':'Пуш';
  box.innerHTML=`<div class="between preHead">${heading('Тренировка · '+(pushSeat?caller:jam),'trainer')}${btn('К матрице','preBack','undo','flat')}</div>
    ${x?`<p>Рука ${q.index+1} из ${q.cards.length} · ${pushSeat?jam+' пошёл олл-ин. Вы на '+caller+'.':g.opener?caller+' открылся до '+num(g.openTo,2)+' BB. Вы на BB.':'Все до вас сбросили. Вы на малом блайнде.'}</p>
      ${cardRow(x.hero,2)}<h3>${x.key} · Какое действие даёт больше EV?</h3>
      ${q.answer==null?`<div class="row">${btn('Фолд','preAnswer:0','','full')}${btn(action,'preAnswer:1','','primary full')}</div>`:
      `<div class="call ${q.answer?'':'negative'}"><div><b>${q.answer?'Верно':'Стоит повторить'} · EV ${preMoney(x.ev)}</b>
        <p>${action} ${pct(x.freq,2)} · Эквити ${pct(x.eq,2)}. Сравнение с фолдом против стратегии второго игрока.</p></div></div>
        ${btn(q.index===q.cards.length-1?'Итоги':'Дальше','preNext','next','primary')}`}`:
      `<h2>Верно · ${q.score} из ${q.index}</h2><p>Упущенное EV за упражнения ${num(q.cost,3)}${unit(active())}. Руки выбраны для обучения без взвешивания по частоте раздачи.</p>
        ${btn('Повторить','preQuiz','trainer','primary')}`}`;
}
function preAction(key,v){
  const r=calcResults[page],g=active(),[jam,caller]=preSeats(g);
  switch(key){
    case 'openSeat':{
      const next=+v?'SB':'BTN';
      if(next!==g.opener)g.stacks[1]=+(g.stacks[1]+(+v?-.5:.5)).toFixed(10);
      g.opener=next;pushSeat=0;invalidateLab();lab();return;
    }
    case 'openSize':g.openTo=+v;invalidateLab();lab();compute();return;
    case 'preMode':
      g.solveMode=['both','call','push'][+v];pushSeat=+v===2?1:0;
      invalidateLab();lab();return;
    case 'preDepth':
      g.stacks[0]=+v-(g.opener?1:0.5);g.stacks[1]=+v-(g.opener?g.opener==='SB'?0.5:0:1);g.pot=1.5;invalidateLab();lab();return;
    case 'preSeat':pushSeat=+v;break;
    case 'preCsv':{
      const lines=['position,hand,frequency,ev_vs_fold,opponent_action_probability,equity_at_showdown,tie,unit,fixed'+(g.opener?',open_to,action':'')];
      [r.rows,r.bb].forEach((rows,i)=>rows.filter(x=>!x.excluded).forEach(x=>lines.push([i?caller:jam,x.key,x.freq,x.ev,x.call,x.eq,x.tie,g.mtt?'USD':'BB',+(i===r.fixed),...(g.opener?[g.openTo,i?'call':'shove']:[])].join(','))));
      downloadCsv(g.opener?'RiverLab-resteal.csv':'RiverLab-preflop.csv',lines.join('\n'));return;
    }
    case 'keepPush':{
      const keys=preSide(r).filter(x=>x.freq>=.5).map(x=>x.key);
      addRange(keys,pushSeat?caller:jam,(pushSeat?'Колл':'Пуш')+' ≥50% · '+(g.mtt?g.pko?'PKO':'ICM':'Кэш')+' · '+(g.opener?caller+' '+num(g.openTo,2)+' → ':'')+num(r.risk,2)+' BB');return;
    }
    case 'preQuiz':{
      const pool=preSide(r).filter(trainable);
      const cards=[];
      while(cards.length<10&&pool.length)cards.push(pool.splice(Math.floor(Math.random()*pool.length),1)[0]);
      pushQuiz={cards,index:0,cost:0,answer:null,score:0};break;
    }
    case 'preAnswer':{
      const q=pushQuiz;if(!q||q.answer!=null)return;
      const ev=q.cards[q.index].ev;
      q.answer=!!+v===(ev>0);
      if(q.answer)q.score++;else q.cost+=Math.abs(ev);
      break;
    }
    case 'preNext':pushQuiz.index++;pushQuiz.answer=null;break;
    case 'preBack':pushQuiz=null;break;
  }
  labReport();
}
function labAction(key,v){
  switch(key){
    case 'compute':compute();return;
    case 'cancelLab':invalidateLab();return;
    case 'route':route=+v;viewStreet=1;break;
    case 'streetView':viewStreet=+v;break;
    case 'turnSide':turnSide=+v;break;
    case 'runout':riverCard=+v;viewStreet=1;break;
    case 'inspect':pushHand=v;break;
  }
  labReport();
}
