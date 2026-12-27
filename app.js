"use strict";
const $ = id => document.getElementById(id);
const video=$("video"), overlay=$("overlay"), ctx=overlay.getContext("2d");
const cloud=$("cloud"), paint=cloud.getContext("2d");
const modelBase="https://cdn.jsdelivr.net/gh/justadudewhohacks/face-api.js@master/weights";
let reference=null, ready=false, active=false, generation=0, stream=null, movieUrl=null;
let mirrored=false, opening=false, points=[], yaw=.35, pitch=.18, drag=null;
function status(s){$("status").textContent=s}
const options=()=>new faceapi.TinyFaceDetectorOptions({inputSize:416,scoreThreshold:.5});
async function describe(source){
  return await faceapi.detectAllFaces(source,options()).withFaceLandmarks().withFaceDescriptors();
}
function isMe(descriptor){
  return reference && faceapi.euclideanDistance(reference,descriptor)<.5;
}
function updateMirror(){
  mirrored=!!stream && $("facing").value==="user" && $("mirror").checked;
  $("viewport").classList.toggle("mirrored",mirrored);
}
$("mirror").onchange=updateMirror;
function glasses(landmarks){
  if(!$("glasses").checked)return;
  const center=eye=>eye.reduce((p,q)=>({x:p.x+q.x/eye.length,y:p.y+q.y/eye.length}),{x:0,y:0});
  const eyes=[center(landmarks.getLeftEye()),center(landmarks.getRightEye())].sort((a,b)=>a.x-b.x);
  const [a,b]=eyes,d=Math.hypot(b.x-a.x,b.y-a.y);
  if(d<5)return;
  ctx.save();ctx.translate((a.x+b.x)/2,(a.y+b.y)/2);ctx.rotate(Math.atan2(b.y-a.y,b.x-a.x));
  ctx.strokeStyle="#1d2634";ctx.lineWidth=Math.max(2,d*.065);ctx.fillStyle="rgba(37,83,121,.24)";
  const w=d*.82,h=d*.52;
  for(const x of [-d/2,d/2]){
    ctx.beginPath();
    if(ctx.roundRect)ctx.roundRect(x-w/2,-h/2,w,h,Math.min(w,h)*.22);
    else ctx.rect(x-w/2,-h/2,w,h);
    ctx.fill();ctx.stroke();
  }
  ctx.beginPath();ctx.moveTo(-d*.09,0);ctx.quadraticCurveTo(0,-h*.2,d*.09,0);ctx.stroke();
  ctx.beginPath();ctx.moveTo(-d/2-w/2,0);ctx.lineTo(-d*.99,-h*.15);
  ctx.moveTo(d/2+w/2,0);ctx.lineTo(d*.99,-h*.15);ctx.stroke();ctx.restore();
}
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
  stream?.getTracks().forEach(t=>t.stop());stream=null;
  video.pause();video.srcObject=null;video.removeAttribute("src");video.load();video.controls=false;
  if(movieUrl)URL.revokeObjectURL(movieUrl);movieUrl=null;updateMirror();
  ctx.clearRect(0,0,overlay.width,overlay.height);$("empty").hidden=false;$("stop").disabled=true;
  $("cameraBadge").classList.remove("on");$("cameraBadge").replaceChildren(document.createElement("i"),document.createTextNode(" Đang tắt"));
  $("result").textContent="Chưa quét";
}
function begin(){
  active=true;const id=++generation;$("empty").hidden=true;$("stop").disabled=false;
  $("cameraBadge").classList.add("on");$("cameraBadge").replaceChildren(document.createElement("i"),document.createTextNode(" Đang quét"));
  status("Đang quét khuôn mặt.");scan(id);
}
async function scan(id){
  if(!active||id!==generation)return;
  try{
    if(video.readyState>=2&&video.videoWidth){
      const faces=await describe(video);
      if(!active||id!==generation)return;
      const vw=video.videoWidth,vh=video.videoHeight,rect=$("viewport").getBoundingClientRect();
      const scale=Math.min(rect.width/vw,rect.height/vh);
      overlay.width=vw;overlay.height=vh;overlay.style.width=vw*scale+"px";overlay.style.height=vh*scale+"px";
      overlay.style.left=(rect.width-vw*scale)/2+"px";overlay.style.top=(rect.height-vh*scale)/2+"px";
      ctx.clearRect(0,0,vw,vh);let me=0,other=0;
      for(const face of faces){
        const box=face.detection.box,match=isMe(face.descriptor),label=match?"Con Người":"Con Chó";
        if(match)me++;else other++;
        ctx.save();if(mirrored){ctx.translate(vw,0);ctx.scale(-1,1)}
        ctx.strokeStyle=match?"#42dfc4":"#ffae62";ctx.lineWidth=4;ctx.strokeRect(box.x,box.y,box.width,box.height);
        glasses(face.landmarks);ctx.restore();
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
    stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:$("facing").value}},audio:false});
    updateMirror();video.srcObject=stream;await video.play();begin();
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
(async()=>{
  try{
    if(typeof faceapi==="undefined")throw Error("Không tải được thư viện.");
    await Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri(modelBase),
      faceapi.nets.faceLandmark68Net.loadFromUri(modelBase),
      faceapi.nets.faceRecognitionNet.loadFromUri(modelBase)
    ]);
    const img=await faceapi.fetchImage("./reference.webp");
    const faces=await describe(img);
    if(faces.length!==1)throw Error("reference.webp phải có đúng một khuôn mặt rõ.");
    reference=faces[0].descriptor;ready=true;
    $("count").textContent="Đã tải ảnh mẫu";
    for(const id of ["start","movie"])$(id).disabled=false;
    status("Đã tải ảnh mẫu. Sẵn sàng quét.");
  }catch(e){$("count").textContent="Chưa sẵn sàng";status("Kiểm tra reference.webp và kết nối Internet. "+e.message)}
})();
