"use strict";
const $ = id => document.getElementById(id);
const video = $("video"), overlay = $("overlay"), ctx = overlay.getContext("2d");
const cloud = $("cloud"), paint = cloud.getContext("2d");
const key = "pawscan-personal-face-v1";
const modelBase = "https://cdn.jsdelivr.net/gh/justadudewhohacks/face-api.js@master/weights";
const threshold = 0.5;
let samples = [], ready = false, active = false, generation = 0;
let stream = null, movieUrl = null, lastFaces = [], points = [];
let yaw = .35, pitch = .18, drag = null;
try {
  const stored = JSON.parse(localStorage.getItem(key) || "[]");
  if (Array.isArray(stored)) samples = stored.filter(a => Array.isArray(a) && a.length === 128 && a.every(Number.isFinite));
} catch { /* Storage may be unavailable. */ }
function status(s) { $("status").textContent = s; }
function updateProfile() {
  $("count").textContent = samples.length ? samples.length + " mẫu mặt" : "Chưa đăng ký";
  $("clear").disabled = !samples.length;
}
function save(next) {
  localStorage.setItem(key, JSON.stringify(next));
  samples = next; updateProfile();
}
updateProfile();
const options = () => new faceapi.TinyFaceDetectorOptions({inputSize: 416, scoreThreshold: .5});
async function describe(source) {
  return await faceapi.detectAllFaces(source, options()).withFaceLandmarks().withFaceDescriptors();
}
function isMe(descriptor) {
  return samples.some(a => faceapi.euclideanDistance(new Float32Array(a), descriptor) < threshold);
}
function enroll(faces) {
  if (faces.length !== 1) throw Error("Cần đúng một khuôn mặt rõ trong ảnh.");
  if (samples.length >= 20) throw Error("Tối đa 20 mẫu. Hãy xóa hồ sơ để tạo lại.");
  save([...samples, Array.from(faces[0].descriptor)]);
  status("Đã lưu mẫu khuôn mặt của bạn trên trình duyệt.");
}
$("photo").onchange = async e => {
  const file = e.target.files[0]; if (!file) return;
  const url = URL.createObjectURL(file);
  try {
    status("Đang đọc ảnh…");
    const img = new Image(); img.src = url; await img.decode();
    enroll(await describe(img));
  } catch (err) { status("Không đăng ký được: " + err.message); }
  finally { URL.revokeObjectURL(url); e.target.value = ""; }
};
$("capture").onclick = () => {
  try { enroll(lastFaces); } catch (e) { status(e.message); }
};
$("clear").onclick = () => {
  if (!confirm("Xóa tất cả mẫu khuôn mặt trên trình duyệt này?")) return;
  try { save([]); status("Đã xóa hồ sơ."); } catch (e) { status(e.message); }
};
function makePoints(box) {
  const c = document.createElement("canvas"); c.width = c.height = 44;
  const g = c.getContext("2d", {willReadFrequently:true});
  g.drawImage(video, box.x, box.y, box.width, box.height, 0, 0, 44, 44);
  const data = g.getImageData(0,0,44,44).data; points = [];
  for (let y=0;y<44;y++) for (let x=0;x<44;x++) {
    const i=(y*44+x)*4, nx=(x-21.5)/22, ny=(y-21.5)/22;
    if (nx*nx+ny*ny>1) continue;
    const r=data[i], b=data[i+2], green=data[i+1];
    const l=(r*.2126+green*.7152+b*.0722)/255;
    points.push([nx,ny,(l-.5)*.55+.35*(1-nx*nx-ny*ny),r,green,b]);
  }
}
function drawCloud() {
  const w=cloud.clientWidth,h=cloud.clientHeight,d=Math.min(devicePixelRatio||1,2);
  if (cloud.width!==Math.round(w*d)||cloud.height!==Math.round(h*d)) {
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
    paint.fillText("Chờ dữ liệu hình ảnh",w/2,h/2);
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
function stop() {
  active=false; generation++; lastFaces=[]; points=[];
  stream?.getTracks().forEach(t=>t.stop()); stream=null;
  video.pause(); video.srcObject=null; video.removeAttribute("src"); video.load();
  if (movieUrl) URL.revokeObjectURL(movieUrl); movieUrl=null;
  video.controls=false; ctx.clearRect(0,0,overlay.width,overlay.height);
  $("empty").hidden=false; $("stop").disabled=true; $("capture").disabled=true;
  $("cameraBadge").classList.remove("on");
  $("cameraBadge").replaceChildren(document.createElement("i"),document.createTextNode(" Đang tắt"));
  $("result").textContent="Chưa quét";
}
function begin() {
  active=true; const id=++generation; $("empty").hidden=true; $("stop").disabled=false;
  $("cameraBadge").classList.add("on");
  $("cameraBadge").replaceChildren(document.createElement("i"),document.createTextNode(" Đang quét"));
  status(samples.length ? "Đang đối chiếu khuôn mặt." : "Chưa có hồ sơ của bạn. Hãy đăng ký trước.");
  scan(id);
}
async function scan(id) {
  if (!active || id!==generation) return;
  try {
    if (video.readyState>=2 && video.videoWidth) {
      const faces=await describe(video);
      if (!active || id!==generation) return;
      lastFaces=faces;
      $("capture").disabled=faces.length!==1 || !stream;
      const vw=video.videoWidth,vh=video.videoHeight,rect=$("viewport").getBoundingClientRect();
      const scale=Math.min(rect.width/vw,rect.height/vh);
      overlay.width=vw; overlay.height=vh;
      overlay.style.width=vw*scale+"px"; overlay.style.height=vh*scale+"px";
      overlay.style.left=(rect.width-vw*scale)/2+"px"; overlay.style.top=(rect.height-vh*scale)/2+"px";
      ctx.clearRect(0,0,vw,vh);
      let me=0, other=0;
      for (const face of faces) {
        const box=face.detection.box, match=samples.length>0 && isMe(face.descriptor);
        const label=!samples.length?"Chưa có hồ sơ":match?"Con Người":"Con Chó";
        if (samples.length) { if(match) me++; else other++; }
        ctx.strokeStyle=match?"#42dfc4":"#ffae62"; ctx.lineWidth=4;
        ctx.strokeRect(box.x,box.y,box.width,box.height);
        const size=Math.max(18,vw/35), y=Math.max(0,box.y-size-8);
        ctx.font="bold "+size+"px system-ui"; ctx.fillStyle="#101827";
        ctx.fillRect(box.x,y,ctx.measureText(label).width+12,size+8);
        ctx.fillStyle="white";ctx.fillText(label,box.x+6,y+size);
      }
      if (faces.length) makePoints(faces[0].detection.box); else points=[];
      $("result").textContent=!samples.length?"Hãy đăng ký mặt bạn":faces.length?
        "Con Người: "+me+" · Con Chó: "+other:"Chưa phát hiện khuôn mặt";
    }
  } catch (e) { status("Lỗi quét: "+e.message); }
  if (active && id===generation) setTimeout(()=>scan(id),250);
}
$("start").onclick=async()=>{
  stop(); $("start").disabled=true;
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw Error("Camera cần HTTPS hoặc localhost.");
    stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:"user"},audio:false});
    video.srcObject=stream; await video.play(); begin();
  } catch(e) { stop(); status("Không mở được camera: "+e.message); }
  finally { $("start").disabled=!ready; }
};
$("movie").onchange=async e=>{
  const file=e.target.files[0]; if (!file) return;
  stop();
  try {
    movieUrl=URL.createObjectURL(file); video.src=movieUrl; video.controls=true;
    await video.play(); begin();
  } catch(err) { stop(); status("Không mở được video: "+err.message); }
  finally { e.target.value=""; }
};
$("stop").onclick=()=>{stop();status("Đã dừng quét.");};
(async()=>{
  try {
    if (typeof faceapi==="undefined") throw Error("Không tải được thư viện.");
    await Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri(modelBase),
      faceapi.nets.faceLandmark68Net.loadFromUri(modelBase),
      faceapi.nets.faceRecognitionNet.loadFromUri(modelBase)
    ]);
    ready=true;
    for (const id of ["start","photo","movie"]) $(id).disabled=false;
    status("Mô hình sẵn sàng. Hãy đăng ký mặt bạn.");
  } catch(e) { status("Không tải được mô hình. Kiểm tra Internet và tải lại trang. "+e.message); }
})();
