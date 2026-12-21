const get=id=>document.getElementById(id);
const tour=[
 ["Import","import","Bring an article into your library.","Upload a PDF, HTML or XML file, or paste a DOI or public link. For arXiv and Hugging Face papers, Digest looks for the original TeX first."],
 ["Articles","article","Keep figures with the text.","Save a public article as a searchable PDF. Read source shows captured figures offline, right beside the passages that explain them."],
 ["Study guide","guide","Find the main ideas first.","Start with key passages offline. Build a paper guide with your model to trace claims to quotations and separate reported limitations from questions worth asking."],
 ["Annotate","notes","Keep the thought with the passage.","Select text to highlight, underline or add a comment. Search the notebook and jump straight back to the passage."],
 ["Draw","sketch","Draw directly on the paper.","Use Excalidraw to circle a figure, connect ideas with arrows or add a text box. Select a drawing to move, resize or edit it."],
 ["Notebook","drawing","Give your notes some room.","Expand the margin for diagrams. Write notes with Markdown and equations, then export a Markdown notebook or an annotated PDF."],
 ["Research canvas","board","Connect ideas across papers.","Clip a figure or send a passage to a shared canvas. Arrange the pieces, sketch connections and follow a source link back to its page."],
 ["Ask","read","Check the evidence.","Turn on Research for up to three extra searches within a paper. Ask follow-ups, open cited pages or start a separate chat to compare papers."],
 ["Quiz","quiz","Test what stuck.","Generate questions from the paper, submit your answers and revisit the source for anything you missed."],
 ["GitHub","archive","Keep a record of what you learned.","Add a takeaway and preview the files before saving. Save the index, guide and notes in one repository you own. Restore an index later without repeating the analysis."]
];
let index = 1;
const viewer = get("viewer");
const reduceTurns = matchMedia("(prefers-reduced-motion: reduce)");
const buttons = tour.map(([name], i) => {
  const button = document.createElement("button");
  button.textContent = name;
  button.onclick = () => show(i);
  get("steps").append(button);
  return button;
});

// Decode before changing the visible sheet so a slow image never flashes blank.
const pages = tour.map(([, file]) => {
  const image = new Image();
  image.src = "assets/" + file + ".png";
  return image;
});
let turn, request = 0;
function cancelTurn() {
  if (!turn) return;
  cancelAnimationFrame(turn.frame);
  turn.layer.remove();
  turn = null;
}

function snapshot(image, viewport) {
  const rect = image.getBoundingClientRect();
  const copy = image.cloneNode();
  copy.removeAttribute("id");
  copy.alt = "";
  Object.assign(copy.style, {
    position: "absolute", width: rect.width + "px", height: rect.height + "px",
    left: (rect.left - viewport.left) + "px", top: (rect.top - viewport.top) + "px",
    objectFit: "contain", filter: getComputedStyle(image).filter
  });
  return copy;
}

function flip(viewport, front, under, backwards) {
  const { width, height } = viewport.getBoundingClientRect();
  if (!width || !height) return;
  const layer = document.createElement("div");
  layer.className = "page-turn";
  layer.setAttribute("aria-hidden", "true");
  layer.innerHTML = '<div class="page-shadow"></div><div class="page-face"><div class="page-back"></div><div class="page-crease"></div></div>';
  const [shadow, face] = layer.children;
  const [back, crease] = face.children;
  if (under) layer.prepend(under);
  face.prepend(front);
  back.append(front.cloneNode());
  viewport.append(layer);
  turn = { layer, frame: 0 };

  // Reflect the turned portion across x + slope*y = offset. Both sides of
  // the sheet meet at that line, even on a cropped or zoomed mobile view.
  const slope = .24;
  const factor = 2 / (1 + slope * slope);
  const angle = Math.atan(slope);
  const span = width + slope * height;
  const start = performance.now();
  const duration = width < 540 ? 530 : 680;
  function paint(now) {
    const t = Math.max(0, Math.min(1, (now - start) / duration));
    const eased = t * t * (3 - 2 * t);
    const offset = span * (backwards ? eased : 1 - eased);
    const bottom = offset - slope * height;
    face.style.clipPath = 'polygon(0 0,' + offset + 'px 0,' + bottom + 'px 100%,0 100%)';
    back.style.transform = 'matrix(' + [1-factor, -factor*slope, -factor*slope, factor-1,
      factor*offset, factor*slope*offset].join(",") + ')';
    crease.style.transform = shadow.style.transform =
      'translateX(' + offset + 'px) rotate(' + angle + 'rad)';
    shadow.style.opacity = Math.sin(Math.PI * t);
    if (t < 1) turn.frame = requestAnimationFrame(paint);
    else cancelTurn();
  }
  paint(start);
}

