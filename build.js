const fs=require('node:fs');
const read=path=>fs.readFileSync(path,'utf8');
let style=['Regular','Semibold','Bold'].map((font,i)=>`@font-face{font-family:Open; font-weight:${[400,600,700][i]};src:url(data:font/woff;base64,${fs.readFileSync('assets/'+font+'.woff').toString('base64')}) format("woff")}`).join('\n');
const js=['math','solver','records','scenarios','ui','stats','drills','ledger','rooms','turn','push','workbench','library','review','app'].map(file=>read('src/'+file+'.js')).join('\n');
let html=read('src/index.html').replace('/*STYLE*/',()=>style+read('src/style.css')).replace('/*APP*/',()=>js);
html=html.replace('</head>',()=>`<!--\n${read('assets/NOTICE')}\n${read('assets/LICENSE')}\n-->\n</head>`);
fs.mkdirSync('public',{recursive:true});
fs.writeFileSync('public/index.html',html);
// Also expose the standalone download at the repository root.
fs.writeFileSync('RiverLab.html',html);
