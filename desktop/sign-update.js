// Run after packaging. The signing key must be outside the checkout.
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const home=require('node:os').homedir();
const root=path.dirname(__dirname);
const keyFile=process.env.RIVERLAB_SIGNING_KEY||path.join(home,'.config','riverlab','release-ed25519.pem');
if(fs.realpathSync(keyFile).startsWith(root+path.sep))throw Error('Keep the release key outside the repository.');
const key=crypto.createPrivateKey(fs.readFileSync(keyFile));
const pub=crypto.createPublicKey(key).export({type:'spki',format:'der'}).subarray(-32);
if(key.asymmetricKeyType!=='ed25519'||pub.toString('base64')!==fs.readFileSync(path.join(__dirname,'release.pub'),'utf8').trim())throw Error('Unexpected signing key');
const version=fs.readFileSync(path.join(__dirname,'version'),'utf8').trim();
const sha256=crypto.createHash('sha256').update(fs.readFileSync(path.join(root,'RiverLab-Setup-x64.exe'))).digest('hex');
const payload=Buffer.from('RiverLab/windows-x64/v1\n'+version+'\n'+sha256+'\n');
const signature=crypto.sign(null,payload,key).toString('base64');
fs.writeFileSync(path.join(root,'update.json'),JSON.stringify({version,sha256,signature},null,2)+'\n');
