'use strict'
let cuts=[],editTask=null,outputURL='',modified=false,suggestions=[]
function formats(){
 if(!window.MediaRecorder||!HTMLCanvasElement.prototype.captureStream)return []
 return ['video/mp4;codecs=avc1.42001f,mp4a.40.2','video/mp4;codecs=avc1.42E01E,mp4a.40.2','video/mp4;codecs=avc1.42001f','video/webm;codecs=vp8,opus','video/webm'].filter(m=>MediaRecorder.isTypeSupported(m))
}
function clearOutput(){
 const v=$('output')
 v.pause();v.removeAttribute('src');v.load();v.hidden=true
 $('saveCut').hidden=true;$('saveCut').removeAttribute('href')
 if(outputURL)URL.revokeObjectURL(outputURL)
 outputURL=''
}
function invalidate(){
 if(editTask)editTask.abort()
 clearOutput();$('cutStatus').textContent=''
}
function resetEditor(){
 invalidate();cuts=clip.draft||[];modified=!!clip.draft;suggestions=[]
 $('editor').hidden=demo()
 $('force').value='';$('rate').textContent=''
 const types=formats()
 const codec=$('codec')
 codec.replaceChildren()
 if(types.some(t=>t.includes('mp4')))codec.add(new Option('优先 MP4','auto'))
 if(types.some(t=>t.includes('webm')))codec.add(new Option('WebM','webm'))
 if(!types.length)codec.add(new Option('不可用','none'))
 $('format').textContent=types.length?
  (types[0].includes('mp4')?'优先尝试 H.264 MP4，若录制失败，请检查可选格式。':'本机仅提供 WebM，部分社交平台不接受。')+
  '实时重录，最长边约 1280 像素，保留全画面并补黑边。切点可能有偏差。尽量保留音频，保存前请试听。请保持页面在前台，长视频可能超出内存。':
  '当前浏览器不支持本地录制导出，仍可调整和预览。'
 $('encode').disabled=!types.length
 drawCuts()
}
function autoCuts(groups,rows){
 suggestions=[]
 for(const phases of groups){
  const a=Math.max(rows?.[0].t??0,phases[0].frames[0].t-.65)
  const b=Math.min(rows?.at(-1).t??clip.duration,phases.at(-1).frames.at(-1).t+.8)
  const prev=suggestions.at(-1)
  if(prev&&a<=prev.b)prev.b=Math.max(prev.b,b)
  else suggestions.push({a,b})
 }
 if(!modified){invalidate();cuts=suggestions.map(c=>({...c}))}
 drawCuts()
}
function drawCuts(){
 clip.draft=modified?cuts:null
 const draft=$('draft')
 draft.textContent=modified?'保留手动修改，请核对当前动作和目标。':cuts.length?
  '按所选轨迹生成候选，最多前留 0.65 秒、后留 0.8 秒，重叠已合并，不超出连续跟踪范围。请预览确认。':
  '暂无确定的剪辑候选。请等待分析、确认目标或手动添加。'
 if(modified&&suggestions.length)action(draft,'用当前候选替换草稿',()=>{
  if(confirm('替换现有剪辑草稿？')){modified=false;invalidate();cuts=suggestions.map(c=>({...c}));drawCuts()}
 })
 $('cuts').replaceChildren()
 cuts.forEach((cut,i)=>{
  const row=element($('cuts'),'div','','cutRow')
  element(row,'strong','#'+(i+1))
  for(const key of ['a','b']){
   const label=element(row,'label',key==='a'?'开始秒':'结束秒')
   const input=element(label,'input','')
   input.type='number';input.step='.001';input.min=0;input.max=clip.duration
   input.value=Number(cut[key].toFixed(3))
   input.oninput=()=>{invalidate();modified=true;cut[key]=input.valueAsNumber;clip.draft=cuts}
  }
  action(row,'预览',()=>runCuts(false,[cut]))
  for(const [d,name] of [[-1,'上移'],[1,'下移'],[0,'移除']]){
   action(row,name,()=>{
    invalidate();modified=true;cuts.splice(i,1)
    if(d)cuts.splice(i+d,0,cut)
    drawCuts()
   }).disabled=!cuts[i+d]
  }
 })
}
async function runCuts(exporting,list){
 const msg=s=>$('cutStatus').textContent=s
 if(editTask){msg('请先取消当前预览或录制。');return}
 if(!list.length||list.some(c=>!Number.isFinite(c.a+c.b)||c.a<0||c.b-c.a<.2||c.b>clip.duration+.0005)){
  msg('请添加有效片段。起止须在原片内，每段至少 0.2 秒。');return
 }
 stop();clearOutput()
 const output=$('output'),v=exporting?document.createElement('video'):output
 const bar=$('encoding'),streams=[],chunks=[]
 let recorder,audio,meter,wave,signal=false,failed=false,cancelled=false,format='',sound=false,probeURL=''
 const task=editTask={abort(){cancelled=true;v.pause();if(recorder?.state!=='inactive'&&recorder)recorder.stop();editTask=null;$('abortCut').hidden=true;bar.hidden=true;if(!exporting)clearOutput();msg('已取消。')}}
 const check=()=>{
  if(cancelled||failed||v.error||document.hidden)throw Error('interrupted')
 }
 const total=list.reduce((n,c)=>n+c.b-c.a,0)
 bar.hidden=false;bar.value=0;bar.max=total;$('abortCut').hidden=false
 msg(exporting?'准备本地录制…':'正在预览原片选段…')
 v.playsInline=true;v.preload='auto';v.src=clip.url;v.controls=false
 if(!exporting){v.hidden=false;v.scrollIntoView({block:'center'})}
 try{
  if(exporting&&window.AudioContext){
   try{
    audio=new AudioContext()
    await Promise.race([audio.resume(),delay(1800)])
    check()
    const dest=audio.createMediaStreamDestination()
    meter=audio.createAnalyser()
    wave=new Float32Array(meter.fftSize)
    audio.createMediaElementSource(v).connect(meter).connect(dest)
    streams.push(dest.stream)
    sound=audio.state==='running'
   }catch{sound=false}
  }
  if(exporting&&!sound)v.muted=true
  if(!await decoded(v,()=>!cancelled))return
  let paint=()=>{},stopped
  if(exporting){
   const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
   const ratio=+$('ratio').value||v.videoWidth/v.videoHeight
   canvas.width=2*Math.max(1,Math.round(640*Math.min(1,ratio)))
   canvas.height=2*Math.max(1,Math.round(640*Math.min(1,1/ratio)))
   const overlay=$('plateExport')?.checked&&$('plateOK')?.checked&&typeof plateData!=='undefined'&&plateData?{...plateData}:null
   if(overlay&&!list.some(c=>c.b>overlay.rows[0].t&&c.a<overlay.rows.at(-1).t)){
    msg('所选片段没有杠铃轨迹，请调整起止或关闭轨迹叠加。');return
   }
   const chartW=overlay?Math.min(canvas.width,canvas.height*.84):0
   const area=canvas.height-chartW*238/720
   const scale=Math.min(canvas.width/v.videoWidth,area/v.videoHeight)
   const w=v.videoWidth*scale,h=v.videoHeight*scale
   paint=()=>{
    const x=(canvas.width-w)/2,y=(area-h)/2
    ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(v,x,y,w,h)
    if(overlay&&v.currentTime>=overlay.rows[0].t&&v.currentTime<=overlay.rows.at(-1).t){
     ctx.save();ctx.translate(x,y);ctx.scale(w/overlay.w,h/overlay.h)
     drawPlatePath(ctx,overlay,v.currentTime);ctx.restore()
     ctx.save();ctx.translate((canvas.width-chartW)/2,area);ctx.scale(chartW/720,chartW/720)
     drawRate(ctx,overlay,v.currentTime);ctx.restore()
    }
   }
   const media=canvas.captureStream(30)
   if(sound)media.addTrack(streams[0].getAudioTracks()[0])
   streams.push(media)
   for(const mimeType of formats()){
    if($('codec').value==='webm'&&!mimeType.includes('webm'))continue
    if(sound&&mimeType.includes('mp4')&&!mimeType.includes('mp4a'))continue
    try{recorder=new MediaRecorder(media,{mimeType,videoBitsPerSecond:4500000});format=mimeType;break}catch{}
   }
   if(!recorder)throw Error('format')
   recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
   stopped=new Promise(resolve=>recorder.onstop=resolve)
   recorder.onerror=()=>{failed=true}
  }
  let elapsed=0
  for(const c of list){
   check()
   v.currentTime=c.a
   if(!await decoded(v,()=>!cancelled))return
   check();paint()
   await Promise.race([v.play(),delay(8000).then(()=>{throw Error('play timeout')})])
   check()
   if(recorder){
    if(recorder.state==='inactive')recorder.start()
    else recorder.resume()
   }
   const start=performance.now()
   while(!v.ended&&v.currentTime<c.b){
    check()
    if(performance.now()-start>(c.b-c.a)*1500+5000)throw Error('timeout')
    if(sound&&!signal){
     meter.getFloatTimeDomainData(wave)
     signal=wave.some(x=>Math.abs(x)>.0001)
    }
    paint();bar.value=elapsed+Math.max(0,v.currentTime-c.a)
    msg((exporting?'录制 '+format.split(';')[0]:'预览')+' · '+Math.floor(bar.value/total*100)+'%')
    await delay(16)
   }
   check()
   if(v.currentTime<c.b-.12)throw Error('early')
   v.pause();elapsed+=c.b-c.a
   if(recorder&&c!==list.at(-1))recorder.pause()
  }
  if(!exporting){msg('已预览选段。画幅与音轨请在导出后核对。');return}
  recorder.stop()
  await Promise.race([stopped,delay(8000).then(()=>{throw Error('timeout')})])
  check()
  const mp4=format.startsWith('video/mp4')
  const file=new Blob(chunks,{type:mp4?'video/mp4':'video/webm'})
  const head=new Uint8Array(await file.slice(0,12).arrayBuffer())
  if(mp4?String.fromCharCode(...head.slice(4,8))!=='ftyp':head[0]!==26||head[1]!==69||head[2]!==223||head[3]!==163)throw Error('container')
  check()
  probeURL=URL.createObjectURL(file)
  output.src=probeURL
  if(!await decoded(output,()=>!cancelled))return
  check()
  if(!output.videoWidth||!file.size||Number.isFinite(output.duration)&&(output.duration<total*.8||output.duration>total*1.25+.5))throw Error('empty')
  if(!Number.isFinite(output.duration))throw Error('duration')
  outputURL=probeURL;probeURL=''
  output.hidden=false;output.controls=true
  const link=$('saveCut'),ext=mp4?'mp4':'webm'
  link.download='DunkLab-'+Date.now()+'.'+ext;link.href=outputURL;link.hidden=false
  link.textContent='保存新文件 · '+ext.toUpperCase()+' · '+(file.size/1048576).toFixed(2)+' MB'
  msg('已生成可预览的 '+ext.toUpperCase()+'。'+(sound?(signal?'录制时检测到音频信号，请试听确认。':'录制时未检测到声音，成片可能静音，请试听。'):'本机无法接入原音频，成片为静音。')+(mp4?'':'部分平台不接受 WebM。')+'尚未保存或发布。')
 }catch(e){
  if(!cancelled){clearOutput();msg((exporting?'导出失败，未生成可保存的文件。':'预览失败。')+'请保持页面在前台，检查解码与录制支持，或缩短片段重试。')}
 }finally{
  if(recorder&&recorder.state!=='inactive')recorder.stop()
  streams.forEach(s=>s.getTracks().forEach(t=>t.stop()))
  if(audio)audio.close().catch(()=>{})
  if(probeURL)URL.revokeObjectURL(probeURL)
  if(exporting){v.pause();v.removeAttribute('src');v.load()}
  if(editTask===task){editTask=null;bar.hidden=true;$('abortCut').hidden=true}
 }
}
function initEditor(){
$('addCut').onclick=()=>{
 invalidate();modified=true
 const a=Math.max(0,Math.min(now(),clip.duration-.5))
 cuts.push({a,b:Math.min(clip.duration,a+3)});drawCuts()
}
$('codec').onchange=$('ratio').onchange=invalidate
$('playCuts').onclick=()=>runCuts(false,cuts)
$('abortCut').onclick=()=>editTask?.abort()
$('encode').onclick=()=>runCuts(true,cuts)
}
