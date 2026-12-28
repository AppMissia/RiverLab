// Executed only with --self-test, in a separate WebView2 test profile.
(async()=>{
  const wait=()=>new Promise(resolve=>setTimeout(resolve,100));
  while(!document.querySelector('#pinPhoto'))await wait();
  document.querySelector('#pinPhoto').click();
  const canvas=document.createElement('canvas');
  canvas.width=90;canvas.height=40;
  canvas.getContext('2d').fillRect(0,0,50,40);
  const png=await new Promise(resolve=>canvas.toBlob(resolve));
  const data=new DataTransfer();
  data.items.add(new File([png],'test.png',{type:'image/png'}));
  chrome.webview.postMessage('paste '+data.files.length);
  document.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data}));
  while(!document.querySelector('.flowImage img'))await wait();
  window.chrome.webview.postMessage('TestSuccess');
})();
