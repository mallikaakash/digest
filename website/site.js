const get=id=>document.getElementById(id);
const tour=[
 ["Import","import","Bring your papers together.","Upload a PDF or paste an arXiv link. Digest indexes the text locally so you can search your library offline."],
 ["Ask","read","Ask questions as you read.","Highlight a passage and ask about it. Follow a citation back to the page to check the answer."],
 ["Annotate","notes","Make space for your ideas.","Open the canvas beside a page to draw arrows and diagrams. Save highlights, comments and sketches with the paper."],
 ["Quiz","quiz","Test what stuck.","Generate questions from the paper, submit your answers and revisit the source for anything you missed."]
];
let index=1;
const viewer=get("viewer");
const buttons=tour.map(([name],i)=>{
 const button=document.createElement("button");button.textContent=name;
 button.onclick=()=>show(i);get("steps").append(button);return button;
});
function show(i){
 index=(i+tour.length)%tour.length;
 const [,file,title,description]=tour[index];
 buttons.forEach((b,n)=>b.setAttribute("aria-pressed",n===index));
 for(const img of [get("shot"),get("slide")]){
 img.src="assets/"+file+".png";img.alt="Digest example. "+description;
 }
 get("feature").textContent=get("tour-heading").textContent=title;
 get("detail").textContent=get("explain").textContent=description;
 get("step-count").textContent=(index+1)+" / "+tour.length;
 const box=document.querySelector(".enlarge");
 box.scrollLeft=index===0? (box.scrollWidth-box.clientWidth)/2:box.scrollWidth;
}
function openTour(i){viewer.showModal();show(i)}
get("watch").onclick=()=>openTour(0);
get("expand").onclick=get("open-shot").onclick=()=>openTour(index);
get("prev").onclick=()=>show(index-1);
get("next").onclick=()=>show(index+1);
get("close").onclick=()=>viewer.close();
viewer.onkeydown=e=>{if(["ArrowRight","ArrowLeft"].includes(e.key)){e.preventDefault();show(index+(e.key==="ArrowRight"?1:-1))}};
viewer.onclick=e=>{if(e.target===viewer)viewer.close()};
show(index);