function show(i, animate = true) {
  const next = (i + tour.length) % tour.length;
  const ticket = ++request;
  const image = viewer.open ? get("slide") : get("shot");
  const viewport = image.closest(".page-window");
  const backwards = i < index;
  function commit() {
    if (ticket !== request) return;
    cancelTurn();
    const rect = viewport.getBoundingClientRect();
    const moving = animate && next !== index && !reduceTurns.matches && rect.width > 0;
    const old = moving && snapshot(image, rect);
    index = next;
    const [, , title, description] = tour[index];
    buttons.forEach((b, n) => b.setAttribute("aria-pressed", String(n === index)));
    for (const img of [get("shot"), get("slide")]) {
      img.src = pages[index].src;
      img.alt = "Digest example. " + description;
    }
    get("feature").textContent = get("tour-heading").textContent = title;
    get("detail").textContent = get("explain").textContent = description;
    get("step-count").textContent = get("page-count").textContent = (index + 1) + " / " + tour.length;
    const box = document.querySelector(".enlarge");
    box.scrollLeft = ["import","archive"].includes(tour[index][1]) ? (box.scrollWidth - box.clientWidth) / 2 : tour[index][1] === "article" ? 0 : box.scrollWidth;
    if (moving) flip(viewport, backwards ? snapshot(image, rect) : old, backwards ? old : null, backwards);
  }
  if (!animate || pages[next].complete) commit();
  else pages[next].decode().then(commit, () => { if (ticket === request) cancelTurn(); });
}

