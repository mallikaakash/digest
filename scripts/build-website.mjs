import { formats, releasePath } from "./desktop-target.mjs";
import fs from "node:fs";
import path from "node:path";
import {createHash} from "node:crypto";
const output=path.resolve("website/dist");
const staged=path.join(output,"downloads");
fs.mkdirSync(staged,{recursive:true});
for(const name of fs.readdirSync(staged)){
 if(!/^Digest-[\w.\-]+$/.test(name))throw Error("Unexpected download "+name);
 fs.unlinkSync(path.join(staged,name));
}
for(const name of ["index.html","style.css","site.js","assets"])fs.cpSync("website/"+name,path.join(output,name),{recursive:true});
const releases=[];
const version=JSON.parse(fs.readFileSync("package.json")).version;
for(const target of Object.keys(formats)){
 const file=releasePath(version,target);
 const filename=path.basename(file);
 if(!fs.existsSync(file))continue;
 const data=fs.readFileSync(file);
 const sha256=createHash("sha256").update(data).digest("hex");
 if(fs.readFileSync(file+".sha256","utf8").trim().split(/\s+/)[0]!==sha256)throw Error("Invalid SHA-256 for "+filename);
 const release={version,target,filename,sha256,bytes:data.length};
 fs.copyFileSync(file+".sha256",path.join(staged,filename+".sha256"));
 if(process.argv.includes("--split")&&data.length>20000000){
 release.parts=[];
 for(let i=0;i<data.length;i+=16000000){
 const part=filename+".part"+release.parts.length;release.parts.push(part);fs.writeFileSync(path.join(staged,part),data.subarray(i,i+16000000));
 }
 }else fs.copyFileSync(file,path.join(staged,filename));
 releases.push(release);
}
if(!releases.some(r=>r.target==="source"))throw Error("No release archives found in dist");
fs.writeFileSync(output+"/releases.js","window.digestDownloads="+JSON.stringify(releases)+";\n");
console.log("Static site built",releases.map(r=>r.filename));
