const fs=require('node:fs');
const read=path=>fs.readFileSync(path,'utf8');
let style=['Regular','Semibold','Bold'].map((font,i)=>`@font-face{font-family:Open; font-weight:${[400,600,700][i]};src:url(data:font/woff;base64,${fs.readFileSync('assets/'+font+'.woff').toString('base64')}) format("woff")}`).join('\n');
const js=['math','showdowns','solver','records','scenarios','ui','stats','drills','ledger','rooms','turn','push','raises','workbench','raise-view','library','audit','review','flow','recognize','reader','scan','shot','field','risk','insights','studio','app'].map(file=>read('src/'+file+'.js')).join('\n');
function bundle(file,script){
let html=read(file).replace('/*STYLE*/',()=>style+read('src/style.css')+read('src/flow.css')+(file==='src/index.html'?read('src/studio.css'):'')).replace('/*APP*/',()=>script);
html=html.replace('</head>',()=>`<!--\n${read('assets/NOTICE')}\n${read('assets/LICENSE')}\n-->\n</head>`);
return html;
}
const html=bundle('src/index.html',js);
fs.mkdirSync('public',{recursive:true});
fs.writeFileSync('public/index.html',html);
// Also expose the standalone download at the repository root.
fs.writeFileSync('RiverLab.html',html);
fs.writeFileSync('public/Flow.html',bundle('src/flow.html',read('src/flow.js')));
