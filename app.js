"use strict";
const $ = id => document.getElementById(id);
const video = $("video"), overlay = $("overlay"), ctx = overlay.getContext("2d");
const cloud = $("cloud"), paint = cloud.getContext("2d");
const storageKey = "pawscan-registry-v1";
let detector, embedder, stream, active = false, session = 0, latestDog = null;
let points = [], yaw = .35, pitch = .18, drag = null;
let records = [];
try {
  const saved = JSON.parse(localStorage.getItem(storageKey) || "[]");
  if (Array.isArray(saved)) records = saved.filter(r => typeof r.name === "string" && Array.isArray(r.vector));
} catch { /* Storage may be unavailable. */ }
function status(message) { $("status").textContent = message; }
function persist(next) {
  localStorage.setItem(storageKey, JSON.stringify(next));
  records = next;
  renderRecords();
}
function renderRecords() {
  const groups = new Map();
  for (const r of records) groups.set(r.name, (groups.get(r.name) || 0) + 1);
  $("dogs").replaceChildren();
  for (const [name, count] of groups) {
    const li = document.createElement("li");
    const avatar = document.createElement("span");
    avatar.className = "dog-avatar"; avatar.textContent = name[0].toUpperCase();
    const title = document.createElement("span");
    title.className = "dog-name"; title.textContent = name + " · " + count + " ảnh";
    const remove = document.createElement("button");
    remove.className = "remove"; remove.textContent = "Xóa";
    remove.setAttribute("aria-label", "Xóa hồ sơ " + name);
    remove.onclick = () => {
      try { persist(records.filter(r => r.name !== name)); status("Đã xóa hồ sơ " + name + "."); }
      catch { status("Không thể cập nhật bộ nhớ trình duyệt."); }
    };
    li.append(avatar, title, remove); $("dogs").append(li);
  }
  $("count").textContent = groups.size + " hồ sơ";
  $("noDogs").hidden = groups.size > 0;
}
renderRecords();
function crop(source, box) {
  const sw = source.videoWidth || source.naturalWidth || source.width;
  const sh = source.videoHeight || source.naturalHeight || source.height;
  let [x, y, w, h] = box || [0, 0, sw, sh];
  const right = Math.min(sw, x + w), bottom = Math.min(sh, y + h);
  x = Math.max(0, x); y = Math.max(0, y);
  if (right <= x || bottom <= y) throw Error("Vùng ảnh không hợp lệ.");
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 224;
  canvas.getContext("2d").drawImage(source, x, y, right-x, bottom-y, 0, 0, 224, 224);
  return canvas;
}
function features(canvas) {
  return tf.tidy(() => Array.from(embedder.infer(canvas, true).dataSync()));
}
function similarity(a, b) {
  if (a.length !== b.length) return -1;
  let ab = 0, aa = 0, bb = 0;
  for (let i=0; i<a.length; i++) { ab += a[i]*b[i]; aa += a[i]*a[i]; bb += b[i]*b[i]; }
  return ab / (Math.sqrt(aa*bb) || 1);
}
function identify(canvas) {
  if (!records.length) return null;
  const v = features(canvas), scores = new Map();
  for (const r of records) scores.set(r.name, Math.max(scores.get(r.name) ?? -1, similarity(v, r.vector)));
  const ranked = [...scores].sort((a,b) => b[1]-a[1]);
  return ranked[0][1] >= .88 && (ranked.length === 1 || ranked[0][1]-ranked[1][1] >= .025) ? ranked[0][0] : null;
}
function makePoints(source, box) {
  const c = document.createElement("canvas"); c.width = c.height = 44;
  const g = c.getContext("2d", {willReadFrequently:true});
  g.drawImage(source, ...box, 0, 0, 44, 44);
  const data = g.getImageData(0,0,44,44).data;
  points = [];
  for (let y=0;y<44;y++) for (let x=0;x<44;x++) {
    const i=(y*44+x)*4, nx=(x-21.5)/22, ny=(y-21.5)/22;
    if (nx*nx+ny*ny>1) continue;
    const r=data[i], green=data[i+1], b=data[i+2];
    const l=(r*.2126+green*.7152+b*.0722)/255;
    points.push([nx,ny,(l-.5)*.55+.35*(1-nx*nx-ny*ny),r,green,b]);
  }
}
function drawCloud() {
  const w=cloud.clientWidth,h=cloud.clientHeight,d=Math.min(devicePixelRatio||1,2);
  if (cloud.width!==Math.round(w*d) || cloud.height!==Math.round(h*d)) {
    cloud.width=Math.round(w*d); cloud.height=Math.round(h*d);
  }
  paint.setTransform(d,0,0,d,0,0); paint.clearRect(0,0,w,h);
  const cy=Math.cos(yaw),sy=Math.sin(yaw),cx=Math.cos(pitch),sx=Math.sin(pitch),scale=Math.min(w,h)*.38;
  const projected=points.map(([x,y,z,r,g,b])=>{
    const xx=x*cy+z*sy, zz=-x*sy+z*cy, yy=y*cx-zz*sx, zzz=y*sx+zz*cx, p=3/(3-zzz);
    return [w/2+xx*scale*p,h/2+yy*scale*p,zzz,r,g,b,p];
  }).sort((a,b)=>a[2]-b[2]);
  for (const [x,y,z,r,g,b,p] of projected) {
    paint.fillStyle="rgb("+r+","+g+","+b+")"; paint.beginPath();
    paint.arc(x,y,Math.max(1,1.65*p),0,Math.PI*2); paint.fill();
  }
  if (!points.length) {
    paint.fillStyle="#7890a8"; paint.textAlign="center"; paint.font="13px system-ui";
    paint.fillText("Chờ dữ liệu camera",w/2,h/2);
  }
  requestAnimationFrame(drawCloud);
}
cloud.onpointerdown=e=>{drag=[e.clientX,e.clientY];cloud.setPointerCapture(e.pointerId);};
cloud.onpointermove=e=>{
  if (!drag) return;
  yaw+=(e.clientX-drag[0])*.012; pitch+=(e.clientY-drag[1])*.012; drag=[e.clientX,e.clientY];
};
cloud.onpointerup=cloud.onpointercancel=()=>{drag=null;};
$("reset").onclick=()=>{yaw=.35;pitch=.18;};
requestAnimationFrame(drawCloud);
function setCamera(on) {
  $("empty").hidden=on; $("cameraBadge").classList.toggle("on",on);
  $("cameraBadge").replaceChildren(Object.assign(document.createElement("i"),{}), document.createTextNode(on?" Đang quét":" Đang tắt"));
  $("start").disabled=on || !detector || !embedder;
  $("stop").disabled=!on;
}
async function scan(id) {
  if (!active || id!==session) return;
  try {
    if (video.readyState>=2) {
      const predictions=(await detector.detect(video)).filter(p=>
        ["person","dog"].includes(p.class) && p.score>=.55).sort((a,b)=>b.score-a.score);
      if (!active || id!==session) return;
      const rect=$("viewport").getBoundingClientRect();
      const vw=video.videoWidth,vh=video.videoHeight,scale=Math.min(rect.width/vw,rect.height/vh);
      overlay.width=vw; overlay.height=vh;
      overlay.style.width=vw*scale+"px"; overlay.style.height=vh*scale+"px";
      overlay.style.left=(rect.width-vw*scale)/2+"px"; overlay.style.top=(rect.height-vh*scale)/2+"px";
      ctx.clearRect(0,0,vw,vh); latestDog=null;
      const labels=[];
      for (const p of predictions) {
        const [x,y,w,h]=p.bbox;
        let label=p.class==="person"?"Người":"Chó";
        if (p.class==="dog") {
          const c=crop(video,p.bbox);
          if (!latestDog) latestDog=c;
          label+=" · "+(identify(c)||"Chưa xác định");
        }
        labels.push(label);
        ctx.strokeStyle=p.class==="person"?"#67baff":"#42dfc4";ctx.lineWidth=3;
        ctx.strokeRect(x,y,w,h);
        const size=Math.max(16,vw/35),caption=label+" "+Math.round(p.score*100)+"%";
        ctx.font="bold "+size+"px system-ui";
        const tw=ctx.measureText(caption).width,ty=Math.max(0,y-size-8);
        ctx.fillStyle="#101827";ctx.fillRect(x,ty,tw+10,size+8);
        ctx.fillStyle="white";ctx.fillText(caption,x+5,ty+size);
      }
      if (predictions.length) makePoints(video,predictions[0].bbox); else points=[];
      $("result").textContent=labels.join(" | ")||"Chưa thấy người hoặc chó rõ ràng";
      $("capture").disabled=!latestDog;
    }
  } catch (e) { status("Lỗi xử lý ảnh: "+e.message); }
  if (active && id===session) setTimeout(()=>scan(id),350);
}
$("start").onclick=async()=>{
  $("start").disabled=true;
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw Error("Camera cần HTTPS hoặc localhost.");
    stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:"environment"},audio:false});
    video.srcObject=stream; await video.play();
    active=true; const id=++session; setCamera(true); status("Camera đang hoạt động."); scan(id);
  } catch(e) {
    stream?.getTracks().forEach(t=>t.stop()); stream=null; video.srcObject=null;
    $("start").disabled=false; status("Không mở được camera: "+e.message);
  }
};
$("stop").onclick=()=>{
  active=false; session++; stream?.getTracks().forEach(t=>t.stop());stream=null;video.srcObject=null;
  ctx.clearRect(0,0,overlay.width,overlay.height); points=[];latestDog=null;
  $("capture").disabled=true; $("result").textContent="Chưa có kết quả";
  setCamera(false);status("Camera đã tắt.");
};
function enroll(canvas) {
  const name=$("name").value.trim();
  if (!name) throw Error("Hãy nhập tên chó trước.");
  persist([...records,{name,vector:features(canvas)}]);
  status("Đã thêm ảnh cho "+name+"."); $("name").value="";
}
$("photo").onchange=async e=>{
  const file=e.target.files[0]; if (!file) return;
  const url=URL.createObjectURL(file);
  try {
    if (!$("name").value.trim()) throw Error("Hãy nhập tên chó trước.");
    status("Đang xử lý ảnh…");
    const img=new Image();img.src=url;await img.decode();
    const dogs=(await detector.detect(img)).filter(p=>p.class==="dog" && p.score>=.55).sort((a,b)=>b.score-a.score);
    if (!dogs.length) throw Error("Không phát hiện chó rõ trong ảnh.");
    enroll(crop(img,dogs[0].bbox));
  } catch(err) { status("Không thêm được ảnh: "+err.message); }
  finally { URL.revokeObjectURL(url);e.target.value=""; }
};
$("capture").onclick=()=>{
  try { if (latestDog) enroll(latestDog); }
  catch(e) { status("Không lưu được hồ sơ: "+e.message); }
};
(async()=>{
  try {
    if (typeof tf==="undefined" || typeof cocoSsd==="undefined" || typeof mobilenet==="undefined")
      throw Error("Không tải được thư viện CDN.");
    await tf.ready();
    detector=await cocoSsd.load({base:"lite_mobilenet_v2"});
    embedder=await mobilenet.load({version:2,alpha:1.0});
    $("start").disabled=false; $("photo").disabled=false; status("Mô hình đã sẵn sàng.");
  } catch(e) { status("Không tải được mô hình. Kiểm tra Internet và tải lại trang. "+e.message); }
})();
