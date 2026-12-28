// Usage from the repository root: node desktop/build.js
const fs=require('node:fs');
const {execFileSync}=require('node:child_process');
process.chdir(__dirname+'/..');
require('../build');
process.chdir(__dirname);
const version=fs.readFileSync('version','utf8').trim()+'.0';
const run=(args,env={})=>execFileSync('go',args,{stdio:'inherit',env:{...process.env,...env}});
for(const [title,page,suite] of [['RiverLab Flow','../public/Flow.html','flow'],['RiverLab','../RiverLab.html','analysis']]){
  const binary=title.replace(' ','')+'.exe';
  const html=fs.readFileSync(page,'utf8').replace('<script>','<script>window.riverDesktop=true;');
  fs.writeFileSync('app.html',html);
  fs.copyFileSync(suite+'-check.js','check.js');
  run(['run','github.com/tc-hib/go-winres@v0.3.3','simply','--arch','amd64','--manifest','gui',
    '--icon','icon.png','--file-version',version,'--product-version',version,'--file-description',title,
    '--product-name',title,'--original-filename',binary]);
  run(['build','-trimpath','-buildvcs=false','-ldflags',`-H windowsgui -s -w -X 'main.title=${title}'`,'-o',binary,'.'],
      {GOOS:'windows',GOARCH:'amd64',CGO_ENABLED:'0'});
  console.log(binary,fs.statSync(binary).size,'bytes');
}
