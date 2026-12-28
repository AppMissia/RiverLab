const Ledger=ledgerFactory();
let entries=[],bookType=0,currency='USD',bookPage=0,bookDraft=null,bookRoom='',pendingPage=0;
try{entries=JSON.parse(localStorage.getItem('riverlab-ledger')||'[]');}catch{}
const moneyDay=date=>date.split('-').reverse().join('.');
const bookOptions=(values,selected)=>values.map(x=>`<option ${x===selected?'selected':''} value="${escaped(x)}">${escaped(x||'Все румы')}</option>`).join('');
function ledgerRows(){
  return Ledger.combine(played,entries).rows.filter(r=>r.currency===currency&&+r.mtt===bookType&&(!bookRoom||bookRoom===r.room));
}
function bank(){
  const {rows,pending}=Ledger.combine(played,entries);
  if(pendingPage*8>=pending.length)pendingPage=0;
  const rooms=[...new Set(rows.map(x=>x.room))];
  if(!rooms.includes(bookRoom))bookRoom='';
  const data=ledgerRows(),s=Ledger.stats(data);
  if(bookPage*20>=data.length)bookPage=0;
  const numbers=bookType?
    [['Турниров',s.n],['Результат',signed(s.net),valueClass(s.net)],['Вложено',num(s.cost,2)],['ROI',pct(s.roi)],['ITM',pct(s.itm)],['Просадка',num(s.drawdown,2)]]:
    [['Записей',s.n],['Результат',signed(s.net),valueClass(s.net)],['В среднем',signed(s.avg)],['В плюсе',s.wins],['В минусе',data.filter(r=>r.net<0).length],['Просадка',num(s.drawdown,2)]];
  main.innerHTML=top('Банкролл',btn('Дисперсия','riskBook','trend')+btn('Как считать','bookHelp','help','flat')+btn('Добавить','bookAdd','plus','primary'))+`
    <div class="between filters">${segments(['Кэш','Турниры'],bookType,'bookType')}
    <div class="row"><select name="bookRoom" aria-label="Покер-рум">${bookOptions(['',...rooms],bookRoom)}</select>
    <select name="currency" aria-label="Валюта">${bookOptions(Ledger.currencies,currency)}</select></div></div>
    ${bookType&&pending.length?`<section class="pending"><div class="between">${heading('Без результата · '+pending.length,'history')}
      <div class="row">${pendingPage?btn('Назад','pendingPage:'+(pendingPage-1),'','flat'):''}${pending.length>(pendingPage+1)*8?btn('Далее','pendingPage:'+(pendingPage+1),'next','flat'):''}</div></div>
      <p>Турниры из импорта PokerStars по всем валютам. Подтвердите затраты и выплаты, чтобы включить турнир в отчёт.</p>
      ${pending.slice(pendingPage*8,pendingPage*8+8).map(r=>`<div class="between bookline"><span>${moneyDay(r.date)} · № ${r.id.slice(1)} · ${r.cost==null?'Вход не указан':num(r.cost,2)+' '+r.currency}</span>${btn('Внести итог','bookEdit:'+r.id,'plus','chip')}</div>`).join('')}
    </section>`:''}
    <section class="performance"><div class="between">${heading('Накопленный результат · '+currency,'trend')}${data.length?btn('Скачать CSV','bookCsv','download','flat'):''}</div>
    ${s.n?`<div class="numbers">${numbers.map(([name,v,cls])=>`<div>${name}<b class="${cls||''}">${v}</b></div>`).join('')}</div>
    ${curveView(s,bookType?'турниров':'записей')}`:`<p>В выбранной валюте ещё нет записей. Добавьте результат вручную или импортируйте историю PokerStars.</p>${btn('Перейти к импорту','toStats','upload')}`}
    <p>${bookType?'ROI учитывает призы и баунти. Для ITM учитывается только основная призовая выплата.':'Кэш PokerStars группируется по дню, валюте и большому блайнду. Не вносите те же руки вручную.'} Денежные суммы указаны в ${currency}.</p></section>
    ${!s.n?'':`<section><div class="between">${heading(bookType?'Турниры':'Результаты кэша','bank')}
    <div class="row">${bookPage?btn('Назад','bookPage:'+(bookPage-1),'','flat'):''}${s.n>(bookPage+1)*20?btn('Далее','bookPage:'+(bookPage+1),'next','flat'):''}</div></div>
    ${data.slice().reverse().slice(bookPage*20,bookPage*20+20).map(r=>`<div class="bookline between">
      <span>${moneyDay(r.date)} · ${escaped(r.room)}${r.id.startsWith('t')?' № '+r.id.slice(1):''}<br>
      ${r.mtt?`Затраты ${num(r.cost,2)} · Приз ${num(r.prize,2)} · Баунти ${num(r.bonus,2)}`:r.id.startsWith('c')?`BB ${r.bb} · Рук ${r.count}`:'Ручная запись'}</span>
      <div class="row"><b class="${valueClass(r.net)}">${signed(r.net)}</b>${r.id.startsWith('c')?'':btn('Изменить','bookEdit:'+r.id,'','flat')}</div>
    </div>`).join('')}</section>`}`;
  if(s.n)connectCurve(data,s,currency);
}
function editBook(id){
  const existing=entries.find(x=>x.id===id);
  const imported=Ledger.combine(played,entries).pending.find(x=>x.id===id);
  const now=new Date();
  const row=existing||imported||{id:'m'+Date.now(),date:Ledger.day(+now-now.getTimezoneOffset()*60000),
    currency,room:bookRoom||'PokerStars',mtt:!!bookType};
  bookDraft=row;
  const cur=row.currency||currency;
  showDialog(row.mtt?'Результат турнира':'Результат кэш-сессии',`<form id="bookForm">
    <div class="money"><label>Дата<input type="date" name="date" value="${row.date}" required></label>
    <label>Валюта<select name="cur">${bookOptions(Ledger.currencies,cur)}</select></label></div>
    <label>Рум<input type="text" name="room" maxlength="40" value="${escaped(row.room)}" required></label>
    ${row.mtt?`<p>Укажите общую сумму всех входов, повторных входов и комиссий. Основной приз и баунти вносите отдельно.</p>
    ${field('Затраты','cost',row.cost??'','')}${field('Основной приз','prize',row.prize??'','')}${field('Баунти','bonus',row.bonus??0,'')}`:
      `<p>Чистый результат с учётом рейка. Убыток укажите со знаком минус.</p><label>Результат<input type="number" name="net" step="any" value="${row.net??''}" required></label>`}
    <p id="moneyError" role="alert"></p>
    <div class="between"><button type="submit" class="primary">Сохранить итог</button>${existing?'<button type="button" class="flat" data-act="bookDelete">Удалить</button>':''}</div>
    </form>`);
  $('#bookForm').onsubmit=e=>{
    e.preventDefault();
    const f=Object.fromEntries(new FormData(e.target));
    try{
      const entry=Ledger.clean({id:row.id,mtt:row.mtt,date:f.date,room:f.room.trim(),currency:f.cur,
        ...(row.mtt?{cost:f.cost,prize:f.prize,bonus:f.bonus}:{net:f.net})});
      saveEntries([...entries.filter(x=>x.id!==entry.id),entry],entry.currency);
    }catch(error){$('#moneyError').textContent=error.message;}
  };
}
function saveEntries(items,cur){
  try{localStorage.setItem('riverlab-ledger',JSON.stringify(items));}
  catch{showDialog('Запись не сохранена','<p>Проверьте доступ к локальному хранилищу и свободное место.</p>');return;}
  entries=items;currency=cur;bookPage=0;pendingPage=0;bookRoom='';modal.close();bank();
}
function bookAction(key,v){
  switch(key){
    case 'bookType':bookType=+v;pendingPage=0;bookPage=0;bank();break;
    case 'bookPage':bookPage=+v;bank();break;
    case 'pendingPage':pendingPage=+v;bank();break;
    case 'bookAdd':case 'bookEdit':editBook(v);break;
    case 'bookDelete':showDialog('Удалить запись?',`<p>${moneyDay(bookDraft.date)} · ${escaped(bookDraft.room)} · ${signed(bookDraft.net)} ${bookDraft.currency}</p>${btn('Удалить итог','bookConfirm','trash')}`);break;
    case 'bookConfirm':saveEntries(entries.filter(x=>x.id!==bookDraft.id),currency);break;
    case 'bookCsv':{
      const rows=ledgerRows().map(r=>[r.date,'"'+r.room.replaceAll('"','""')+'"',r.currency,r.mtt?'MTT':'cash',r.cost??'',r.prize??'',r.bonus??'',r.net].join(','));
      downloadCsv('RiverLab-results.csv','date,room,currency,mode,cost,prize,bounty,net\n'+rows.join('\n'));break;
    }
    case 'bookHelp':showDialog('Учёт результатов',`<p>На графике показан накопленный результат игры с нуля. Пополнения и выводы денег сюда не входят. У каждой валюты отдельный отчёт.</p>
      <p>Кэш из новых импортов со стандартным кодом валюты учитывается автоматически. В других румах можно внести итог сессии вручную.</p>
      <p>Для турниров подтвердите стоимость входа с комиссиями, повторными входами и призовыми. Результат равен призу и баунти за вычетом всех затрат. ROI — суммарный результат, делённый на затраты. ITM — доля турниров с основным призом. Результаты турниров без денежной записи не учитываются.</p>
      <p>Просадка — наибольшее падение результата от предыдущего максимума. Внутри одного дня порядок зависит от последовательности записей. Экспорт CSV охватывает выбранные формат, рум и валюту.</p>`);break;
  }
}

