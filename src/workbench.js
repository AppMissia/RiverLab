const turnGame={board:P.parse('Qh9s4h2c'),pot:12,bet:6,riverBet:9,mtt:false,stacks:[20,32,8],prizes:[500,300,200],
  ip:P.presets[0].keys,oop:P.presets[1].keys,iterations:200};
const pushGame={board:[],pot:1.5,mtt:true,stacks:[9.5,16,6],prizes:[500,300,200],keys:P.presets[2].keys,samples:6000};
const calcResults={turn:null,push:null};
let calcTask=null,route=0,riverCard=-1,turnSide=0,viewStreet=0,pushHand='A5s';
const labTabs=()=>`<div class="labTabs">${[['solver','Ривер'],['turn','Тёрн и ривер'],['push','Пуш или фолд']].map(([id,title])=>`<a href="#${id}" class="${id===page?'active':''}">${title}</a>`).join('')}</div>`;
function lab(){
  const g=active(),isTurn=page==='turn';
  const controls=isTurn?`<p>Игра один на один. Соперник начинает каждую улицу с чека. Вы можете чекнуть или поставить, он отвечает коллом или фолдом.</p>
    <div class="between board"><h3>Борд на тёрне</h3>${btn('Случайный','random','shuffle','flat')}</div>
    ${cardRow(g.board,4,'board')}
    <div class="money">${['ip','oop'].map((k,i)=>`<div><h3>${i?'Соперник · OOP':'Вы · IP'}</h3>${btn(rangeName(g[k]),'range:'+k,'grid','full')}</div>`).join('')}</div>
    <div class="triple">${field('Банк','pot',g.pot)}${field('Тёрн','bet',g.bet)}${field('Ривер','riverBet',g.riverBet)}</div>
    <p>Один размер ставки на каждой улице. Для игры нужны стеки, покрывающие обе ставки. Максимум 25 000 пар рук.</p>`:
    `<p>Все до вас сбросили карты. Вы на малом блайнде (SB), за вами один игрок на большом (BB). Введите остатки стеков после блайндов и анте.</p>
    <h3>С чем BB ответит на пуш?</h3>${btn(rangeName(g.keys),'range:keys','grid','full')}
    <div class="money">${field('Банк с блайндами','pot',g.pot)}<div><h3>Диапазон колла</h3><b>${pct(P.combos(g.keys).length/1326)} до блокеров</b></div></div>
    ${g.mtt?'':`<div class="money">${field('Остаток SB','s0',g.stacks[0])}${field('Остаток BB','s1',g.stacks[1])}</div>`}`;
  const name=isTurn?'iterations':'samples';
  main.innerHTML=top(isTurn?'Тёрн и ривер':'Пуш или фолд',labTabs())+`<div class="layout lab">
    <section><div class="between">${heading(isTurn?'Две улицы':'Префлоп · SB против BB','cards')}${modeBar(g)}</div>
    ${controls}${tableRules(g)}
    <div class="between actions"><label>${isTurn?'Итерации':'Симуляций на группу'}<select name="${name}">${(isTurn?[50,200,500]:[2000,6000,30000]).map(n=>`<option ${n===g[name]?'selected':''}>${n}</option>`).join('')}</select></label>
      ${btn('Рассчитать','compute','play','primary')}</div>
    </section><section id="labResult"></section></div><section id="labDetail" hidden></section>`;
  labReport();
}
function cancelCalculation(){
  calcTask?.terminate();calcTask=null;
}
function invalidateLab(){
  cancelCalculation();
  calcResults[page]=null;
  if($('#labResult'))labReport();
}
function compute(){
  invalidateLab();
  const source=`const p=(${mathFactory.toString()})(); const run=(${(page==='turn'?solveTurn:pushChart).toString()});
    onmessage=e=>{try{postMessage({result:run(e.data,p,progress=>postMessage({progress}))})}catch(error){postMessage({error:error.message})}}`;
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
    $('#labResult').innerHTML=`<div class="emptyState">${icon(isTurn?'solver':'grid',55)}<h2>${calcTask?'Расчёт <span id="labProgress">0%</span>':error?'Проверьте сценарий':isTurn?'Как изменится игра на ривере?':'Карта 169 стартовых рук'}</h2><p>${escaped(error)||(isTurn?'Алгоритм CFR+ перебирает все совместимые руки и карты ривера. Посмотрите, как первая ставка меняет обе стратегии.':'Модель сравнит пуш с фолдом против заданного диапазона колла. Другие размеры рейза и лимп не рассматриваются.')}</p>${calcTask?btn('Остановить','cancelLab'):''}</div>`;
    return;
  }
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
function pushReport(r){
  const x=r.rows.find(y=>y.key===pushHand),g=pushGame,suffix=unit(g);
  const positive=r.rows.filter(y=>y.ev>y.margin).map(y=>y.key);
  const unclear=r.rows.filter(y=>Math.abs(y.ev)<=y.margin).length;
  $('#labResult').innerHTML=heading('EV пуша против фолда','grid')+`<p>Риск сверх малого блайнда ${num(r.risk,2)} BB. Сопернику нужно добавить ${num(r.owed,2)} BB.</p>
    <div class="matrix pushMap">${r.rows.map(y=>`<button data-act="inspect:${y.key}" title="${signed(y.ev)}${suffix}" class="${Math.abs(y.ev)<=y.margin?'unsure':y.ev>0?'on':'off'} ${y===x?'selected':''}">${y.key}</button>`).join('')}</div>
    <div class="between pushLegend"><span class="good">Пуш · ${positive.length}</span><span>Пограничные · ${unclear}</span><span class="bad">Фолд · ${169-positive.length-unclear}</span></div>
    <div class="between"><h2>${handText(x.hero)} ${x.key}</h2><strong class="${valueClass(x.ev)}">${signed(x.ev)}${suffix}</strong></div>
    <p><b>${Math.abs(x.ev)<=x.margin?'Пограничная рука':x.ev>0?'Пуш':'Фолд'}</b> · Фолд BB ${pct(1-x.call)} · Эквити при колле ${pct(x.eq)}<br>Минимальная частота фолда BB ${pct(x.needFold)}<br>EV при колле ${x.netCall===null?'—':signed(x.netCall)+suffix} · При фолде BB ${signed(r.uncontested)}${suffix}</p>
    <p>${num(r.samples,0)} симуляций на группу. Примерная погрешность для ${x.key} ±${num(x.margin,3)}${suffix} при 95% доверии. Граница означает, что интервал включает ноль. Выбранный диапазон BB считается фиксированным.</p>
    ${positive.length?btn('Сохранить плюсовые руки','keepPush','save'):''}`;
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
    case 'keepPush':{
      const keys=calcResults.push.rows.filter(x=>x.ev>x.margin).map(x=>x.key);
      addRange(keys,'SB','Пуш · '+(pushGame.mtt?'ICM':'Кэш')+' · риск '+num(calcResults.push.risk,2)+' BB');return;
    }
  }
  labReport();
}
