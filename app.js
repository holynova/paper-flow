const $=s=>document.querySelector(s),stage=$('#stage'),grid=$('#grid'),gridCards=$('.grid-cards'),ticks=$('#ticks'),veil=$('#veil'),reader=$('#reader'),bg=$('#bg'),bgCtx=bg.getContext('2d'),canvas=$('#fg'),ctx=canvas.getContext('2d')
const shareDlg=$('#share-dialog'),shareCanvas=$('#share-canvas'),shareCtx=shareCanvas.getContext('2d'),shareStatus=$('#share-status')
const N=books.length,PAD=Math.max(2,String(N).length),TICKS=Math.min(N,37),mod=n=>(n%N+N)%N,delta=n=>mod(n+N/2)-N/2,clamp=x=>Math.min(1,Math.max(0,x))
const BASE_URL='https://paper-flow.xiaosang.cc/'
function track(name,data){try{window.umami?.track?.(name,data)}catch{}}
let pos=0,target=0,index=-1,w,h,frame,drag,progress=0,goal=0,turnFrame,leafDrag
let animPhase='idle',openP=0,opening=0,halfPx=0,warmTimer=0,activeTick=null,lastHint='',gridBuilt=false,shareBlobUrl=''
let r=1,pw=0,ph=0,spreadW=0,spreadH=0,pageW=0,portrait=false,pageShadow=null,dirtyRect=null
const recs=[]
for(let k=0;k<TICKS;k++)ticks.append(document.createElement('span'))
const cards=books.map((b,i)=>{
 const card=document.createElement('div'),im=document.createElement('img')
 card.className='book'
 im.draggable=false;im.alt=b.title;im.decoding='async';im.dataset.src='covers/'+b.n+'.jpg'
 if(b.ink)card.style.setProperty('--material',b.ink)
 if(b.print)card.style.setProperty('--print',b.print)
 card.append(im)
 stage.append(card)
 return card
})
function ensureCover(i){
 const im=cards[i]?.firstChild
 if(im&&!im.getAttribute('src'))im.src=im.dataset.src
 return im
}
async function ensureDecoded(i){
 const im=ensureCover(i)
 if(!im)return
 if(im.complete&&im.naturalWidth)return
 try{await im.decode()}catch{}
}
const wide=()=>matchMedia('(min-aspect-ratio:3/2) and (max-height:560px)').matches
let focal,pitch
cards.forEach((card,i)=>{
 const back=document.createElement('div'),edge=document.createElement('div'),shade=document.createElement('div')
 const dBack=document.createElement('div'),dFront=document.createElement('div'),cast=document.createElement('div')
 back.className='reverse'
 const b=books[i],stars='★'.repeat(parseInt(b.rating)||0)
 const blurb=(b.comment||'').trim()||(stars?stars+' · '+b.author:b.author)
 for(const [tag,copy] of [['small','纸 间   /   '+String(i+1).padStart(PAD,'0')],['strong',b.title],['p',blurb],['em',(b.readDate||'').replaceAll('-',' · ')]]) {
  const node=document.createElement(tag)
  node.textContent=copy;back.append(node)
 }
 edge.className='spine';edge.textContent=b.title
 shade.className='shade';edge.append(shade)
 dBack.className='dim back';dFront.className='dim front'
 cast.className='cast'
 card.append(back,edge,dBack,dFront,cast)
 recs[i]={dFront,dBack,spShade:shade,cast,z:-1,op:-1,vis:true,dim:'',sp:'',castOp:'',src:''}
})
const paper=760,H=1080,cache=new Map()
function sizeReader(){
 r=Math.min(devicePixelRatio||1,2)
 portrait=innerWidth/innerHeight<.93
 pageW=Math.min(innerWidth*(portrait?.88:.435),innerHeight*.52)
 pw=pageW;ph=pw*H/paper
 spreadW=Math.ceil(pw*2.38);spreadH=Math.ceil(ph*1.24)
 const bw=Math.round(spreadW*r),bh=Math.round(spreadH*r)
 if(bg.width!==bw||bg.height!==bh){
  bg.width=canvas.width=bw;bg.height=canvas.height=bh
  bg.style.width=canvas.style.width=spreadW+'px'
  bg.style.height=canvas.style.height=spreadH+'px'
  dirtyRect=null
 }
 const sh=ctx.createLinearGradient(0,0,pw,0)
 sh.addColorStop(0,'rgba(36,19,4,1)');sh.addColorStop(1,'rgba(36,19,4,0)')
 pageShadow=sh
}
function sampleInk(c){
 const im=c.firstChild
 if(c.dataset.ink||!im.complete||!im.naturalWidth)return
 const swatch=document.createElement('canvas').getContext('2d',{willReadFrequently:true})
 try{
  swatch.drawImage(im,0,0,6,6)
  const [red,grn,blu]=swatch.getImageData(0,1,1,1).data
  const lum=red*.3+grn*.6+blu*.1
  const k=lum>235?.92:lum>210?.955:1
  const pr=Math.round(red*k),pg=Math.round(grn*k*.99),pb=Math.round(blu*k*.96)
  c.style.setProperty('--material','rgb('+pr+','+pg+','+pb+')')
  c.style.setProperty('--print',lum>150?'#1f1c18':'#fff8eb')
  c.dataset.ink='1'
 }catch{c.style.setProperty('--material','#54483c');c.style.setProperty('--print','#fff8eb')}
}
function resize(){
 if(animPhase==='lifting'||animPhase==='returning')resetOpen()
 h=Math.min(stage.clientHeight*(wide()?.77:.93),innerWidth*.61,720)
 w=h*.71
 pitch=Math.max(40,innerWidth*61/640)
 focal=Math.max(h*1.8,innerWidth*.65)
 stage.style.perspective=focal+'px'
 stage.style.setProperty('--unit',h/100+'px')
 stage.style.setProperty('--bh',h+'px')
 const depth=15*Math.min(h/231,innerWidth/640*1.2)
 halfPx=depth/2
 stage.style.setProperty('--half',halfPx+'px')
 stage.style.setProperty('--type',Math.min(halfPx*1.12,h*.034)+'px')
 veil.style.top=-stage.getBoundingClientRect().top+'px'
 cards.forEach((c,i)=>{
  c.style.height=h+'px';c.style.width=width(i)+'px'
  if(!books[i].ink)sampleInk(c)
 })
 sizeReader()
 if(animPhase==='reading'){drawBase();draw()}
 else render()
}
function width(i){const im=cards[i].firstChild;return h*(im.naturalWidth/im.naturalHeight||books[i].ratio||.71)}
const stations=[
 [0,   231,15.0,90],
 [61,  229,14.0,44],
 [119, 225,12.8,26],
 [172, 218,11.2,18],
 [216, 208, 9.6,13],
 [252, 196, 8.0,10],
 [280, 185, 6.5, 8],
 [301, 175, 5.2, 7],
 [318, 165, 4.2, 6]
]
function station(a){
 const k=Math.min(7,Math.floor(a)),t=a-k
 return stations[k].map((v,j)=>{
  const next=stations[k+1][j]
  const m0=k?(next-stations[k-1][j])/2:(j===1||j===2?0:next-v)
  const m1=k===7?next-v:(stations[k+2][j]-v)/2
  return v+(next-v)*t*t*(3-2*t)+t*(1-t)*((1-t)*m0-t*m1)
 })
}
function place(c,d,i){
 const rCard=recs[i],a=Math.abs(d),s=Math.sign(d)
 const [offset,height,thickness,angle]=station(a)
 const unit=h/231,px=innerWidth/640
 const x=offset*px,depth=thickness*Math.min(unit,px*1.2)
 const slopeRun=height*.5*px/Math.tan(angle*Math.PI/180)
 let beta=0,half=depth/2,scale=height/231
 for(let k=0;k<5;k++){
  const near=1-half*Math.sin(beta)/focal
  const run=slopeRun*near-x+half/Math.cos(beta)
  beta=Math.atan2(run,focal)*Math.min(1,a*3)
  const projection=Math.cos(beta)-x/focal*Math.sin(beta)
  half=depth/(2*Math.max(.15,projection))
  scale=height/231*(1-half*Math.sin(beta)/focal)
 }
 const distDim=Math.pow(a/7.6,1.45)*.52
 const angleDim=a>0?(1-Math.sin(beta))*.14:0
 const dim=Math.min(.68,distDim+(d<0?.05:0)+angleDim*.45).toFixed(3)
 const spDim=Math.min(.62,Math.pow(a/7.6,1.35)*.44+(1-Math.cos(beta))*.20).toFixed(3)
 const castOp=(.36*(1-Math.min(1,a/7)*.55)).toFixed(3)
 const op=clamp((8-a)*3.5)
 const z=1000-Math.round(a*4)
 if(rCard.z!==z)c.style.zIndex=rCard.z=z
 if(rCard.op!==op)c.style.opacity=rCard.op=op
 if(rCard.dim!==dim){rCard.dim=dim;rCard.dFront.style.opacity=rCard.dBack.style.opacity=dim}
 if(rCard.sp!==spDim)rCard.spShade.style.opacity=rCard.sp=spDim
 if(rCard.castOp!==castOp)rCard.cast.style.opacity=rCard.castOp=castOp
 c.style.transform='translate3d('+s*x+'px,-50%,0) rotateY('+(Math.PI/2+s*beta)+'rad) scale3d('+[scale,scale,scale]+')'
}
function renderStage(){
 for(let i=0;i<N;i++){
  const c=cards[i],d=delta(i-pos),a=Math.abs(d),vis=a<8,rec=recs[i]
  if(a<=12&&!rec.src){rec.src='1';ensureCover(i)}
  if(rec.vis!==vis){
   rec.vis=vis
   c.style.visibility=vis?'':'hidden'
   c.style.pointerEvents=vis?'':'none'
  }
  if(vis)place(c,d,i)
 }
}
function syncMeta(selected){
 if(index===selected)return
 if(activeTick){activeTick.id='';activeTick.className=''}
 index=selected
 const b=books[index],stars=parseInt(b.rating)||0
 $('h1').textContent=b.title;$('#by').textContent=b.author
 const st=$('#stars')
 st.firstChild.textContent='★'.repeat(stars);st.lastChild.textContent='★'.repeat(5-stars)
 $('#count').innerHTML='<b>'+String(index+1).padStart(PAD,'0')+'</b> / '+N
 const slot=N<=1?0:Math.round(index/(N-1)*(TICKS-1))
 activeTick=ticks.children[slot]
 if(activeTick){activeTick.id='active';activeTick.className='current'}
}
function render(){
 syncMeta(mod(Math.round(pos)))
 if(animPhase!=='reading')renderStage()
}
function buildGrid(){
 if(gridBuilt)return
 gridBuilt=true
 const frag=document.createDocumentFragment()
 books.forEach((b,i)=>{
  const btn=document.createElement('button'),im=document.createElement('img'),sp=document.createElement('span'),sm=document.createElement('small')
  im.draggable=false;im.alt=b.title;im.loading='lazy';im.decoding='async'
  if(b.w&&b.h){im.width=b.w;im.height=b.h}
  im.src='covers/'+b.n+'.jpg'
  sp.textContent=b.title;sm.textContent=b.author
  btn.dataset.search=(b.title+' '+b.author+' '+(b.comment||'')+' '+(b.readDate||'')).toLowerCase()
  btn.append(im,sp,sm)
  btn.onclick=()=>{ensureCover(i);pos=target=i;view(false);render()}
  frag.append(btn)
 })
 gridCards.append(frag)
 $('#grid-stat').textContent=N+' 本已读'
}
$('#q').addEventListener('input',e=>{
 const term=e.target.value.trim().toLowerCase()
 let shown=0
 for(const btn of gridCards.children){
  const ok=!term||btn.dataset.search.includes(term)
  btn.hidden=!ok
  if(ok)shown++
 }
 $('#grid-stat').textContent=term?`匹配 ${shown} / ${N} 本`:`${N} 本已读`
})
let searchTracked=false
$('#q').addEventListener('change',e=>{
 if(!e.target.value.trim()||searchTracked)return
 searchTracked=true
 track('grid_search',{collection:'all'})
})
function resetOpen(){
 cancelAnimationFrame(opening);opening=0
 openP=0
 if(animPhase!=='reading')animPhase='idle'
 stage.classList.remove('opening')
 stage.style.opacity=''
 veil.hidden=true;veil.style.opacity='0'
}
function move(t,pick=false){
 if(animPhase==='lifting'||animPhase==='returning'){resetOpen();render()}
 target=Math.round(t);cancelAnimationFrame(frame)
 const from=pos,start=performance.now(),duration=235+Math.min(640,Math.abs(target-pos)*62)
 function tick(now){
  const u=clamp((now-start)/duration)
  pos=target+(from-target)*(1-u)**3;render()
  if(u<1)frame=requestAnimationFrame(tick)
  else if(pick)openBook('shelf')
 }
 frame=requestAnimationFrame(tick)
}
function view(flat){
 if(animPhase!=='idle'){
  cancelAnimationFrame(turnFrame);leafDrag=null
  reader.hidden=true;reader.classList.remove('closing')
  animPhase='idle';resetOpen();render()
 }else resetOpen()
 cancelAnimationFrame(frame)
 if(flat)buildGrid()
 $('main').hidden=flat;grid.hidden=!flat
 $('#flow').classList.toggle('on',!flat);$('#tiles').classList.toggle('on',flat)
 track('view_switch',{view:flat?'tiles':'flow'})
 if(!flat)resize()
}
$('#tiles').onclick=()=>view(true);$('#flow').onclick=()=>view(false)
$('#full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
if(!document.fullscreenEnabled)$('#full').hidden=true
$('#prev').onclick=()=>move(Math.round(target)-1)
$('#next').onclick=()=>move(Math.round(target)+1)
stage.onpointerdown=e=>{
 if(e.button>0||animPhase==='reading')return
 cancelAnimationFrame(frame)
 if(animPhase!=='idle'){resetOpen();render()}
 drag={y:e.clientY,x:e.clientX,anchor:e.clientX,last:e.clientX,time:e.timeStamp,v:0,start:pos,moved:false,i:Math.abs(e.clientX-innerWidth/2)<pitch*.48?index:cards.indexOf(e.target.closest('.book'))}
 stage.setPointerCapture(e.pointerId)
}
stage.onpointermove=e=>{
 if(!drag)return
 if(e.clientY-drag.y>36&&Math.abs(drag.x-e.clientX)<28){drag=null;openBook('swipe');return}
 if(!drag.moved){
  if(Math.abs(e.clientX-drag.x)<8)return
  drag.moved=true;drag.anchor=e.clientX;drag.last=e.clientX;drag.time=e.timeStamp
  return
 }
 let dt=e.timeStamp-drag.time
 if(dt>0)drag.v=(drag.last-e.clientX)/dt
 drag.last=e.clientX;drag.time=e.timeStamp
 pos=drag.start+(drag.anchor-e.clientX)/pitch;render()
}
stage.onlostpointercapture=()=>{
 if(!drag)return
 const {i,moved,time,v}=drag;drag=null
 if(!moved&&i>=0){
  if(i===index)openBook('shelf')
  else move(pos+delta(i-pos),true)
 }else move(Math.round(pos+(performance.now()-time<100?Math.max(-12,Math.min(12,v*125/pitch)):0)))
}
let wheel=0
stage.onwheel=e=>{
 e.preventDefault()
 wheel+=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY
 if(Math.abs(wheel)>50){move(Math.round(target)+Math.sign(wheel));wheel=0}
}
ticks.onpointerdown=e=>{ticks.setPointerCapture(e.pointerId);scrub(e)}
ticks.onpointermove=e=>{if(ticks.hasPointerCapture(e.pointerId))scrub(e)}
function scrub(e){const rTicks=ticks.getBoundingClientRect();move(pos+delta(Math.round(clamp((e.clientX-rTicks.left)/rTicks.width)*(N-1))-pos))}
cards.forEach((c,i)=>c.firstChild.onload=()=>{
 if(!books[i].ratio&&grid.hidden)resize()
 if(animPhase==='reading'&&(i===index||i===mod(index+1)||i===mod(index-1))){
  cache.delete('jacket'+i);cache.delete(i+':true');cache.delete(i+':false')
  drawBase();draw()
 }
})
window.onresize=()=>{if(grid.hidden)resize()}

const urlParams=new URLSearchParams(location.search)
const deepId=urlParams.get('book')
if(deepId){
 const k=books.findIndex(b=>b.id===deepId)
 if(k>=0)pos=target=k
}
resize()
for(let off=-6;off<=6;off++)ensureCover(mod(Math.round(pos)+off))

function getCache(key){
 if(!cache.has(key))return null
 const v=cache.get(key);cache.delete(key);cache.set(key,v);return v
}
function setCache(key,val){
 if(cache.size>=24)cache.delete(cache.keys().next().value)
 cache.set(key,val);return val
}
function jacket(i){
 const key='jacket'+i,hit=getCache(key)
 if(hit)return hit
 const im=ensureCover(i),ratio=im.naturalWidth/im.naturalHeight||books[i].ratio||.71
 const texture=document.createElement('canvas')
 texture.width=paper;texture.height=Math.max(1,Math.round(paper/ratio))
 const c=texture.getContext('2d')
 if(im.complete&&im.naturalWidth)c.drawImage(im,0,0,texture.width,texture.height)
 else{c.fillStyle=books[i].ink||'#54483c';c.fillRect(0,0,texture.width,texture.height)}
 return setCache(key,texture)
}
function face(i,left){
 const key=i+':'+left,hit=getCache(key)
 if(hit)return hit
 const page=document.createElement('canvas');page.width=paper;page.height=H
 const c=page.getContext('2d'),b=books[i],ink='#312b26',red='#b03826'
 c.fillStyle='#faf5e9';c.fillRect(0,0,paper,H)
 function label(t,x,y,size,color=ink,align='left'){
  c.textAlign=align;c.font=size+'px "Songti SC",serif';c.fillStyle=color;c.fillText(t,x,y,600)
 }
 if(left){
  const im=ensureCover(i),ratio=width(i)/h,hh=Math.min(420,570/ratio),ww=hh*ratio
  c.shadowBlur=19;c.shadowOffsetY=8;c.shadowColor='#36250945'
  if(im.complete&&im.naturalWidth)c.drawImage(im,380-ww/2,378-hh/2,ww,hh)
  else{c.fillStyle=b.ink||'#54483c';c.fillRect(380-ww/2,378-hh/2,ww,hh)}
  c.shadowColor='transparent'
  label(b.title,380,733,54,ink,'center');label(b.author,380,813,32,ink,'center')
  label('豆 瓣 已 读   /   '+String(i+1).padStart(PAD,'0'),380,973,23,red,'center')
 }else{
  label('我 的 短 评',76,111,27,red)
  label('★'.repeat(parseInt(b.rating)||0),684,111,32,red,'right')
  c.fillStyle='#bcac99';c.fillRect(76,150,608,1)
  label(b.title,76,247,48)
  const rawComment=(b.comment||'').trim()
  if(rawComment){
   label('“',70,392,114,red)
   const chars=Array.from(rawComment),size=chars.length>108?32:chars.length>80?35:39
   let line='',y=430;c.font=size+'px "Songti SC",serif'
   for(const ch of chars){
    if((c.measureText(line+ch).width>580&&!('，。！？；”').includes(ch))||ch==='\n'){
     label(line,80,y,size);y+=size*1.55;line=''
    }
    if(ch!=='\n')line+=ch
   }
   label(line,80,y,size)
  }else{
   label('已 读 留 痕 ， 暂 无 短 评',380,500,32,'#867662','center')
  }
  label((b.readDate||'').replaceAll('-','  /  ')+'   读完',76,976,28,'#867662')
  label(String(i+1).padStart(PAD,'0'),684,976,28,red,'right')
 }
 const shade=c.createLinearGradient(left?760:0,0,left?610:150,0)
 shade.addColorStop(0,'#33221348');shade.addColorStop(.14,'#39220f1c');shade.addColorStop(.55,'#ffffff22');shade.addColorStop(.9,'#fff0')
 c.fillStyle=shade;c.fillRect(0,0,760,H)
 return setCache(key,page)
}
function warmPages(i){
 clearTimeout(warmTimer)
 const list=[[i,null],[i,true],[i,false],[mod(i+1),true],[mod(i+1),false],[mod(i-1),true],[mod(i-1),false]]
 let k=0
 function step(){
  while(k<list.length){
   const [idx,side]=list[k++]
   ensureCover(idx)
   if(!cards[idx].firstChild.naturalWidth)continue
   side===null?jacket(idx):face(idx,side)
   if(k<list.length){warmTimer=setTimeout(step,12);return}
  }
 }
 warmTimer=setTimeout(step,30)
}
let mode='cover',direction=1
const STRIPS=76,sDx=new Float32Array(STRIPS),sDw=new Float32Array(STRIPS),sDy=new Float32Array(STRIPS),sDh=new Float32Array(STRIPS),topEnv=new Float32Array(STRIPS),botEnv=new Float32Array(STRIPS)
function coverBox(i){
 const ratio=width(i)/h,ch=Math.min(ph,pw/ratio),cw=ch*ratio
 return [cw,ch]
}
function positionBg(){
 if(mode==='cover'&&progress<1){
  const [cw,ch]=coverBox(index),e=Math.min(1,progress/.5)
  const curW=cw+(pw-cw)*e,curH=ch+(ph-ch)*e
  const sx=portrait?-curW/2:-(1-progress)*curW/2
  bg.style.transform='translate3d(calc(-50% + '+sx+'px),-50%,0) scale('+(curW/pw).toFixed(4)+','+(curH/ph).toFixed(4)+')'
  return
 }
 const sx=portrait?-pw/2:0
 bg.style.transform='translate3d(calc(-50% + '+sx+'px),-50%,0)'
}
function drawBase(coverRightOnly=false){
 sizeReader()
 bgCtx.setTransform(1,0,0,1,0,0)
 bgCtx.clearRect(0,0,bg.width,bg.height)
 bgCtx.setTransform(r,0,0,r,spreadW*r/2,spreadH*r/2)
 const top=-ph/2,cover=mode==='cover',next=cover?index:mod(index+1)
 function base(img,x){
  bgCtx.save()
  bgCtx.shadowColor='#0008';bgCtx.shadowOffsetY=8;bgCtx.shadowBlur=18
  bgCtx.fillStyle='#faf5e9';bgCtx.fillRect(x,top,pw,ph)
  bgCtx.restore()
  bgCtx.drawImage(img,x,top,pw,ph)
  const ex=x<0?x-1.5:x+pw,ex2=x<0?x-3:x+pw+1.5
  bgCtx.fillStyle='#dfd6c3';bgCtx.fillRect(ex,top,1.5,ph)
  bgCtx.fillStyle='#cec3ae';bgCtx.fillRect(ex2,top,1.5,ph)
 }
 if(!portrait&&(!cover||(progress===1&&!coverRightOnly)))base(face(index,true),-pw)
 base(face(next,false),0)
 positionBg()
}
function draw(){
 const t=progress,cover=mode==='cover',next=cover?index:mod(index+1)
 const showHint=t===1?'1':'0'
 if(lastHint!==showHint)$('#hint').style.opacity=lastHint=showHint
 if(cover)positionBg()
 ctx.setTransform(1,0,0,1,0,0)
 if(dirtyRect){ctx.clearRect(dirtyRect[0],dirtyRect[1],dirtyRect[2],dirtyRect[3]);dirtyRect=null}
 else ctx.clearRect(0,0,canvas.width,canvas.height)
 if(t===1)return
 let leafW=pw,leafH=ph
 if(cover){
  const [cw,ch]=coverBox(index),e=Math.min(1,t/.5)
  leafW=cw+(pw-cw)*e;leafH=ch+(ph-ch)*e
 }
 const spineShift=portrait?-leafW/2:cover?-(1-t)*leafW/2:0
 const ox=(spreadW/2+spineShift)*r,oy=spreadH*r/2
 ctx.setTransform(r,0,0,r,ox,oy)
 const top=-leafH/2,front=cover?jacket(index):face(index,false),back=face(next,true)
 if(t===0){
  if(cover){
   ctx.save()
   ctx.shadowColor='#0006';ctx.shadowOffsetY=4;ctx.shadowBlur=10
   ctx.drawImage(front,0,top,leafW,leafH)
   ctx.restore()
   dirtyRect=[Math.max(0,Math.floor(ox-24*r)),Math.max(0,Math.floor(oy+(top-24)*r)),Math.ceil((leafW+48)*r),Math.ceil((leafH+48)*r)]
  }else{
   ctx.drawImage(front,0,top,leafW,leafH)
   dirtyRect=[Math.max(0,Math.floor(ox-2)),Math.max(0,Math.floor(oy+top*r-2)),Math.ceil(leafW*r+4),Math.ceil(leafH*r+4)]
  }
  return
 }
 const bend=Math.sin(t*Math.PI)
 if(pageShadow){
  ctx.save()
  ctx.globalAlpha=bend*.32
  ctx.fillStyle=pageShadow
  ctx.fillRect(0,top,leafW,leafH)
  ctx.restore()
 }
 const ds=leafW/STRIPS
 let x=0,z=0,last=0,minX=0,maxX=leafW,minY=top,maxY=top+leafH,sMinX=1e9,sMaxX=-1e9
 for(let j=0;j<STRIPS;j++){
  const u=(j+.5)/STRIPS
  const angle=t*Math.PI+bend*(.94-1.65*u+.13*Math.sin(2*Math.PI*(u-t)))
  x+=ds*Math.cos(angle);z+=ds*Math.sin(angle)
  const scale=1+z/leafW*.19,end=x*scale
  const reverse=end<last,img=reverse?back:front
  const sx=(reverse?STRIPS-1-j:j)*img.width/STRIPS
  const dx=Math.min(last,end),dw=Math.abs(end-last)+1/r
  const dy=top*scale+leafW*.056*bend*u*u,dh=leafH*scale
  ctx.drawImage(img,sx,0,img.width/STRIPS,img.height,dx,dy,dw,dh)
  sDx[j]=dx;sDw[j]=dw;sDy[j]=dy;sDh[j]=dh
  if(dx<sMinX)sMinX=dx
  if(dx+dw>sMaxX)sMaxX=dx+dw
  if(dx<minX)minX=dx
  if(dx+dw>maxX)maxX=dx+dw
  if(dy<minY)minY=dy
  if(dy+dh>maxY)maxY=dy+dh
  last=end
 }
 const span=Math.max(1,sMaxX-sMinX)
 topEnv.fill(1e9);botEnv.fill(-1e9)
 for(let j=0;j<STRIPS;j++){
  const b0=Math.max(0,Math.floor((sDx[j]-sMinX)/span*(STRIPS-1)))
  const b1=Math.min(STRIPS-1,Math.ceil((sDx[j]+sDw[j]-sMinX)/span*(STRIPS-1)))
  const yt=sDy[j],yb=yt+sDh[j]
  for(let b=b0;b<=b1;b++){
   if(yt<topEnv[b])topEnv[b]=yt
   if(yb>botEnv[b])botEnv[b]=yb
  }
 }
 ctx.save()
 ctx.beginPath()
 for(let b=0;b<STRIPS;b++){
  const bx=sMinX+b/(STRIPS-1)*span
  if(b===0)ctx.moveTo(bx,topEnv[b])
  else ctx.lineTo(bx,topEnv[b])
 }
 for(let b=STRIPS-1;b>=0;b--){
  const bx=sMinX+b/(STRIPS-1)*span
  ctx.lineTo(bx,botEnv[b])
 }
 ctx.closePath()
 ctx.clip()
 const sheen=ctx.createLinearGradient(Math.min(last,0)-.12*leafW,0,Math.max(last,0)+.12*leafW,0)
 sheen.addColorStop(0,'rgba(55,30,12,'+bend*.23+')')
 sheen.addColorStop(.47,'rgba(255,255,255,'+bend*.19+')')
 sheen.addColorStop(1,'rgba(51,28,6,'+bend*.29+')')
 ctx.fillStyle=sheen
 ctx.fillRect(sMinX-2,minY-2,span+4,maxY-minY+4)
 ctx.restore()
 dirtyRect=[Math.max(0,Math.floor(ox+(minX-4)*r)),Math.max(0,Math.floor(oy+(minY-4)*r)),Math.ceil((maxX-minX+8)*r),Math.ceil((maxY-minY+8)*r)]
}
function turn(to,ms=null,onDone=null){
 cancelAnimationFrame(turnFrame);goal=to
 const start=performance.now(),from=progress
 const duration=ms!==null?ms:(mode==='cover'?160+Math.abs(to-from)*320:180+Math.abs(to-from)*570)
 function finish(){
  progress=to
  if(mode==='cover'){
   if(to){drawBase();draw()}
   else draw()
  }else if(mode==='pages'){
   pos=target=to?index+1:index
   syncMeta(mod(Math.round(pos)))
   mode='cover';progress=1
   drawBase();draw()
   warmPages(index)
  }
  goal=1
  if(onDone)onDone()
 }
 if(duration<=0||from===to){finish();return}
 function animate(now){
  const u=clamp((now-start)/duration)
  progress=from+(to-from)*(.5-.5*Math.cos(Math.PI*u));draw()
  if(u<1){turnFrame=requestAnimationFrame(animate);return}
  finish()
 }
 turnFrame=requestAnimationFrame(animate)
}
function animateShelf(fromP,toP,ms,onDone){
 cancelAnimationFrame(opening);opening=0
 const c=cards[index],rec=recs[index]
 const cw=width(index),ratio=cw/h
 const targetH=Math.min(ph,pw/ratio),targetScale=targetH/h
 const rect=stage.getBoundingClientRect()
 const targetY=V_center(rect)
 function V_center(rStage){return innerHeight/2-(rStage.top+rStage.height/2)}
 const dim0=0,spDim0=0,lift=toP>fromP
 const start=performance.now()
 function applyPose(p){
  openP=p
  const angle=90+90*p
  const sc=1+(targetScale-1)*p
  const y=targetY*p-Math.min(24,h*.045)*Math.sin(p*Math.PI)
  const tx=-cw*sc*Math.cos(angle*Math.PI/180)/2
  const tz=-halfPx*p+52*Math.sin(p*Math.PI)
  if(rec.z!==1100)c.style.zIndex=rec.z=1100
  rec.cast.style.opacity=rec.castOp=(.36*(1-p)).toFixed(3)
  rec.dFront.style.opacity=rec.dBack.style.opacity=rec.dim=(dim0*(1-p)).toFixed(3)
  rec.spShade.style.opacity=rec.sp=(spDim0*(1-p)).toFixed(3)
  veil.style.opacity=(lift?Math.min(1,p*1.15):p).toFixed(3)
  c.style.transform='translate3d('+tx+'px,calc(-50% + '+y+'px),'+tz+'px) rotateY('+angle+'deg) scale('+sc+')'
 }
 applyPose(fromP)
 function step(now){
  const u=clamp((now-start)/ms)
  const p=lift?1-(1-u)**2.4:fromP*(1-u*u*(3-2*u))
  applyPose(p)
  if(u<1){opening=requestAnimationFrame(step);return}
  opening=0
  if(onDone)onDone()
 }
 opening=requestAnimationFrame(step)
}
async function openBook(source='button'){
 if(animPhase!=='idle')return
 cancelAnimationFrame(frame);cancelAnimationFrame(turnFrame)
 pos=target=index;render()
 await ensureDecoded(index)
 if(animPhase!=='idle')return
 track('book_open',{source,rating:books[index].rating||'none'})
 sizeReader()
 jacket(index);face(index,false);face(index,true)
 warmPages(index)
 animPhase='lifting';openP=0
 stage.classList.add('opening');veil.hidden=false
 animateShelf(0,1,280,()=>{
  animPhase='reading'
  reader.hidden=false;reader.classList.remove('closing')
  mode='cover';progress=0
  drawBase();draw();turn(1)
  stage.classList.remove('opening');stage.style.opacity='0'
  veil.hidden=true;veil.style.opacity='0'
  openP=1
 })
}
$('#open').onclick=()=>openBook('button')
$('#hint').textContent='左右滑动翻阅 · 点击 × 合上'
function closeBook(){
 if(animPhase==='idle'||animPhase==='returning')return
 if(animPhase==='lifting'){
  animPhase='returning'
  animateShelf(openP,0,Math.max(120,Math.round(openP*280)),()=>{resetOpen();render()})
  return
 }
 animPhase='returning'
 cancelAnimationFrame(turnFrame);leafDrag=null
 reader.classList.add('closing')
 function finishClose(){
  stage.classList.add('opening');veil.hidden=false;veil.style.opacity='1'
  reader.hidden=true;reader.classList.remove('closing')
  animateShelf(1,0,280,()=>{resetOpen();render()})
 }
 function closeCover(){
  pos=target=index
  stage.style.opacity=''
  renderStage();syncMeta(index)
  drawBase(true)
  turn(0,null,finishClose)
 }
 if(mode==='pages'){
  if(progress===1){mode='cover';closeCover()}
  else if(progress===0){mode='cover';progress=1;closeCover()}
  else turn(direction===1?1:0,140,closeCover)
 }else closeCover()
}
$('#close').onclick=closeBook
function prepare(dir){
 cancelAnimationFrame(turnFrame);mode='pages';direction=dir
 if(dir<0){target=pos=index-1;syncMeta(mod(Math.round(pos)))}
 progress=dir<0?1:0
 ensureCover(index);ensureCover(mod(index+1))
 drawBase()
}
canvas.onpointerdown=e=>{
 if(animPhase!=='reading'||progress!==1||mode!=='cover')return
 leafDrag={x:e.clientX};canvas.setPointerCapture(e.pointerId)
}
canvas.onpointermove=e=>{
 if(!leafDrag||animPhase!=='reading')return
 const dx=leafDrag.x-e.clientX
 if(mode==='cover'&&Math.abs(dx)>5)prepare(Math.sign(dx))
 if(mode==='pages'){progress=clamp((direction<0?1:0)+dx/pageW);draw()}
}
canvas.onlostpointercapture=()=>{
 if(!leafDrag)return
 if(animPhase==='reading'){
  if(mode==='cover')prepare(leafDrag.x<innerWidth/2?-1:1)
  const forward=direction===1
  turn(forward?(progress>.15||progress===0?1:0):(progress<.85||progress===1?0:1))
 }
 leafDrag=null
}

// Share Card (1080x1350 warm archival paper card + offline QR + PNG download / copy / native share)
function wrapShareText(c,text,maxW,maxLines,font){
 c.font=font
 const segments=typeof Intl!=='undefined'&&Intl.Segmenter
  ?Array.from(new Intl.Segmenter('zh-CN',{granularity:'word'}).segment(text),s=>s.segment)
  :Array.from(text)
 const noStart='，。！？；：、”’）】》」.,!?;:',noEnd='（《「“‘【('
 const lines=[]
 let line=''
 for(const seg of segments){
  if(seg==='\n'){if(line)lines.push(line);line='';if(lines.length>=maxLines)break;continue}
  const next=line+seg
  if(c.measureText(next).width>maxW&&line){
   let pushLine=line,carry=seg
   if(noStart.includes(seg[0])){
    lines.push(next)
    line=''
   }else{
    while(pushLine.length>1&&noEnd.includes(pushLine.slice(-1))){
     carry=pushLine.slice(-1)+carry
     pushLine=pushLine.slice(0,-1)
    }
    lines.push(pushLine)
    line=carry.trimStart()
   }
   if(lines.length>=maxLines)break
  }else{
   line=next
  }
 }
 if(line&&lines.length<maxLines)lines.push(line)
 if(lines.length===maxLines&&segments.length&&lines.join('').length<text.replace(/\s+/g,'').length){
  let last=lines[maxLines-1]
  while(last.length>1&&c.measureText(last+'…').width>maxW)last=last.slice(0,-1)
  lines[maxLines-1]=last+'…'
 }
 return lines
}
function bookShareUrl(b,withUtm=false){
 const u=new URL(BASE_URL)
 u.searchParams.set('book',b.id)
 if(withUtm){u.searchParams.set('utm_source','share_card');u.searchParams.set('utm_medium','qr')}
 return u.toString()
}
async function renderShareCard(i){
 await document.fonts?.ready
 await ensureDecoded(i)
 const b=books[i],im=ensureCover(i),W=1080,CH=1350,c=shareCtx
 c.clearRect(0,0,W,CH)
 c.fillStyle='#191816';c.fillRect(0,0,W,CH)
 c.fillStyle='#faf5e9';c.fillRect(36,36,W-72,CH-72)
 c.strokeStyle='#d6c9b5';c.lineWidth=2;c.strokeRect(52,52,W-104,CH-104)
 c.fillStyle='#b03826';c.font='600 26px "Songti SC",serif';c.textAlign='left'
 c.fillText('纸 间   ·   P A P E R   F L O W',96,120)
 c.fillStyle='#7c6f60';c.font='24px monospace';c.textAlign='right'
 c.fillText('DOUBAN READ · '+String(i+1).padStart(PAD,'0')+' / '+N,W-96,120)
 c.fillStyle='#d6c9b5';c.fillRect(96,148,W-192,2)

 const ratio=im.naturalWidth/im.naturalHeight||b.ratio||.71
 const ch=Math.min(410,Math.round(320/ratio)),cw=Math.round(ch*ratio)
 const cx=96,cy=196
 c.save()
 c.shadowColor='rgba(49,33,12,.26)';c.shadowOffsetY=14;c.shadowBlur=28
 if(im.complete&&im.naturalWidth)c.drawImage(im,cx,cy,cw,ch)
 else{c.fillStyle=b.ink||'#54483c';c.fillRect(cx,cy,cw,ch)}
 c.restore()

 const tx=cx+cw+52,tw=W-96-tx
 c.textAlign='left';c.fillStyle='#241e19'
 const titleLines=wrapShareText(c,b.title,tw,3,'700 50px "Songti SC",Georgia,serif')
 let ty=258
 for(const ln of titleLines){c.fillText(ln,tx,ty);ty+=66}
 c.fillStyle='#5f5449';c.font='30px "Songti SC",sans-serif'
 const authLines=wrapShareText(c,b.author||'Douban Book',tw,2,'30px "Songti SC",sans-serif')
 for(const ln of authLines){c.fillText(ln,tx,ty+14);ty+=44}
 const starCount=parseInt(b.rating)||0
 c.fillStyle='#b03826';c.font='32px serif'
 c.fillText('★'.repeat(starCount)+'☆'.repeat(5-starCount)+'   '+(b.readDate||''),tx,Math.max(ty+52,cy+ch-12))

 const divY=Math.max(cy+ch+56,650)
 c.fillStyle='#d6c9b5';c.fillRect(96,divY,W-192,2)
 c.fillStyle='#b03826';c.font='700 84px Georgia,serif'
 c.fillText('“',92,divY+92)
 const quote=(b.comment||'').trim()||'已读留痕 · 点击二维码翻开这本纸书'
 const qLines=wrapShareText(c,quote,W-208,6,'36px "Songti SC",Georgia,serif')
 c.fillStyle='#2a231c';c.font='36px "Songti SC",Georgia,serif'
 let qy=divY+124
 for(const ln of qLines){c.fillText(ln,108,qy);qy+=60}

 const footY=1086
 c.fillStyle='#f0e8d8';c.fillRect(96,footY,W-192,164)
 c.strokeStyle='#ded2bf';c.lineWidth=1.5;c.strokeRect(96,footY,W-192,164)
 const qrUrl=bookShareUrl(b,true)
 if(window.QRCode?.toCanvas){
  const qrc=document.createElement('canvas')
  await QRCode.toCanvas(qrc,qrUrl,{width:136,margin:1,color:{dark:'#1f1b17',light:'#faf5e9'}})
  c.drawImage(qrc,114,footY+14,136,136)
 }
 c.fillStyle='#241e19';c.font='600 28px "Songti SC",sans-serif';c.textAlign='left'
 c.fillText('扫码翻开这本书的立体书页与短评',276,footY+62)
 c.fillStyle='#6d6052';c.font='22px monospace'
 c.fillText('paper-flow.xiaosang.cc/?book='+b.id,276,footY+104)
 c.fillStyle='#968877';c.font='21px sans-serif'
 c.fillText(N+' 本豆瓣已读纸间陈列 · github.com/holynova/paper-flow',276,footY+138)
}
async function openShareCard(){
 shareStatus.textContent='正在排版卡片…'
 if(shareBlobUrl){URL.revokeObjectURL(shareBlobUrl);shareBlobUrl=''}
 $('#share-native').hidden=true
 if(!shareDlg.open)shareDlg.showModal()
 track('share_card_open',{scope:'book'})
 try{
  await renderShareCard(index)
  const blob=await new Promise(res=>shareCanvas.toBlob(res,'image/png'))
  const file=blob?new File([blob],'paper-flow-'+books[index].id+'.png',{type:'image/png'}):null
  $('#share-native').hidden=!(file&&navigator.share&&navigator.canShare?.({files:[file]}))
  shareStatus.textContent='可下载 PNG 图片或复制书籍直达链接'
 }catch{
  shareStatus.textContent='卡片生成失败，仍可复制直达链接'
 }
}
$('#share').onclick=openShareCard
$('#read-share').onclick=e=>{e.stopPropagation();openShareCard()}
$('#share-close').onclick=()=>shareDlg.close()
shareDlg.onclick=e=>{if(e.target===shareDlg)shareDlg.close()}
$('#share-download').onclick=()=>{
 shareCanvas.toBlob(blob=>{
  if(!blob){shareStatus.textContent='导出失败，请尝试复制链接';return}
  if(shareBlobUrl)URL.revokeObjectURL(shareBlobUrl)
  shareBlobUrl=URL.createObjectURL(blob)
  const a=document.createElement('a')
  a.href=shareBlobUrl;a.download='paper-flow-'+books[index].id+'.png'
  document.body.append(a);a.click();a.remove()
  setTimeout(()=>{if(shareBlobUrl){URL.revokeObjectURL(shareBlobUrl);shareBlobUrl=''}},1200)
  shareStatus.textContent='已保存 paper-flow-'+books[index].id+'.png'
  track('share_card_download',{rating:books[index].rating||'none'})
 },'image/png')
}
$('#share-native').onclick=async()=>{
 const blob=await new Promise(res=>shareCanvas.toBlob(res,'image/png'))
 if(!blob)return
 const b=books[index],file=new File([blob],'paper-flow-'+b.id+'.png',{type:'image/png'})
 try{
  await navigator.share({title:'《'+b.title+'》 · 纸间',text:b.comment||b.author,url:bookShareUrl(b),files:[file]})
  shareStatus.textContent='已调用系统分享'
 }catch(err){
  shareStatus.textContent=err?.name==='AbortError'?'可点击下载 PNG 或复制链接':'当前浏览器不支持文件分享，请下载 PNG'
 }
}
$('#share-copy').onclick=async()=>{
 const url=bookShareUrl(books[index])
 try{
  await navigator.clipboard.writeText(url)
  shareStatus.textContent='已复制直达链接：'+url
 }catch{
  const ta=document.createElement('textarea')
  ta.value=url;document.body.append(ta);ta.select();document.execCommand('copy');ta.remove()
  shareStatus.textContent='已复制直达链接'
 }
 track('share_link_copy',{rating:books[index].rating||'none'})
}

window.addEventListener('keydown',e=>{
 if(shareDlg.open){
  if(e.key==='Escape'){e.stopPropagation();shareDlg.close()}
  return
 }
 if(animPhase==='lifting'){
  if(e.key==='Escape'){e.preventDefault();closeBook()}
  return
 }
 if(animPhase==='returning')return
 if(animPhase==='reading'){
  if(e.key==='Escape'){e.preventDefault();closeBook();return}
  if(progress===1&&mode==='cover'&&['ArrowRight','ArrowLeft'].includes(e.key)){
   prepare(e.key==='ArrowRight'?1:-1);turn(direction===1?1:0)
  }
  return
 }
 if(!grid.hidden){
  if(e.key==='Escape'&&document.activeElement!==$('#q'))view(false)
  return
 }
 if(document.activeElement?.tagName==='INPUT')return
 if(e.key==='ArrowRight')$('#next').click()
 if(e.key==='ArrowLeft')$('#prev').click()
 if(['Enter',' '].includes(e.key)&&!['BUTTON','A','INPUT'].includes(document.activeElement.tagName)){e.preventDefault();openBook('key')}
},true)