// An anonymized hand timeline. Street transitions reveal only cards dealt so far.
let replayHand=null,frame=0;
function handMovie(id){
  replayHand=played.find(h=>h.id===id);frame=0;
  showDialog('Повтор раздачи',`<div id="player"></div>
    <input type="range" name="frame" aria-label="Действие в раздаче" min="0" max="${replayHand.events.length-1}" value="0">
    <div class="between"><div class="row">${btn('Назад','step:-1') }${btn('Далее','step:1','next')}</div>
    ${replayHand.spot?btn('Разобрать','replay:'+id,'analysis','primary'):''}</div>`,'wide');
  showFrame();
}
function showFrame(){
  const h=replayHand,[streetIndex]=h.events[frame];
  const labels={'small blind':'малый блайнд','big blind':'большой блайнд','the ante':'анте',raises:'рейз до',calls:'колл',bets:'ставка',folds:'фолд',checks:'чек',collect:'получает',refund:'возврат'};
  const end=frame===h.events.length-1;
  $('#player').innerHTML=`<div class="between"><h3>${h.pos} · ${handText(h.hero)}</h3><span>${street(streetIndex)} · ${frame+1} / ${h.events.length}</span></div>
    ${cardRow(h.board.slice(0,streetIndex),5)}
    <div class="steps">${h.events.slice(Math.max(0,frame-4),frame+1).map(([n,seat,move,val,pot])=>`<div class="between"><span>${move==='board'?street(n):`${seat?h.rivals?.[seat]?opponentName(h.rivals[seat]):'Место '+seat:'Вы'} · ${labels[move]} ${val?num(val,2)+' BB':''}`}</span><b>${move==='collect'?'':num(pot,2)+' BB'}</b></div>`).join('')}</div>
    <p>${end?'Ваш результат '+signed(h.net)+' BB':'Справа указан банк после действия, до вычета рейка.'}</p>`;
  $('input[name=frame]').value=frame;
  $('[data-act="step:-1"]').disabled=frame===0;
  $('[data-act="step:1"]').disabled=end;
}
