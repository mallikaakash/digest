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

const osNames={"darwin-arm64":"Mac · Apple silicon","darwin-x64":"Mac · Intel","win32-x64":"Windows","linux-x64":"Linux",source:"Source"};
const releases=window.digestDownloads||[];
const osKeys=Object.keys(osNames);
const selectors=osKeys.map(os=>{
 const b=document.createElement("button");b.textContent=osNames[os];b.onclick=()=>selectOS(os);get("platforms").append(b);return b
});
function selectOS(os){
 selectors.forEach((b,n)=>b.setAttribute("aria-pressed",osKeys[n]===os));
 const info=get("download-info");
 const native=releases.find(r=>os!=="source" && r.target===os);
 const release=native||releases.find(r=>r.target==="source");
 const source=!native;
 const mac=os.startsWith("darwin");
 const windows=os==="win32-x64";
 const label=native?osNames[os]:"Source code";
 const note=source?(os==="source"?"Build and run Digest on your own machine.":"This installer is unavailable. The source build requires Node.js 22.13+ and pnpm 9.15.4."):
 mac?"Check About This Mac for your chip. This preview is not notarized and macOS may block installation.":
 windows?"For 64-bit Windows. This preview is unsigned and SmartScreen may display a warning.":
 "For Ubuntu 22.04+, Debian 12+ and compatible x86-64 desktops with a DEB installer.";
 get("install").textContent=source?"Extract the ZIP and open a terminal in the Digest folder. Run these commands and open the local address shown.":
 mac?"Open the PKG, follow the installer and open Digest from Applications. The library opens in your browser.":
 windows?"Run the EXE and choose Open Digest when setup finishes. Reopen it from the Start menu. Keep the console open while reading.":
 "Open the DEB in your software installer and click Install. Launch Digest from Applications and keep its terminal open while reading.";
 document.querySelector("li pre")?.remove();
 if(source){
 const pre=document.createElement("pre");pre.textContent="corepack enable\npnpm install --frozen-lockfile\npnpm dev";get("install").after(pre);
 }
 info.innerHTML="<h3>"+label+"</h3><p>"+note+"</p>";
 if(!release){info.insertAdjacentHTML("beforeend",'<a class="textlink" href="https://github.com/mallikaakash/digest">Get source on GitHub ↗</a>');return}
 const link=document.createElement("a");link.className="btn primary";link.href="downloads/"+release.filename;link.download=release.filename;
 link.innerHTML='<svg><use href="#download"/></svg>Download '+(source?"source":(mac?"macOS":osNames[os]))+" · "+(release.bytes/1048576).toFixed(1)+" MB";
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
 const blob=new Blob(buffers,{type:"application/octet-stream"});
 const sum=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await blob.arrayBuffer())),n=>n.toString(16).padStart(2,"0")).join("");
 if(sum!==release.sha256)throw Error();
 const temp=document.createElement("a");temp.href=URL.createObjectURL(blob);temp.download=release.filename;temp.click();setTimeout(()=>URL.revokeObjectURL(temp.href),60000);
 progress.textContent="Download verified. Check your Downloads folder.";
 }catch{progress.textContent="Download failed. Please retry or choose Source."}finally{link.ariaBusy="false"}
 };
 }
 const checks=document.createElement("div");checks.className="checks";
 checks.innerHTML='<small>v'+release.version+' · '+release.filename.split(".").pop().toUpperCase()+'</small><a href="downloads/'+release.filename+'.sha256" download>SHA-256</a><a href="#start">Setup instructions ↓</a>';
 info.append(checks);
}
const device=navigator.userAgentData?.platform||navigator.platform;
selectOS(/Win/i.test(device)?"win32-x64":/Linux/i.test(device)&&!/Android/i.test(navigator.userAgent)?"linux-x64":"darwin-arm64");
// Draw in page coordinates, then project each sheet onto the same 30° grid.
function drawPapers() {
  const canvas = get("papers");
  const ctx = canvas.getContext("2d");
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const ratio = Math.min(devicePixelRatio, 2);
  canvas.width = w * ratio;
  canvas.height = h * ratio;
  ctx.scale(ratio, ratio);
  const slope = 1 / Math.sqrt(3);
  const pitch = w < 700 ? 36 : 56;
  const line = (x, y, u, v, color, width = 1) => {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(u, v);
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  };
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side < 0 ? 0 : w, 0);
    ctx.scale(-side, 1);
    const fade = ctx.createLinearGradient(0, 0, w * .46, 0);
    fade.addColorStop(0, "#ffffff26");
    fade.addColorStop(1, "#ffffff00");
    for (let y = -w; y < h + w; y += pitch) {
      for (const sign of [-1, 1]) line(0, y, w / 2, y + sign * w / 2 * slope, fade, .8);
    }
    for (let i = 1; i < 8; i++) {
      const x = i * pitch / (2 * slope);
      if (x > w * .32) break;
      const y = -w + pitch * (Math.round((325 + w) / pitch) + (i % 3 - 1) * 3 + i / 2);
      line(x - 4, y, x + 4, y, "#777");
      line(x, y - 4, x, y + 4, "#777");
    }
    ctx.restore();
  }
  function stack(x, y, scale, graph, count) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    for (let n = count; n >= 0; --n) {
      ctx.save();
      ctx.translate(0, n * (graph ? 15 : 24));
      ctx.transform(.866, graph ? -.5 : .5, graph ? .866 : -.866, .5, 0, 0);
      ctx.translate(-74, -100);
      const surface = ctx.createLinearGradient(0, 0, 148, 200);
      surface.addColorStop(0, n ? "#121212" : "#252525");
      surface.addColorStop(1, "#0d0d0d");
      ctx.fillStyle = surface;
      ctx.fillRect(0, 0, 148, 200);
      ctx.strokeStyle = n ? "#555" : "#858585";
      ctx.lineWidth = 1;
      ctx.strokeRect(0, 0, 148, 200);
      if (!n) {
        line(16, 19, 96, 19, "#aaa", 4);
        line(16, 28, 72, 28, "#777", 2);
        line(16, 38, 132, 38, "#555");
        for (const col of [16, 78]) {
          for (let j = 0; j < 22; j++) {
            if (graph && j < 12) continue;
            const v = 48 + j * 6;
            const len = j % 7 === 6 ? 30 : 54 - (j * 19 + col) % 7;
            line(col, v, col + len, v, j % 7 ? "#595959" : "#999", j % 7 ? 1 : 2);
          }
        }
        if (graph) {
          for (let j = 0; j < 5; j++) line(17, 50 + 14*j, 131, 50 + 14*j, "#393939");
          for (let i = 0; i < 110; i++) {
            const f = t => 102 - 45 * Math.exp(-(((t - 68) / 23) ** 2));
            line(19+i, f(i), 20+i, f(i+1), "#aaa", 1.4);
          }
          line(18, 48, 18, 106, "#777");
          line(18, 106, 132, 106, "#777");
        }
        line(68, 188, 80, 188, "#666");
      }
      ctx.restore();
    }
    ctx.restore();
  }
  const size = Math.min(1.24, w / 1240);
  if (w >= 900) {
    const inset = Math.min(.14 * w, (w - 620) / 2 - 151 * size);
    stack(inset, 294, size, false, 3);
    stack(w - inset, 337, size, true, 4);
  }
}
new ResizeObserver(drawPapers).observe(get("papers"));
