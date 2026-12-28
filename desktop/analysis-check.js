// Check that the document loaded and the second EXE can read the Flow image.
(async()=>{
  const wait=()=>new Promise(resolve=>setTimeout(resolve,100));
  if(!document.querySelector('#decision .metrics'))return;
  document.querySelector('.openShots').click();
  while(document.querySelector('.flowImage img')?.naturalWidth!==90)await wait();
  for(const c of [49,45,41,28,9])document.querySelector('[data-pick="'+c+'"]').click();
  document.querySelector('#flowPot').value='12';
  document.querySelector('#flowBet').value='6';
  document.querySelector('#analyzeShot').click();
  while(!document.querySelector('#decision .metrics')?.innerText.includes('25,0%'))await wait();
  document.querySelector('.studioTabs [href="#field"]').click();
  while(!document.querySelector('[data-act=fieldRun]'))await wait();
  document.querySelector('[data-act=fieldRun]').click();
  while(document.querySelectorAll('.seatShare').length!==3)await wait();
  document.querySelector('.studioTabs [href="#pressure"]').click();
  while(document.querySelectorAll('.riskTable button').length!==12)await wait();
  document.querySelector('.studioTabs [href="#variance"]').click();
  while(!document.querySelector('#varianceReport .fan'))await wait();
  window.chrome.webview.postMessage('TestSuccess');
})();