const osNames={darwin:"macOS",win32:"Windows",linux:"Linux",source:"Source"};
const releases=window.digestDownloads||[];
const osKeys=Object.keys(osNames);
const selectors=osKeys.map(os=>{
 const b=document.createElement("button");b.textContent=osNames[os];b.onclick=()=>selectOS(os);get("platforms").append(b);return b
});
function selectOS(os){
 selectors.forEach((b,n)=>b.setAttribute("aria-pressed",osKeys[n]===os));
 const info=get("download-info");
 const native=releases.find(r=>r.target.startsWith(os+"-"));
 const release=native||releases.find(r=>r.target==="source");
 const source=!native;
 const label=native?osNames[os]+" · "+(native.target.endsWith("arm64")?"Apple silicon":"x64"):"Source code";
 const note=source?(os==="source"?"Build and run Digest on your own machine.":"The "+osNames[os]+" desktop package is not available yet. You can run Digest from source with Node.js 22.13+ and pnpm 9.15.4."):(os==="darwin"?"For Macs with an M-series chip. This preview is not notarized by Apple and macOS may block it. On an Intel Mac, choose Source.":"Includes the runtime and offline search tools.");
 get("install").textContent=source?"Extract the source ZIP and open a terminal inside the Digest folder. Use the commands below, then open the local address printed in the terminal.":os==="darwin"?"Unzip the download, move Digest.app to Applications and open it. Digest runs locally in your browser. If macOS blocks the preview, choose Source above.":os==="win32"?"Extract the ZIP, then double-click Start Digest.cmd. Keep the terminal open while you read.":"Extract the archive and run Start Digest.sh. Keep the terminal open while you read.";
 document.querySelector("li pre")?.remove();
 if(source){
 const pre=document.createElement("pre");pre.textContent="corepack enable\npnpm install --frozen-lockfile\npnpm dev";get("install").after(pre);
 }
 info.innerHTML="<h3>"+label+"</h3><p>"+note+"</p>";
 if(!release){info.insertAdjacentHTML("beforeend",'<a class="textlink" href="https://github.com/mallikaakash/digest">Get source on GitHub ↗</a>');return}
 const link=document.createElement("a");link.className="btn primary";link.href="downloads/"+release.filename;link.download=release.filename;
 link.innerHTML='<svg><use href="#download"/></svg>Download '+(source?"source":osNames[os]+" preview")+" · "+(release.bytes/1048576).toFixed(1)+" MB";
 info.append(link);
 if(release.parts){
 link.href="#downloads";link.removeAttribute("download");link.onclick=async e=>{
 e.preventDefault();if(link.ariaBusy==="true")return;link.ariaBusy="true";
 const progress=get("progress");
 try{
 const buffers=[];
 for(const part of release.parts){
 progress.textContent="Preparing download… "+Math.round(100*buffers.length/release.parts.length)+"%";
 const res=await fetch("downloads/"+part);if(!res.ok)throw Error();buffers.push(await res.arrayBuffer());
 }
 const blob=new Blob(buffers,{type:"application/zip"});
 const sum=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await blob.arrayBuffer())),n=>n.toString(16).padStart(2,"0")).join("");
 if(sum!==release.sha256)throw Error();
 const temp=document.createElement("a");temp.href=URL.createObjectURL(blob);temp.download=release.filename;temp.click();setTimeout(()=>URL.revokeObjectURL(temp.href),60000);
 progress.textContent="Download verified. Check your Downloads folder.";
 }catch{progress.textContent="Download failed. Please retry or choose Source."}finally{link.ariaBusy="false"}
 };
 }
 const checks=document.createElement("div");checks.className="checks";
 checks.innerHTML='<small>v'+release.version+' · '+(release.filename.endsWith(".zip")?"ZIP":"TAR.GZ")+'</small><a href="downloads/'+release.filename+'.sha256" download>SHA-256</a><a href="#start">Setup instructions ↓</a>';
 info.append(checks);
}
const device=navigator.userAgentData?.platform||navigator.platform;
selectOS(/Win/i.test(device)?"win32":/Linux/i.test(device)&&!/Android/i.test(navigator.userAgent)?"linux":"darwin");
function sky(){
 const canvas=get("sky"),ctx=canvas.getContext("2d");
 const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(devicePixelRatio,2);
 canvas.width=w*dpr;canvas.height=h*dpr;ctx.scale(dpr,dpr);
 let seed=17;const rand=()=>((seed=seed*16807%2147483647)/2147483647);
 for(let i=0;i<w*.48;i++){
 const x=rand()*w,y=rand()*h,r=rand()**4*1.05+.27;
 ctx.fillStyle="rgba(165,199,255,"+(.1+rand()*.65)+")";ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fill();
 if(i%52===0){ctx.fillStyle="#a7caff88";ctx.fillRect(x-3,y-.5,6,1);ctx.fillRect(x-.5,y-3,1,6)}
 }
 const narrow=w<750;
 for(let side=0;side<2;side++){
 ctx.save();if(side){ctx.translate(w,0);ctx.scale(-1,1)}
 const glow=ctx.createRadialGradient(w*.12,h*.60,0,w*.12,h*.6,w*.4);
 glow.addColorStop(0,"rgba(35,105,255,.23)");glow.addColorStop(1,"rgba(5,45,175,0)");ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
 const span=w*.63;
 for(let i=0;i<64;i++){
 const t=i/63;
 const fade=ctx.createLinearGradient(0,0,span,0);
 const alpha=(.18+.5*Math.sin(t*Math.PI))*(narrow?.55:1);
 fade.addColorStop(0,"rgba(64,141,255,"+alpha+")");fade.addColorStop(.28,"rgba(50,116,255,"+alpha*.86+")");fade.addColorStop(.82,"rgba(58,112,255,0)");
 ctx.strokeStyle=fade;ctx.lineWidth=.75;ctx.beginPath();
 const start=(narrow?425:325)+(side?65:0);
 ctx.moveTo(-4,start+290*t);
 ctx.bezierCurveTo(span*.15,start-130+525*t,span*(.29+t*.14),start+310-130*t,span*.51,595+t*64);
 ctx.bezierCurveTo(span*.69,595+t*64+(595+t*64-(start+310-130*t))*.7,span*.83,500+200*t,span,600);ctx.stroke();
 }
 ctx.restore();
 }
}
sky();let previous=innerWidth;addEventListener("resize",()=>{if(previous!==innerWidth){previous=innerWidth;sky()}});
