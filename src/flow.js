// Flow is also shipped as an independent notebook. No solver, hand history
// parser, capture APIs or integration with a game client are needed here.
function createFlow({open,edit}={}){
  const one=s=>document.querySelector(s);
  const root=one('main'),viewer=one('#photoViewer');
  const symbol=(name,size=19)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${{
    picture:'M3 6Q3 4 5 4H19Q21 4 21 6V18Q21 20 19 20H5Q3 20 3 18ZM3 17L9 11L14 16L17 13L21 17M14 9a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0-2.6 0',
    zoom:'M4 10V4H10M14 4H20V10M20 14V20H14M10 20H4V14',plus:'M12 4V20M4 12H20',
    trash:'M4 6H20M6 6L7 21H17L18 6M9 6V3H15V6M10 10V17M14 10V17',
    save:'M12 3V16M6 10L12 16L18 10M3 17V21H21V17',close:'M5 5L19 19M5 19L19 5',
    pin:'M15 3L21 9M16 4L8 10H4L14 20V16L20 8M9 15L3 21'
  }[name]}"/></svg>`;
  const date=t=>new Date(t).toLocaleString('ru-RU',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit',second:'2-digit'});
  const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  let db,selected,version=0,urls=[],timer,pinned=false,active=false;
  const changes=typeof BroadcastChannel==='function'?new BroadcastChannel('riverlab-flow'):null;
  const input=document.createElement('input');
  input.type='file';input.hidden=true;input.multiple=true;input.id='flowFiles';input.accept='image/png,image/jpeg,image/webp';
  document.body.append(input);
  function status(msg,bad=false){
    const box=one('#toast');
    box.textContent=msg;box.className=bad?'shown failed':'shown';
    clearTimeout(timer);timer=setTimeout(()=>box.className='',bad?6500:2600);
  }
  async function database(){
    if(db)return db;
    db=await new Promise((resolve,reject)=>{
      const req=indexedDB.open('riverlab-flow',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('shots',{keyPath:'id',autoIncrement:true});
      req.onerror=()=>reject(req.error);
      req.onsuccess=()=>resolve(req.result);
    });
    db.onversionchange=()=>{db.close();db=null;};
    return db;
  }
  async function transaction(mode,work){
    const base=await database();
    return new Promise((resolve,reject)=>{
      const tx=base.transaction('shots',mode),store=tx.objectStore('shots');
      const result=work(store);
      tx.oncomplete=()=>resolve(result.result);
      tx.onabort=()=>reject(tx.error);
    });
  }
  function error(){
    status('Не удалось открыть или сохранить снимки. Проверьте свободное место и разрешения хранилища.',true);
  }
  async function update(id,values){
    try{
      const row=await transaction('readwrite',s=>{
        const req=s.get(id);
        req.onsuccess=()=>{if(req.result)s.put({...req.result,...values});};
        return req;
      });
      if(!row){status('Снимок удалён в другом окне.',true);return false;}
      changes?.postMessage(id);
      return true;
    }catch{error();return false;}
  }
  function release(){
    version++;active=false;
    urls.forEach(u=>URL.revokeObjectURL(u));urls=[];
    if(viewer.open)viewer.close();
  }
  function url(file){
    const u=URL.createObjectURL(file);urls.push(u);return u;
  }
  async function add(files){
    let failed=0,added=0,last;
    for(const f of files){
      if(!['image/png','image/jpeg','image/webp'].includes(f.type)||!f.size||f.size>16*1024*1024){failed++;continue;}
      let bitmap,thumb;
      try{
        bitmap=await createImageBitmap(f);
        if(bitmap.width*bitmap.height>25000000){failed++;continue;}
        const canvas=document.createElement('canvas');
        canvas.width=168;canvas.height=100;
        const k=Math.min(canvas.width/bitmap.width,canvas.height/bitmap.height);
        const w=bitmap.width*k,h=bitmap.height*k;
        canvas.getContext('2d').drawImage(bitmap,(168-w)/2,(100-h)/2,w,h);
        thumb=canvas.toDataURL('image/jpeg',.78);
      }catch{failed++;continue;}
      finally{bitmap?.close();}
      try{
        last=await transaction('readwrite',s=>s.add({image:f.slice(0,f.size,f.type),thumb,time:Date.now(),note:'',pot:'',bet:''}));
        added++;
      }catch{error();break;}
    }
    if(added){
      selected=last;changes?.postMessage(last);
      if(active)await render();else open?.();
    }
    if(failed)status(`Пропущено ${failed}. Нужен PNG, JPG или WebP до 16 МБ и 25 Мп.`,true);
    else if(added===files.length)status(`Сохранено в Flow · ${added}`);
  }
  function choose(){input.value='';input.click();}
  input.onchange=()=>add([...input.files]);
  function allowed(){return !document.querySelector('dialog[open]');}
  document.addEventListener('paste',e=>{
    if(!allowed()||!e.clipboardData?.files.length)return;
    e.preventDefault();add([...e.clipboardData.files]);
  });
  document.addEventListener('dragover',e=>{
    if(!e.dataTransfer.types.includes('Files'))return;
    e.preventDefault();
    if(allowed())document.body.classList.add('dropping');
  });
  document.addEventListener('dragleave',e=>{if(!e.relatedTarget)document.body.classList.remove('dropping');});
  document.addEventListener('drop',e=>{
    document.body.classList.remove('dropping');e.preventDefault();
    if(allowed()&&e.dataTransfer.files.length)add([...e.dataTransfer.files]);
  });
  const photoBtn=()=>`<button class="primary" id="pickPhoto">${symbol('plus')}Загрузить</button>`;
  function odds(){
    const pot=Number(one('#flowPot').value),bet=Number(one('#flowBet').value);
    const valid=pot>0&&bet>0&&pot<=1e6&&bet<=1e6;
    one('#price').textContent=valid?(100*bet/(pot+2*bet)).toFixed(1).replace('.',',')+'%':'—';
    return valid?{pot,bet}:null;
  }
  function amounts(row){
    return `<div class="flowPrice"><label>Банк до ставки<input id="flowPot" type="number" step="any" min="0" placeholder="BB" value="${esc(row.pot)}"></label>
      <label>Ставка соперника<input id="flowBet" type="number" step="any" min="0" placeholder="BB" value="${esc(row.bet)}"></label>
      <div>Шансы банка<b id="price">—</b></div></div>`;
  }
  function wireAmounts(row){
    for(const [id,key] of [['#flowPot','pot'],['#flowBet','bet']]){
      one(id).oninput=e=>{odds();if(row)update(row.id,{[key]:e.target.value});};
    }
    odds();
  }
  function zoom(image){
    viewer.innerHTML=`<div class="between"><button id="actual">Исходный размер</button><button id="hidePhoto">${symbol('close')}Закрыть</button></div><div class="photoFull"><img src="${image}" alt="Снимок крупным планом"></div>`;
    one('#hidePhoto').onclick=()=>viewer.close();
    one('#actual').onclick=e=>{e.target.textContent=one('.photoFull').classList.toggle('pixel')?'Вписать':'Исходный размер';};
    viewer.showModal();
  }
  function remove(row){
    viewer.innerHTML=`<h2>Удалить снимок с заметкой?</h2><p>Исходный файл на диске останется.</p><div class="row"><button id="declineDelete">Отмена</button><button class="bad" id="confirmDelete">Удалить</button></div>`;
    one('#declineDelete').onclick=()=>viewer.close();
    one('#confirmDelete').onclick=async()=>{
      try{
        await transaction('readwrite',s=>s.delete(row.id));
        changes?.postMessage(row.id);viewer.close();selected=null;render();
      }catch{error();}
    };viewer.showModal();
  }
  async function render(){
    release();active=true;
    const token=version;
    const bar=edit?'<a class="flowBack" href="#analysis">← К анализу</a>':
      window.riverDesktop?`<button id="pinPhoto" aria-pressed="${pinned}">${symbol('pin',16)}Поверх окон</button>`:'';
    root.innerHTML=`<div class="top flowTop"><h1>${edit?'Скриншоты':'Flow'}</h1><div class="row">${bar}${photoBtn()}</div></div>
      <div id="flowBox"></div>`;
    one('#pickPhoto').onclick=choose;
    if(one('#pinPhoto'))one('#pinPhoto').onclick=e=>{
      pinned=!pinned;window.chrome.webview.postMessage(pinned?'pin':'unpin');
      e.currentTarget.setAttribute('aria-pressed',String(pinned));
    };
    let rows;
    try{rows=(await transaction('readonly',s=>s.getAll())).reverse();}
    catch{error();return;}
    if(token!==version)return;
    const row=rows.find(x=>x.id===selected)||rows[0];
    const box=one('#flowBox');
    const hint=`<span><kbd>Win</kbd> + <kbd>Shift</kbd> + <kbd>S</kbd> &nbsp;→&nbsp; <kbd>Ctrl</kbd> + <kbd>V</kbd></span>`;
    if(!row){
      box.innerHTML=`<button class="flowDrop" id="emptyUpload">${symbol('picture',46)}<strong>Перетащите снимок сюда</strong>
        ${hint}<span>Или выберите PNG, JPG или WebP до 16 МБ</span></button>
        ${!edit?`<section class="flowBasic"><h2>Шансы банка</h2>${amounts({pot:'',bet:''})}<p>Введите суммы в BB. Расчёт учитывает одну ставку без рейка.</p></section>`:''}`;
      one('#emptyUpload').onclick=choose;
      if(!edit)wireAmounts(null);
    }else{
      selected=row.id;
      const image=url(row.image);
      box.innerHTML=`<div class="between flowStripTitle"><b>Входящие · ${rows.length}</b>${hint}</div>
      <div class="flowStrip">${rows.map(x=>`<button data-shot="${x.id}" aria-pressed="${x===row}"><img alt="" src="${x.thumb}"><span>${x.opened?'✓ ':''}№ ${x.id} · ${date(x.time).slice(-8)}</span></button>`).join('')}</div>
      <div class="photoLayout ${edit?'withEdit':''}"><section class="shotPanel">
        <div class="between"><h2>${symbol('picture')}Снимок № ${row.id}</h2><div class="row">
        <a class="savePhoto" href="${image}" download="RiverLab-${row.id}.${row.image.type.split('/')[1]}" aria-label="Скачать снимок" title="Скачать">${symbol('save')}</a>
        <button id="deletePhoto" aria-label="Удалить снимок" class="flat">${symbol('trash')}</button></div></div>
        <button class="flowImage" aria-label="Увеличить снимок"><img alt="Снимок раздачи" src="${image}"><span>${symbol('zoom',17)}</span></button>
        <div class="between"><label for="photoNote">Заметка</label><time>${date(row.time)}</time></div>
        <textarea rows="2" maxlength="1000" id="photoNote" placeholder="Например, турнир · баббл · 18 BB">${esc(row.note)}</textarea>
        ${edit?'':amounts(row)}
        </section>${edit?'<section id="photoEdit"></section>':''}</div>`;
      const strip=one('.flowStrip');
      strip.scrollLeft=strip.querySelector('[aria-pressed=true]').offsetLeft-strip.clientWidth/2+55;
      strip.onclick=e=>{const b=e.target.closest('[data-shot]');if(b){selected=+b.dataset.shot;render();}};
      one('#deletePhoto').onclick=()=>remove(row);
      one('.flowImage').onclick=()=>zoom(image);
      one('#photoNote').oninput=e=>update(row.id,{note:e.target.value});
      if(edit){
        one('#photoEdit').innerHTML=`<h2>Разбор снимка</h2>${amounts(row)}<div id="shotCards"></div>`;
        edit(row,{odds,update:values=>update(row.id,values),status});
      }
      wireAmounts(row);
    }
    box.insertAdjacentHTML('beforeend',`<p class="flowInfo">${edit?'Для разбора закройте клиент PokerStars.':'Только ручной ввод. Закройте клиент PokerStars перед запуском полного RiverLab.'} Снимки и заметки хранятся локально. Выделяйте только нужную область без личных данных.</p>`);
  }
  if(changes)changes.onmessage=()=>{
    if(!active||one('#flowUpdate'))return;
    const button=document.createElement('button');button.id='flowUpdate';button.textContent='Обновить снимки';
    button.onclick=()=>{selected=null;render();};
    one('.flowTop').append(button);
  };
  return {render,release,choose,show(id){selected=id;open?.();}};
}
