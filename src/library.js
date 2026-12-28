let ranges=[],rangeQuiz=null;
try{ranges=JSON.parse(localStorage.getItem('riverlab-ranges')||'[]');}catch{}
const positions=[...Records.positionNames,'IP','OOP'];
const rangeLabel=item=>escaped(item.name||item.pos+' · '+item.title);
function storeRanges(list){
  try{
    const old=[...P.presets,...ranges][auditRange];
    localStorage.setItem('riverlab-ranges',JSON.stringify(list));
    ranges=list;
    if(old?.id){
      const next=ranges.findIndex(x=>x.id===old.id);
      auditRange=next<0?2:P.presets.length+next;
    }
    return true;
  }
  catch{notify('Не хватило места для библиотеки.');return false;}
}
function addRange(keys,pos,title,id=''){
  if(!keys.length||!positions.includes(pos)||!title.trim()){notify('Выберите руки, позицию и название.');return;}
  const item={id:id||String(Date.now()),pos,title:title.trim().slice(0,44),keys:[...keys]};
  if(!storeRanges([item,...ranges.filter(x=>x.id!==item.id)]))return;
  if(modal.open){
    if(draft.key==='library'){rangeQuiz=null;modal.close();library();}
    else{loadOptions();$('#rangeSelect').value=item.id;$('#rangeFeedback').textContent='Сохранено';}
  }else notify('Сохранено в разделе «Тренажёр → Диапазоны»');
}
const trainingTabs=()=>`<div class="labTabs"><a class="${page==='trainer'?'active':''}" href="#trainer">Колл или фолд</a><a href="#library" class="${page==='library'?'active':''}">Диапазоны</a></div>`;
function rangeControls(){
  const item=ranges.find(x=>x.id===draft.edit);
  return `<details class="rangeSave" ${draft.key==='library'?'open':''}><summary>Мои диапазоны</summary>
    <div class="row"><select id="rangeSelect" aria-label="Сохранённый диапазон"></select>${btn('Загрузить','loadRange','','chip')}</div>
    <div class="row"><select id="rangePos" aria-label="Позиция">${bookOptions(positions,item?.pos||'BTN')}</select>
    <input type="text" id="rangeTitle" placeholder="Название диапазона" maxlength="44" value="${escaped(item?.title||'')}">
    ${btn(item?'Обновить':'Сохранить','keepRange','save','chip')}</div><span id="rangeFeedback"></span></details>`;
}
function loadOptions(){
  $('#rangeSelect').innerHTML=ranges.length?ranges.map(r=>`<option value="${r.id}">${r.pos} · ${escaped(r.title)}</option>`).join(''):'<option>Пока нет сохранений</option>';
  $('[data-act=loadRange]').disabled=!ranges.length;
}
function library(){
  main.innerHTML=top('Мои диапазоны',trainingTabs())+`<section>
    <div class="between">${heading('Префлоп по позициям','grid')}${btn('Новый диапазон','editRange','plus','primary')}</div>
    <p>Сохраните список стартовых рук для конкретной позиции и ситуации. В упражнении определите, входит ли показанная рука в этот список. Любой набор можно загрузить в анализатор и солвер.</p>
    ${ranges.map(x=>`<div class="between libraryItem"><div><b>${x.pos} · ${escaped(x.title)}</b><p>${x.keys.length} групп · ${pct(P.combos(x.keys).length/1326)} комбинаций</p></div>
      <div class="row">${btn('Тренировка','trainRange:'+x.id,'trainer')+btn('Изменить','editRange:'+x.id,'','flat')}<button data-act="deleteRange:${x.id}" class="flat" aria-label="Удалить">${icon('trash')}</button></div></div>`).join('')}
    ${ranges.length?'':`<div class="emptyState">${icon('grid',46)}<h2>Библиотека пока пуста</h2><p>Для знакомства добавьте демонстрационный диапазон или создайте свой.</p>${btn('Добавить учебный пример','demoRange','plus')}</div>`}
    </section><section id="rangeQuiz" hidden></section>`;
  if(rangeQuiz)renderRangeQuiz();
}
function nextRangeCard(){
  const q=rangeQuiz;
  const target=Math.random()<.5;
  const keys=P.matrix.filter(k=>q.item.keys.includes(k)===target&&!q.used.includes(k));
  const pool=keys.length?keys:P.matrix.filter(k=>!q.used.includes(k));
  q.answer=null;
  q.key=pool[Math.floor(Math.random()*pool.length)];
  const combos=P.combos([q.key]);
  q.hero=combos[Math.floor(Math.random()*combos.length)];
}
function renderRangeQuiz(){
  const q=rangeQuiz,yes=q.item.keys.includes(q.key),done=q.answer!==null;
  $('#rangeQuiz').hidden=false;
  $('#rangeQuiz').innerHTML=`<div class="between">${heading(q.item.pos+' · '+escaped(q.item.title),'trainer')}${btn('Завершить','finishRange','','flat')}</div>
    <div class="layout"><div><h3>Верно ${q.correct} из ${q.used.length} · серия из 10 рук</h3>${cardRow(q.hero,2)}
    <p>Входит ли эта рука в ваш диапазон?</p>
    <div class="row">${done?btn(q.used.length===10?'Новая серия':'Дальше','nextRange','next','primary'):btn('Нет','rangeAnswer:0')+btn('Да','rangeAnswer:1','','primary')}</div>
    ${done?`<p><b>${yes===q.answer?'Верно':'Ошибка'}.</b> ${q.key} ${yes?'входит':'не входит'} в набор.</p>`:''}</div>
    ${done?`<div class="matrix answerMap">${P.matrix.map(k=>`<button disabled class="${q.item.keys.includes(k)?'on':''} ${k===q.key?'selected':''}">${k}</button>`).join('')}</div>`:''}</div>`;
}
function rangeAction(key,v){
  const item=ranges.find(x=>x.id===v);
  switch(key){
    case 'demoRange':addRange(P.presets[1].keys,'UTG','Учебный пример');library();break;
    case 'loadRange':{
      const chosen=ranges.find(x=>x.id===$('#rangeSelect').value);
      if(chosen){draft.keys=new Set(chosen.keys);refreshRange();$('#rangeFeedback').textContent='Загружено';}
      break;
    }
    case 'editRange':rangeEditor('library',item);break;
    case 'keepRange':
      if(!draft.keys.size||!$('#rangeTitle').value.trim()){$('#rangeFeedback').textContent='Выберите руки и введите название.';break;}
      addRange([...draft.keys],$('#rangePos').value,$('#rangeTitle').value,draft.edit);break;
    case 'deleteRange':showDialog('Удалить диапазон?',`<p>${escaped(item.title)}</p>${btn('Удалить','confirmRange:'+v,'trash')}`);break;
    case 'confirmRange':storeRanges(ranges.filter(x=>x.id!==v));rangeQuiz=null;modal.close();library();break;
    case 'trainRange':
      rangeQuiz={item,used:[],correct:0};
      nextRangeCard();renderRangeQuiz();$('#rangeQuiz').scrollIntoView();break;
    case 'rangeAnswer':
      if(rangeQuiz.answer!==null)return;
      rangeQuiz.answer=!!+v;rangeQuiz.used.push(rangeQuiz.key);
      if(rangeQuiz.answer===rangeQuiz.item.keys.includes(rangeQuiz.key))rangeQuiz.correct++;
      renderRangeQuiz();break;
    case 'nextRange':
      if(rangeQuiz.used.length===10){rangeQuiz.used=[];rangeQuiz.correct=0;}
      nextRangeCard();renderRangeQuiz();break;
    case 'finishRange':rangeQuiz=null;library();break;
  }
}
