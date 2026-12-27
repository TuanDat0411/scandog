"use strict";
const $ = id => document.getElementById(id);
const video=$("video"), overlay=$("overlay"), ctx=overlay.getContext("2d");
const cloud=$("cloud"), paint=cloud.getContext("2d");
const modelBase="./models";
let reference=null, ready=false, active=false, generation=0, stream=null, movieUrl=null;
let mirrored=false, opening=false, points=[], yaw=.35, pitch=.18, drag=null;
const mobile=/Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
  (navigator.platform==="MacIntel" && navigator.maxTouchPoints>1);
let cpuFallback=false;
const viewport=$("viewport");
function fitFrame(){
  const vw=video.videoWidth,vh=video.videoHeight;
  if(!vw||!vh||!active){
    viewport.classList.remove("has-source");
    viewport.style.removeProperty("--source-ratio");
    viewport.style.removeProperty("--frame-max-width");
    return;
  }
  const ratio=vw/vh;
  const visibleHeight=window.visualViewport?.height||window.innerHeight;
  viewport.style.setProperty("--source-ratio",String(ratio));
  viewport.style.setProperty("--frame-max-width",Math.round(visibleHeight*.68*ratio+2)+"px");
  viewport.classList.add("has-source");
  const w=video.clientWidth,h=video.clientHeight;
  const scale=Math.min(w/vw,h/vh);
  if(!scale)return;
  if(overlay.width!==vw||overlay.height!==vh){overlay.width=vw;overlay.height=vh}
  overlay.style.width=vw*scale+"px";
  overlay.style.height=vh*scale+"px";
  overlay.style.left=(video.offsetLeft+(w-vw*scale)/2)+"px";
  overlay.style.top=(video.offsetTop+(h-vh*scale)/2)+"px";
}
video.addEventListener("loadedmetadata",fitFrame);
video.addEventListener("resize",fitFrame);
window.addEventListener("resize",fitFrame);
window.addEventListener("orientationchange",()=>requestAnimationFrame(fitFrame));
window.visualViewport?.addEventListener("resize",fitFrame);
if(typeof ResizeObserver!=="undefined")new ResizeObserver(fitFrame).observe(viewport);
function status(s){$("status").textContent=s}
const options=()=>new faceapi.TinyFaceDetectorOptions({inputSize:mobile?320:416,scoreThreshold:.5});
async function describe(source){
  const run=()=>faceapi.detectAllFaces(source,options()).withFaceLandmarks().withFaceDescriptors();
  try{return await run()}
  catch(error){
    if(!mobile||cpuFallback||faceapi.tf.getBackend()==="cpu")throw error;
    cpuFallback=true;
    await faceapi.tf.setBackend("cpu");await faceapi.tf.ready();
    status("Đang dùng chế độ tương thích điện thoại.");
    return await run();
  }
}
function isMe(descriptor){
  return reference && faceapi.euclideanDistance(reference,descriptor)<.5;
}
function updateMirror(){
  mirrored=!!stream && $("facing").value==="user" && $("mirror").checked;
  $("viewport").classList.toggle("mirrored",mirrored);
}
$("mirror").onchange=updateMirror;
function makePoints(box){
  const c=document.createElement("canvas");c.width=c.height=40;
  const g=c.getContext("2d",{willReadFrequently:true});
  g.drawImage(video,box.x,box.y,box.width,box.height,0,0,40,40);
  const data=g.getImageData(0,0,40,40).data;points=[];
  for(let y=0;y<40;y++)for(let x=0;x<40;x++){
    const i=(y*40+x)*4,nx=(x-19.5)/20,ny=(y-19.5)/20;
    if(nx*nx+ny*ny>1)continue;
    const r=data[i],g=data[i+1],b=data[i+2],l=(r*.2126+g*.7152+b*.0722)/255;
    points.push([nx,ny,(l-.5)*.55+.35*(1-nx*nx-ny*ny),r,g,b]);
  }
}
function drawCloud(){
  const w=cloud.clientWidth,h=cloud.clientHeight,d=Math.min(devicePixelRatio||1,2);
  if(cloud.width!==Math.round(w*d)||cloud.height!==Math.round(h*d)){
    cloud.width=Math.round(w*d);cloud.height=Math.round(h*d);
  }
  paint.setTransform(d,0,0,d,0,0);paint.clearRect(0,0,w,h);
  const cy=Math.cos(yaw),sy=Math.sin(yaw),cx=Math.cos(pitch),sx=Math.sin(pitch),scale=Math.min(w,h)*.38;
  const projected=points.map(([x,y,z,r,g,b])=>{
    const xx=x*cy+z*sy,zz=-x*sy+z*cy,yy=y*cx-zz*sx,zzz=y*sx+zz*cx,p=3/(3-zzz);
    return [w/2+xx*scale*p,h/2+yy*scale*p,zzz,r,g,b,p];
  }).sort((a,b)=>a[2]-b[2]);
  for(const [x,y,z,r,g,b,p] of projected){
    paint.fillStyle="rgb("+r+","+g+","+b+")";paint.beginPath();paint.arc(x,y,Math.max(1,1.65*p),0,Math.PI*2);paint.fill();
  }
  if(!points.length){paint.fillStyle="#7890a8";paint.textAlign="center";paint.font="13px system-ui";paint.fillText("Chờ dữ liệu hình ảnh",w/2,h/2)}
  requestAnimationFrame(drawCloud);
}
cloud.onpointerdown=e=>{drag=[e.clientX,e.clientY];cloud.setPointerCapture(e.pointerId)};
cloud.onpointermove=e=>{if(drag){yaw+=(e.clientX-drag[0])*.012;pitch+=(e.clientY-drag[1])*.012;drag=[e.clientX,e.clientY]}};
cloud.onpointerup=cloud.onpointercancel=()=>{drag=null};
$("reset").onclick=()=>{yaw=.35;pitch=.18};
requestAnimationFrame(drawCloud);
function stop(){
  active=false;generation++;points=[];
  fitFrame();
  stream?.getTracks().forEach(t=>t.stop());stream=null;
  video.pause();video.srcObject=null;video.removeAttribute("src");video.load();video.controls=false;
  if(movieUrl)URL.revokeObjectURL(movieUrl);movieUrl=null;updateMirror();
  ctx.clearRect(0,0,overlay.width,overlay.height);$("empty").hidden=false;$("stop").disabled=true;
  $("cameraBadge").classList.remove("on");$("cameraBadge").replaceChildren(document.createElement("i"),document.createTextNode(" Đang tắt"));
  $("result").textContent="Chưa quét";
}
function begin(){
  active=true;const id=++generation;$("empty").hidden=true;$("stop").disabled=false;
  fitFrame();
  $("cameraBadge").classList.add("on");$("cameraBadge").replaceChildren(document.createElement("i"),document.createTextNode(" Đang quét"));
  status("Đang quét khuôn mặt.");scan(id);
}
async function scan(id){
  if(!active||id!==generation)return;
  try{
    if(video.readyState>=2&&video.videoWidth){
      const faces=await describe(video);
      if(!active||id!==generation)return;
      const vw=video.videoWidth,vh=video.videoHeight;
      fitFrame();
      ctx.clearRect(0,0,vw,vh);let me=0,other=0;
      for(const face of faces){
        const box=face.detection.box,match=isMe(face.descriptor),label=match?"Con Người":"Con Chó";
        if(match)me++;else other++;
        ctx.save();if(mirrored){ctx.translate(vw,0);ctx.scale(-1,1)}
        ctx.strokeStyle=match?"#42dfc4":"#ffae62";ctx.lineWidth=4;ctx.strokeRect(box.x,box.y,box.width,box.height);
        ctx.restore();
        const x=mirrored?vw-box.x-box.width:box.x,size=Math.max(18,vw/35),y=Math.max(0,box.y-size-8);
        ctx.font="bold "+size+"px system-ui";ctx.fillStyle="#101827";ctx.fillRect(x,y,ctx.measureText(label).width+12,size+8);
        ctx.fillStyle="white";ctx.fillText(label,x+6,y+size);
      }
      if(faces.length)makePoints(faces[0].detection.box);else points=[];
      $("result").textContent=faces.length?"Con Người: "+me+" · Con Chó: "+other:"Chưa phát hiện khuôn mặt";
    }
  }catch(e){status("Lỗi quét: "+e.message)}
  if(active&&id===generation)setTimeout(()=>scan(id),250);
}
async function openCamera(){
  if(opening||!ready)return;
  stop();opening=true;$("start").disabled=true;$("facing").disabled=true;
  try{
    if(!navigator.mediaDevices?.getUserMedia)throw Error("Camera cần HTTPS hoặc localhost.");
    stream=await navigator.mediaDevices.getUserMedia({video:{
      facingMode:{ideal:$("facing").value},width:{ideal:640},height:{ideal:480}
    },audio:false});
    updateMirror();video.muted=true;video.playsInline=true;video.srcObject=stream;await video.play();begin();
  }catch(e){stop();status("Không mở được camera: "+e.message)}
  finally{opening=false;$("start").disabled=!ready;$("facing").disabled=false}
}
$("start").onclick=openCamera;
$("facing").onchange=()=>{if(stream)openCamera()};
$("movie").onchange=async e=>{
  const file=e.target.files[0];if(!file||!ready)return;
  stop();
  try{movieUrl=URL.createObjectURL(file);video.src=movieUrl;video.controls=true;await video.play();begin()}
  catch(err){stop();status("Không mở được video: "+err.message)}
  finally{e.target.value=""}
};
$("stop").onclick=()=>{stop();status("Đã dừng quét.")};
$("retry").onclick=()=>location.reload();
function withTimeout(promise, milliseconds, message){
  let timer;
  return Promise.race([
    promise,
    new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(message)),milliseconds)})
  ]).finally(()=>clearTimeout(timer));
}
(async()=>{
  try{
    if(typeof faceapi==="undefined")throw Error("Không tải được thư viện.");
    status("Đang tải mô hình từ website…");
    await withTimeout(Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri(modelBase),
      faceapi.nets.faceLandmark68Net.loadFromUri(modelBase),
      faceapi.nets.faceRecognitionNet.loadFromUri(modelBase)
    ]),90000,"Tải mô hình quá thời gian. Kiểm tra thư mục models.");
    status("Đang đọc ảnh mẫu…");
    const img=await withTimeout(faceapi.fetchImage("./reference.webp"),45000,"Tải ảnh quá thời gian.");
    const faces=await describe(img);
    if(faces.length!==1)throw Error("reference.webp phải có đúng một khuôn mặt rõ.");
    reference=faces[0].descriptor;ready=true;

    for(const id of ["start","movie"])$(id).disabled=false;
    status("Sẵn sàng quét.");
  }catch(e){$("retry").hidden=false;status("Không khởi động được. Kiểm tra models, vendor và reference.webp. "+e.message)}
})();