function openTour(i) {
  viewer.showModal();
  show(i, false);
}
get("watch").onclick = () => openTour(0);
get("expand").onclick = get("open-shot").onclick = () => openTour(index);
get("prev").onclick = get("page-back").onclick = () => show(index - 1);
get("next").onclick = get("page-forward").onclick = () => show(index + 1);
get("close").onclick = () => viewer.close();
viewer.onclose = () => { ++request; cancelTurn(); };
viewer.onclick = event => { if (event.target === viewer) viewer.close(); };
viewer.onkeydown = get("tour").onkeydown = event => {
  if (!["ArrowRight", "ArrowLeft"].includes(event.key)) return;
  event.preventDefault();
  show(index + (event.key === "ArrowRight" ? 1 : -1));
  if (get("steps").contains(event.target)) buttons[index].focus({preventScroll:true});
};
// Only the inline preview captures swipes. The enlarged page remains pannable.
const preview = get("open-shot");
let swipeStart;
preview.addEventListener("pointerdown", event => {
  if (event.isPrimary && event.pointerType === "touch") {
    swipeStart = { x: event.clientX, y: event.clientY };
  }
});
preview.addEventListener("pointercancel", () => { swipeStart = null; });
preview.addEventListener("pointerup", event => {
  if (!swipeStart || !event.isPrimary) return;
  const dx = event.clientX - swipeStart.x;
  const dy = event.clientY - swipeStart.y;
  swipeStart = null;
  if (Math.abs(dx) < Math.max(44, 1.5 * Math.abs(dy))) return;
  show(index + (dx < 0 ? 1 : -1));
  // Suppress only the synthetic click following this gesture.
  const suppress = click => {
    if (click.detail > 0) click.stopImmediatePropagation();
  };
  preview.addEventListener("click", suppress, {capture:true, once:true});
  setTimeout(() => preview.removeEventListener("click", suppress, true), 250);
});
window.addEventListener("resize", cancelTurn);
reduceTurns.addEventListener("change", cancelTurn);
show(index, false);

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
 mac?"Check About This Mac for your chip. This PKG is unsigned and unnotarized. macOS may block it because Apple cannot verify the publisher.":
 windows?"For 64-bit Windows. This preview is unsigned and SmartScreen may display a warning.":
 "For Ubuntu 22.04+, Debian 12+ and compatible x86-64 desktops with a DEB installer.";
 get("install").textContent=source?"Extract the ZIP and open a terminal in the Digest folder. Run these commands and open the local address shown.":
 mac?"Open the PKG, then launch Digest from Applications. If macOS blocks the installer, review Apple’s guidance below or choose the source download.":
 windows?"Run the EXE and choose Open Digest when setup finishes. Reopen it from the Start menu. Keep the console open while reading.":
 "Open the DEB in your software installer and click Install. Launch Digest from Applications and keep its terminal open while reading.";
 get("mac-help").hidden=source||!mac;
 get("guide-os").textContent=label;
 document.querySelector("#start pre")?.remove();
 if(source){
 const pre=document.createElement("pre");pre.textContent="corepack enable\npnpm install --frozen-lockfile\npnpm dev";get("install").after(pre);
 }
 info.innerHTML="<h3>"+label+"</h3><p>"+note+"</p>";
 if(!release){info.insertAdjacentHTML("beforeend",'<a class="textlink" href="https://github.com/mallikaakash/digest">Get source on GitHub ↗</a>');return}
 const link=document.createElement("a");link.className="btn primary";link.href=release.url||"downloads/"+release.filename;link.download=release.filename;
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
 checks.innerHTML='<small>v'+release.version+' · '+release.filename.split(".").pop().toUpperCase()+'</small><a href="'+(release.url||"downloads/"+release.filename)+'.sha256" download>SHA-256</a><a href="#start">Setup instructions ↓</a>';
 info.append(checks);
 checks.lastElementChild.onclick=()=>activateStep(0);
}
const guideSteps = [...document.querySelectorAll("#start li")];
function activateStep(index) {
  guideSteps.forEach((item, i) => {
    const selected = index === i;
    item.querySelector("button").setAttribute("aria-expanded", String(selected));
    const panel = item.querySelector(".instruction");
    panel.inert = !selected;
    panel.setAttribute("aria-hidden", String(!selected));
  });
  get("guide-art").dataset.step = index;
}
guideSteps.forEach((item, i) => {
  const button = item.querySelector("button");
  button.onclick = () => activateStep(i);
  button.onkeydown = event => {
    const delta = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!delta) return;
    event.preventDefault();
    const next = (i + delta + guideSteps.length) % guideSteps.length;
    guideSteps[next].querySelector("button").focus();
    activateStep(next);
  };
});
activateStep(0);
const device=navigator.userAgentData?.platform||navigator.platform;
selectOS(/Win/i.test(device)?"win32-x64":/Linux/i.test(device)&&!/Android/i.test(navigator.userAgent)?"linux-x64":"darwin-arm64");


// Touch feedback never delays navigation or intercepts the first tap.
document.addEventListener("pointerdown", event => {
  if (event.pointerType !== "touch") return;
  const control = event.target.closest(".btn,.git,.controls button,#platforms button,.steps button");
  if (!control) return;
  control.classList.add("filling");
  setTimeout(() => control.classList.remove("filling"), 560);
});

get("year").textContent = new Date().getFullYear();
get("footer-version").textContent = releases.length ? "v" + releases[0].version : "";
function revealPrivacy() {
  if (location.hash !== "#privacy") return;
  activateStep(3);
  const details = get("privacy");
  details.open = true;
  details.scrollIntoView({block:"center"});
}
get("privacy-link").addEventListener("click", revealPrivacy);
window.addEventListener("hashchange", revealPrivacy);
revealPrivacy();
