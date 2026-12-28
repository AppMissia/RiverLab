// Review-only dialog. Changing a selection never modifies the saved hand until confirmed.
async function scanPhoto(cards,apply){
  const viewer=$('#photoViewer'),img=$('.flowImage img');
  try{await img.decode();}catch{return notify('Не удалось открыть снимок.');}
  if(!img.isConnected||viewer.open)return;
  const reader=makeReader(img),key='riverlab-layout-v1';
  const fields=['Рука 1','Рука 2','Флоп 1','Флоп 2','Флоп 3','Тёрн','Ривер','Банк','Ставка'];
  const icons='♠♥♦♣';
  const codes=P.deck.slice().reverse().map(c=>`<option value="${c}">${rank(c)}${icons[c&3]}</option>`).join('');
  let active=0,rects=[],start=null;
  viewer.innerHTML=`<div class="between"><h2>Распознавание снимка</h2><button id="exitScan" class="flat">Закрыть ×</button></div>
    <div class="scanLayout"><div>
      <div class="between scanBar"><button id="findCards">Найти карты</button><button id="recallBoxes">Применить шаблон</button><button id="storeBoxes">Запомнить зоны</button></div>
      <div id="scanFrame"><div id="scanSurface"><img src="${img.src}" draggable="false" alt="Области для распознавания"><div id="scanZones"></div></div></div>
      <div class="between scanBar"><b id="scanTarget"></b><button id="scanZoom">Увеличить</button><button id="eraseBox" class="flat">Убрать зону</button></div>
      <p>Выберите поле и обведите мышью номинал вместе с мастью на однотонном фоне. Для сумм выделите только цифры с десятичным разделителем, без пробелов и обозначения валюты.</p>
      <div id="scanStatus" role="status"></div>
    </div><div>
      <div class="between"><b>Проверьте данные</b><select id="scanStreet" aria-label="Улица">${[0,3,4,5].map(n=>`<option value="${n+2}">${street(n)}</option>`).join('')}</select></div>
      <div id="scanRows">${fields.map((label,i)=>`<div class="scanRow"><button data-zone="${i}"><span>${i+1}</span>${label}</button>
        ${i<7?`<select aria-label="${label}"> <option value="">—</option>${codes}</select>`:`<input type="text" inputmode="decimal" placeholder="—" aria-label="${label}">`}
      </div>`).join('')}</div>
      <label class="between">Размер 1 BB<input id="scanBlind" inputmode="decimal" value="1"></label>
      <label class="scanOption"><input type="checkbox" id="scanGross"> Банк уже включает ставку</label>
      <p id="scanSummary"></p><button id="useScan" class="primary full">Подтвердить данные</button>
      <p>Пустые суммы можно заполнить позже. Если суммы уже в BB, оставьте размер 1.</p>
    </div></div>`;
  viewer.showModal();
  const surface=$('#scanSurface'),side=$('#scanStreet'),info=$('#scanStatus');
  const rows=[...viewer.querySelectorAll('.scanRow')],inputs=rows.map(r=>r.lastElementChild);
  const count=()=>+side.value;
  const ids=()=>fields.map((_,i)=>i).filter(i=>i<count()||i>=7);
  const visible=i=>i<count()||i>=7;
  const blind=$('#scanBlind'),gross=$('#scanGross');
  const note=s=>info.textContent=s;
  const number=s=>/^\d+(?:[.,]\d+)?$/.test(s.trim())?Number(s.replace(',','.')):NaN;
  const setStreet=n=>side.value=String(n<=2?2:Math.max(5,n));
  setStreet(cards.length);
  cards.forEach((c,i)=>inputs[i].value=String(c));
  function check(){
    const hand=inputs.slice(0,count()).map(el=>el.value===''?null:+el.value);
    const chosen=hand.filter(c=>c!=null);
    const duplicate=new Set(chosen).size!==chosen.length;
    const needsCards=chosen.length>0||rects.slice(0,count()).some(Boolean);
    const pot=inputs[7].value,bet=inputs[8].value,bb=number(blind.value);
    const amounts={};
    if(pot)amounts.pot=(number(pot)-(gross.checked?number(bet):0))/bb;
    if(bet)amounts.bet=number(bet)/bb;
    const error=duplicate?'Карты повторяются.':needsCards&&chosen.length!==count()?'Укажите недостающие карты или смените улицу.':
      !chosen.length&&!pot&&!bet?'Выделите карту или сумму.':
      (pot||bet)&&(!(bb>0)||!Object.values(amounts).every(n=>n>0&&n<=1e6))?'Проверьте суммы и размер блайнда.':'';
    $('#scanSummary').textContent=error||[pot&&'Банк до ставки '+num(amounts.pot,3)+' BB',bet&&'Ставка '+num(amounts.bet,3)+' BB'].filter(Boolean).join(' · ')||'Суммы останутся без изменений.';
    $('#useScan').disabled=!!error;
    return error?null:{chosen,amounts};
  }
  function highlight(i,rect){
    const [x,y,w,h]=rect;
    return `<span class="${i===active?'focus':''}" style="left:${100*x}%;top:${100*y}%;width:${100*w}%;height:${100*h}%"><b>${i+1}</b></span>`;
  }
  function paint(temp){
    $('#scanZones').innerHTML=ids().map(i=>{
      const rect=i===active&&temp?temp:rects[i];
      return rect?highlight(i,rect):'';
    }).join('');
  }
  function refresh(){
    if(!visible(active))active=7;
    rows.forEach((row,i)=>{
      row.hidden=!visible(i);
      row.firstElementChild.setAttribute('aria-pressed',String(i===active));
      row.classList.toggle('unclear',!!rects[i]&&!inputs[i].value);
    });
    $('#scanTarget').textContent='Обведите поле «'+fields[active]+'»';
    $('#eraseBox').disabled=!rects[active];
    $('#storeBoxes').disabled=!ids().some(i=>rects[i]);
    paint();check();
  }
  function read(i){
    const value=reader.read(rects[i],i>=7);
    inputs[i].value=value==null?'':String(value);
    return value!=null;
  }
  function process(zones,n,cardsOnly=false){
    rects=zones;setStreet(n);
    let ok=0,total=0;
    inputs.forEach((el,i)=>{
      if(cardsOnly&&i>=7)return;
      el.value='';
      if(rects[i]&&visible(i)){total++;ok+=+read(i);}
    });
    active=ids().find(i=>!inputs[i].value)??0;
    note('Распознано '+ok+' из '+total+' зон. Сверьте каждое поле со снимком.');
    refresh();
  }
  function detect(){
    const zones=reader.detect();
    if(zones.length){
      const n=zones.length;
      zones[7]=rects[7];zones[8]=rects[8];
      process(zones,n,true);
    }
    else note('Не удалось найти отдельные светлые карты. Выберите улицу и обведите нужные области.');
  }
  function layout(){
    try{
      const v=JSON.parse(localStorage.getItem(key));
      if([2,5,6,7].includes(v?.count)&&Array.isArray(v.zones)&&v.zones.length===9&&v.zones.every(r=>r===null||
        Array.isArray(r)&&r.length===4&&r.every(x=>Number.isFinite(x)&&x>=0&&x<=1)&&r[2]>0&&r[3]>0&&r[0]+r[2]<=1.00001&&r[1]+r[3]<=1.00001))return v;
    }catch{}
    return null;
  }
  $('#storeBoxes').onclick=()=>{
    try{
      const zones=fields.map((_,i)=>visible(i)&&rects[i]||null);
      localStorage.setItem(key,JSON.stringify({count:count(),zones}));
      $('#recallBoxes').disabled=false;
      note('Зоны сохранены на устройстве без сумм и изображений. Используйте такое же расположение стола.');
    }catch{note('Не удалось сохранить шаблон.');}
  };
  $('#recallBoxes').disabled=!layout();
  $('#recallBoxes').onclick=()=>{
    const v=layout();
    if(v)process(v.zones,v.count);
  };
  $('#findCards').onclick=detect;
  $('#eraseBox').onclick=()=>{rects[active]=null;inputs[active].value='';refresh();};
  $('#exitScan').onclick=()=>viewer.close();
  $('#scanZoom').onclick=e=>e.target.textContent=surface.classList.toggle('large')?'Вписать':'Увеличить';
  rows.forEach((row,i)=>row.firstElementChild.onclick=()=>{active=i;refresh();});
  for(const el of [...inputs,side,blind,gross])el.oninput=refresh;
  function point(e){
    const r=surface.getBoundingClientRect(),limit=x=>Math.max(0,Math.min(x,1));
    return [limit((e.clientX-r.left)/r.width),limit((e.clientY-r.top)/r.height)];
  }
  function selection(e){
    const [x,y]=point(e),[a,b]=start;
    return [Math.min(a,x),Math.min(b,y),Math.abs(x-a),Math.abs(y-b)];
  }
  surface.onpointerdown=e=>{
    if(e.button!==0||!e.isPrimary)return;
    surface.setPointerCapture(e.pointerId);start=point(e);
  };
  surface.onpointermove=e=>{if(start&&e.isPrimary)paint(selection(e));};
  surface.onpointercancel=()=>{start=null;paint();};
  surface.onpointerup=e=>{
    if(!start||!e.isPrimary)return;
    const r=selection(e);start=null;
    if(r[2]*img.naturalWidth<4||r[3]*img.naturalHeight<8){paint();note('Выделите область покрупнее.');return;}
    rects[active]=r;
    const ok=read(active);
    note(fields[active]+(ok?' · проверьте значение.':' · символы неясны. Обведите точнее или введите вручную.'));
    if(ok)active=ids().find(i=>i>active)??active;
    refresh();
  };
  $('#useScan').onclick=async()=>{
    const result=check();
    if(!result)return;
    $('#useScan').disabled=true;
    if(await apply(result)){if(surface.isConnected)viewer.close();}
    else refresh();
  };
  viewer.addEventListener('close',()=>{if(!viewer.open)viewer.replaceChildren();},{once:true});
  refresh();
  if(!cards.length)detect();
}
