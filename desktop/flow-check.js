// Executed only with --self-test, in a separate WebView2 test profile.
(async()=>{
  const wait=()=>new Promise(resolve=>setTimeout(resolve,100));
  while(!document.querySelector('#pinPhoto'))await wait();
  document.querySelector('#pinPhoto').click();
  const canvas=document.createElement('canvas');
  canvas.width=300;canvas.height=180;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#063b30';ctx.fillRect(0,0,300,180);
  ctx.textAlign='center';
  for(const [x,rank] of [[90,'A'],[210,'K']]){
    ctx.fillStyle='white';ctx.fillRect(x-45,20,90,132);
    ctx.fillStyle='#ce2746';ctx.font='bold 38px Arial';ctx.fillText(rank,x,70);
    ctx.font='34px Arial';ctx.fillText('♥',x,122);
  }
  const png=await new Promise(resolve=>canvas.toBlob(resolve));
  const data=new DataTransfer();
  data.items.add(new File([png],'test.png',{type:'image/png'}));
  chrome.webview.postMessage('paste '+data.files.length);
  document.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data}));
  while(!document.querySelector('.flowImage img'))await wait();
  while(!document.querySelector('#updateVersion')?.textContent.match(/\d+\.\d+\.\d+/))await wait();
  document.querySelector('#updateButton').click();
  if(!document.querySelector('#updateButton')||!document.querySelector('#updateVersion').closest('dialog').open)return;
  window.chrome.webview.postMessage('Update panel '+(document.querySelector('#updateAuto').checked?'installed':'portable'));
  window.chrome.webview.postMessage('TestSuccess');
})();
