// Injected into the two native windows only. All network access is native.
(()=>{
  if(window.riverUpdate)return;
  const send=command=>window.chrome.webview.postMessage('updates:'+command);
  const flow=document.body.classList.contains('standalone');
  const button=document.createElement('button');
  button.id='updateButton';
  button.className='flat';
  button.textContent='Обновления';
  if(flow)document.querySelector('header .badge').replaceWith(button);
  else document.querySelector('footer').prepend(button);
  const info=document.createElement('button');
  info.className='primary full';
  info.hidden=true;
  info.style.cssText='border-radius:0;display:none;padding:8px;font-size:13px;white-space:normal';
  document.querySelector('header').after(info);
  const dlg=document.createElement('dialog');
  document.body.append(dlg);
  dlg.innerHTML=`<div class="between"><h2>Обновления RiverLab</h2><button class="flat" aria-label="Закрыть">✕</button></div>
    <p id="updateVersion"></p>
    <label style="display:flex;gap:10px;align-items:center;font-weight:600"><input type="checkbox" id="updateAuto" style="accent-color:var(--green)">Обновлять автоматически</label>
    <p id="updateDescription"></p>
    <p id="updateResult" role="status" style="color:var(--green)"></p>
    <button id="updateNow" class="primary full">Проверить и обновить</button>`;
  const one=id=>dlg.querySelector('#'+id);
  const auto=one('updateAuto'),now=one('updateNow');
  let timer;
  dlg.querySelector('button').onclick=()=>dlg.close();
  button.onclick=info.onclick=()=>{send('status');dlg.showModal();};
  auto.onchange=()=>send(auto.checked?'on':'off');
  now.onclick=()=>{now.disabled=true;send('check');};
  window.riverUpdate=s=>{
    clearTimeout(timer);
    auto.checked=s.Enabled;
    auto.parentElement.style.display=s.Installed?'flex':'none';
    now.style.display=s.Installed&&s.Enabled?'':'none';
    now.disabled=s.Busy||!!s.Ready;
    now.textContent=s.Busy?'Проверяем…':s.Ready?'Обновление загружено':'Проверить и обновить';
    one('updateVersion').textContent='Текущая версия · '+s.Version;
    one('updateDescription').textContent=s.Installed?
      'При запуске RiverLab или Flow раз в сутки проверяет GitHub. Обновление загружается в фоне и устанавливается после закрытия обоих приложений. Снимки и раздачи остаются на компьютере.':
      'Переносная версия. Для автоматических обновлений установите RiverLab через RiverLab-Setup-x64.exe из релиза на GitHub.';
    const msg=s.Ready?'Версия '+s.Ready+' готова. Закройте RiverLab и Flow для установки.':s.Enabled?s.Message:'Автоматические обновления выключены.';
    one('updateResult').textContent=s.Installed?msg:'';
    button.textContent=s.Ready?'Готово · '+s.Ready:'Обновления';
    info.hidden=!s.Ready;
    info.style.display=s.Ready?'flex':'none';
    info.textContent=msg;
    if(s.Busy||dlg.open)timer=setTimeout(()=>send('status'),s.Busy?750:3000);
  };
  window.addEventListener('focus',()=>send('status'));
  send('status');
})();
