const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert')
const {chromium}=require('playwright'),jsQR=require('jsqr')
const MIME={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.svg':'image/svg+xml','.jpg':'image/jpeg','.png':'image/png'}
const distDir=path.resolve('dist')
const outDir=process.env.PF_SHOT_DIR||''

function serveDist(){
 const s=http.createServer((req,res)=>{
  const u=new URL(req.url,'http://127.0.0.1')
  let p=u.pathname==='/'?'/index.html':u.pathname
  const f=path.join(distDir,path.normalize(p))
  if(!f.startsWith(distDir)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.statusCode=404;res.end('Not found');return}
  res.setHeader('Content-Type',MIME[path.extname(f)]||'application/octet-stream')
  fs.createReadStream(f).pipe(res)
 })
 return new Promise(res=>s.listen(0,'127.0.0.1',()=>res(s)))
}

;(async()=>{
 const server=await serveDist(),base='http://127.0.0.1:'+server.address().port
 const b=await chromium.launch({channel:'chrome',args:['--no-sandbox']})
 const badResponses=[],consoleErrors=[],pageErrors=[]
 try{
  const p=await b.newPage({viewport:{width:640,height:300}})
  p.on('pageerror',e=>pageErrors.push(e.message))
  p.on('console',m=>{if(m.type()==='error')consoleErrors.push(m.text())})
  p.on('response',r=>{if(r.url().startsWith(base)&&r.status()>=400)badResponses.push(r.status()+' '+r.url())})

  await p.goto(base+'/',{waitUntil:'networkidle'})
  await p.setViewportSize({width:640,height:300})
  const geometry=await p.evaluate(()=>{
   const measure=(el,x,y)=>{
    const dot=document.createElement('i')
    dot.style='position:absolute;width:0;height:0;left:'+x+'%;top:'+y+'%;'
    el.append(dot);const r=dot.getBoundingClientRect();dot.remove()
    return [r.x,r.y]
   }
   return cards.slice(0,8).map(()=>{
    const edge=c=>c.querySelector('.spine'),E=edge(cards[0])
    return null
   })
  })
  const geom=await p.evaluate(()=>{
   const measure=(el,x,y)=>{
    const dot=document.createElement('i')
    dot.style='position:absolute;width:0;height:0;left:'+x+'%;top:'+y+'%;'
    el.append(dot);const r=dot.getBoundingClientRect();dot.remove()
    return [r.x,r.y]
   }
   return cards.slice(0,8).map(c=>{
    const E=c.querySelector('.spine').getBoundingClientRect()
    const marker=document.createElement('div')
    marker.style='position:absolute;inset:0;transform:rotateY(180deg) translateZ(var(--half))'
    c.append(marker)
    const [x,y]=measure(marker,100,0),[u,v]=measure(marker,0,0)
    marker.remove()
    const r=n=>+n.toFixed(2)
    return {x:r(E.x+E.width/2-320),height:r(E.height),width:r(E.width),angle:r(Math.atan2(v-y,x-u)*180/Math.PI)}
   })
  })
  const expected=[[0,231,15],[61,229,14.32,44],[119,225,12.85,26],[172,218,10.84,18],[216,207.7,8.13,13],[252,195.23,5.57,10],[280,183.29,3.33,8],[301,172.73,2.2,7]]
  geom.forEach((g,i)=>expected[i].forEach((v,j)=>{
   const key=['x','height','width','angle'][j]
   assert(Math.abs(g[key]-v)<.15,'station '+i+' '+key+' '+g[key])
  }))

  // Check lazy cover loading + completeness metadata
  const initState=await p.evaluate(()=>({
   total:books.length,
   eagerLoaded:cards.filter(c=>c.firstChild.getAttribute('src')).length,
   visibleDecoded:cards.filter((c,i)=>Math.abs(delta(i-pos))<8&&c.firstChild.naturalWidth>0).length,
   repoHref:document.querySelector('#repo')?.getAttribute('href'),
   favHref:document.querySelector('link[rel="icon"]')?.getAttribute('href'),
   umamiDomain:document.querySelector('script[data-website-id]')?.getAttribute('data-domains'),
   verText:document.querySelector('.ver')?.textContent
  }))
  assert.equal(initState.total,121)
  assert(initState.eagerLoaded<40,'lazy loader loaded too many covers upfront: '+initState.eagerLoaded)
  assert.equal(initState.visibleDecoded,15,'all 15 visible books should have decoded covers')
  assert.equal(initState.repoHref,'https://github.com/holynova/paper-flow')
  assert.equal(initState.favHref,'favicon.svg')
  assert.equal(initState.umamiDomain,'paper-flow.xiaosang.cc')
  assert.equal(initState.verText,'v0.5.1')
  assert.equal(await p.locator('#hint').count(),0)
  assert.equal(await p.locator('#read-share').count(),0)

  for(const [width,height] of [[1280,800],[390,844],[844,390]]){
   await p.setViewportSize({width,height});await p.waitForTimeout(250)
   assert.equal(await p.locator('.book').evaluateAll(els=>els.filter(el=>getComputedStyle(el).visibility!=='hidden'&&!el.hidden).length),15)
   const overlap=await p.evaluate(()=>{
    const t=ticks.getBoundingClientRect(),c=$('#count').getBoundingClientRect()
    return t.right>c.left-4&&innerWidth<650
   })
   assert(!overlap,'ticks overlapped count on '+width+'x'+height)
   if(width===390){
    const mobilePure=await p.evaluate(()=>({
     actionsHidden:getComputedStyle($('#actions')).display==='none',
     fullHidden:getComputedStyle($('#full')).display==='none',
     footMetaHidden:getComputedStyle($('.foot-meta')).display==='none'
    }))
    assert(mobilePure.actionsHidden&&mobilePure.fullHidden&&mobilePure.footMetaHidden,'mobile should hide extra controls')
   }
   if(outDir)await p.screenshot({path:path.join(outDir,'shelf-'+width+'.png')})
   if(process.argv[2]&&width!==844){
    if(width===390){
     const box=await p.evaluate(()=>{const r=cards[index].querySelector('.spine').getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})
     await p.mouse.click(box.x,box.y)
    }else await p.click('#open')
    await p.waitForTimeout(950)
    if(outDir)await p.screenshot({path:path.join(outDir,'reader-'+width+'.png')})
    await p.click('#close');await p.waitForFunction(()=>animPhase==='idle'&&reader.hidden,null,{timeout:1500})
   }
  }

  // Test aspect ratios + shelf widths + empty comment safe render
  const emptyIdx=await p.evaluate(()=>books.findIndex(b=>!b.comment.trim()))
  assert(emptyIdx>=0,'expected empty-comment fixture book')
  const ratioErrors=await p.evaluate(()=>{
   const errs=[]
   cards.forEach((c,i)=>{
    const ratio=books[i].ratio
    if(Math.abs(parseFloat(c.style.width)/parseFloat(c.style.height)-ratio)>.002)errs.push('shelf '+i)
    if(books[i].comment.trim()&&c.querySelector('.reverse').textContent.indexOf(books[i].comment)<0)errs.push('back '+i)
   })
   return errs
  })
  assert.deepEqual(ratioErrors,[])

  // Open empty comment book and inspect no crash
  await p.setViewportSize({width:1280,height:800});await p.waitForTimeout(200)
  await p.evaluate(idx=>{pos=target=idx;render()},emptyIdx)
  await p.click('#open');await p.waitForFunction(()=>animPhase==='reading'&&progress===1,null,{timeout:2000})
  await p.click('#close');await p.waitForFunction(()=>animPhase==='idle'&&reader.hidden,null,{timeout:1500})
  await p.evaluate(()=>{pos=target=0;render()})

  // Shelf click + drag deadzone + page turn checks
  await p.setViewportSize({width:1280,height:800});await p.waitForTimeout(200)
  const card2Box=await p.evaluate(()=>{
   const r=cards[2].firstChild.getBoundingClientRect()
   return {x:r.x+r.width/2,y:r.y+r.height/2}
  })
  await p.mouse.click(card2Box.x,card2Box.y)
  await p.waitForSelector('#reader',{timeout:1500})
  await p.waitForFunction(()=>progress===1,null,{timeout:1200})
  assert.equal(await p.evaluate(()=>index),2)
  await p.click('#close');await p.waitForFunction(()=>animPhase==='idle'&&reader.hidden,null,{timeout:1500})
  await p.evaluate(()=>{pos=target=0;render()})

  await p.evaluate(()=>{
   window._dragEvents=[]
   document.addEventListener('dragstart',e=>window._dragEvents.push('dragstart:'+e.target.tagName),true)
  })
  const stageImgBox=await p.evaluate(()=>{
   const img=cards[2].firstChild,r=img.getBoundingClientRect()
   const cx=r.x+r.width/2,cy=r.y+r.height/2
   return {cx,cy,hit:document.elementFromPoint(cx,cy)===img}
  })
  assert(stageImgBox.hit,'stage cover img should be topmost at target point')
  await p.mouse.move(stageImgBox.cx,stageImgBox.cy)
  await p.mouse.down()
  await p.mouse.move(stageImgBox.cx+5,stageImgBox.cy+5,{steps:5})
  await p.mouse.up()
  await p.waitForSelector('#reader',{timeout:1500})
  await p.waitForFunction(()=>progress===1,null,{timeout:1000})
  assert.deepEqual(await p.evaluate(()=>window._dragEvents),[])
  assert.equal(await p.evaluate(()=>index),2)
  await p.click('#close');await p.waitForFunction(()=>animPhase==='idle'&&reader.hidden,null,{timeout:1500})

  // Test Grid search + jump + Share Card PNG download + QR code decoding
  await p.click('#tiles');await p.waitForTimeout(200)
  assert.equal(await p.locator('.grid-cards button').count(),121)
  await p.fill('#q','为父则刚')
  await p.waitForTimeout(100)
  const visibleBtns=await p.locator('.grid-cards button:not([hidden])').count()
  assert.equal(visibleBtns,1)
  await p.locator('.grid-cards button:not([hidden])').first().click()
  await p.waitForFunction(()=>grid.hidden&&books[index].title==='为父则刚',null,{timeout:1000})

  // Share Card check
  await p.click('#share')
  await p.waitForSelector('#share-dialog[open]',{timeout:1500})
  await p.waitForFunction(()=>$('#share-status').textContent.includes('PNG'),null,{timeout:2000})
  if(outDir)await p.screenshot({path:path.join(outDir,'share-dialog.png')})
  const qrData=await p.evaluate(()=>{
   const c=document.getElementById('share-canvas'),ctx=c.getContext('2d')
   return {w:c.width,h:c.height,data:Array.from(ctx.getImageData(0,0,c.width,c.height).data)}
  })
  assert.equal(qrData.w,1080);assert.equal(qrData.h,1350)
  const decoded=jsQR(Uint8ClampedArray.from(qrData.data),qrData.w,qrData.h)
  assert(decoded&&decoded.data.includes('book=38491107'),'QR decode failed or wrong URL: '+decoded?.data)
  const [dl]=await Promise.all([p.waitForEvent('download'),p.click('#share-download')])
  assert.equal(dl.suggestedFilename(),'paper-flow-38491107.png')
  await p.click('#share-close')
  assert.equal(await p.evaluate(()=>shareDlg.open),false)

  // Deep link check
  await p.goto(base+'/?book=36122667',{waitUntil:'networkidle'})
  assert.equal(await p.evaluate(()=>books[index].id),'36122667')

  assert.deepEqual(badResponses,[])
  assert.deepEqual(consoleErrors,[])
  assert.deepEqual(pageErrors,[])
  console.log('PASS',{total:121,qrDecoded:decoded.data})
 }finally{
  await b.close()
  server.close()
 }
})()
