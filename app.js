'use strict'
const $=id=>document.getElementById(id)
const icons={
 video:'M3 5h12v14H3z M15 10l6-4v12l-6-4',
 plus:'M12 4v16M4 12h16',arrow:'M5 12h14m-6-6 6 6-6 6',
 shield:'M12 2l8 3v6q0 7-8 11-8-4-8-11V5z M8 11l3 3 5-5',
 play:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M10 8l6 4-6 4z',
 graph:'M2 18l7-8 5 4 8-10m-7 0h7v7',list:'M4 6h16M4 12h16M4 18h16'
}
const icon=name=>`<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="${icons[name]}"/></svg>`
document.querySelectorAll('i[data-icon]').forEach(el=>el.outerHTML=icon(el.dataset.icon))
let timer
function toast(s){
 clearTimeout(timer); $('toast').textContent=s; $('toast').hidden=false
 timer=setTimeout(()=>$('toast').hidden=true,4200)
}
function info(title,msg){
 $('infoTitle').textContent=title;$('infoBody').textContent=msg;$('info').showModal()
}
$('privacy').onclick=()=>info('隐私与存储','游客训练仅存本机。账号训练加密同步至 Supabase，刷新后需重新登录。视频、标注、分析和剪辑不上传。游客标注保存在浏览器，登录期间的新标注仅在本页有效。请在切换账号或刷新前保存成片。')
document.querySelectorAll('.close').forEach(el=>el.onclick=()=>el.closest('dialog').close())
function read(k,d){try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}}
function write(k,v){
 if(currentProfile){
  if(k==='dunk.rows'||k===planKey)queueTraining(currentProfile)
  return true
 }
 try{localStorage.setItem(k,JSON.stringify(v));return true}
 catch{alert('本地存储不可用或空间不足，保存失败。');return false}
}
let page='home',currentProfile=null
function show(p){
 if(p!=='plan')cancelVoice()
 if(p!=='review'&&plateJob)resetPlate()
 stop();if(p!=='review'){editTask?.abort();$('output').pause()}page=p
 for(const id of ['home','review','stats','plan'])$(id).hidden=id!==p
 if(p==='plan'||p==='home')refreshDay()
 document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('active',b.dataset.page===p))
 window.scrollTo(0,0);if(p!=='review')renderData()
}
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return
 if(b.dataset.page)show(b.dataset.page)
 if(b.matches('.pick')){
  if(!$('startup').hidden){$('startup').scrollIntoView();return}
  const picker=$('file')
  picker.value=''
  try{picker.click()}catch{info('无法打开文件选择器','请检查浏览器的本地文件访问设置。')}
 }
 if(b.matches('.add'))edit()
 if(b.dataset.metric){metric=b.dataset.metric;renderData()}
 if(b.dataset.edit)edit(+b.dataset.edit)
 if(b.dataset.delete&&confirm('删除这条训练记录？'))saveRows(rows.filter((_,i)=>i!==+b.dataset.delete))
 if(b.id==='import')$('csv').click()
 if(b.id==='export')download()
})
const today=()=>{let d=new Date();return new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)}
const fields=['date','reach','jump','tries','made'],header='训练日期,助跑摸高,原地纵跳,扣篮尝试,成功'
let rows=read('dunk.rows',[]),editing=-1,metric='reach'
const samples=[292,297,295,302,300,307,311].map((reach,i)=>({date:'2025-06-'+String(1+i*4).padStart(2,'0'),reach,jump:[54,56,55,59,58,61,63][i],tries:10,made:[1,2,1,3,4,3,5][i]}))
function edit(i=-1){
 editing=i
 fields.forEach(k=>$(k).value=rows[i]?.[k]??(k==='date'?today():''))
 $('training').querySelector('h2').textContent=i<0?'记录训练':'编辑训练'
 $('entry').showModal()
}
function validate(values){
 if(values.length!==5)throw Error('需要 5 列')
 const [date,reach,jump,tries,made]=values.map((v,i)=>{
  v=v.trim();if(!i)return v
  if(!v)return null
  if(!/^\d+(\.\d)?$/.test(v)||+v>[0,600,300,10000,10000][i]||(i===1&&+v<1)||(i>2&&!Number.isInteger(+v)))throw Error('数值格式或范围有误')
  return +v
 })
 if(!/^\d{4}-\d\d-\d\d$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date||date>today()||date.startsWith('0000'))throw Error('请填写有效且不晚于今天的日期')
 if((tries===null)!==(made===null)||made>tries)throw Error('请同时填写尝试与成功次数，成功不能超过尝试')
 if(reach===null&&jump===null&&!tries)throw Error('至少填写一项有效指标')
 return {date,reach,jump,tries,made}
}
function saveRows(next){
 next.sort((a,b)=>a.date.localeCompare(b.date))
 if(!write('dunk.rows',next))return false
 rows=next
 if(!rows.some(r=>value(r)!=null))metric=rows.some(r=>r.reach!=null)?'reach':rows.some(r=>r.jump!=null)?'jump':rows.length?'rate':'reach'
 renderData();return true
}
$('training').onsubmit=e=>{
 e.preventDefault()
 try{
  const r=validate(fields.map(k=>$(k).value)), next=rows.slice()
  next[editing<0?next.length:editing]=r
  metric=r.reach!==null?'reach':r.jump!==null?'jump':'rate'
  if(saveRows(next)){$('entry').close();toast(currentProfile?'训练待同步':'训练已保存到本机')}
 }catch(err){alert(err.message)}
}
$('csv').onchange=async e=>{
 const owner=currentProfile
 const f=e.target.files[0];e.target.value='';if(!f)return
 try{
  if(f.size>1000000)throw Error('请导入 1 MB 以内的 CSV')
  const lines=(await f.text()).trim().split(/\r?\n/)
  if(owner!==currentProfile)return
  if(lines.shift()!==header||!lines.length)throw Error('请按模板填写，表头为 '+header)
  const added=lines.map((s,i)=>{try{return validate(s.split(','))}catch(err){throw Error('第 '+(i+2)+' 行：'+err.message)}})
  if(confirm('追加 '+added.length+' 条训练？同日期的多次训练将分别保留。')&&saveRows(rows.concat(added)))toast('导入成功')
 }catch(err){info('未导入任何记录',err.message)}
}
function download(){
 const csv=[header,...rows.map(r=>fields.map(k=>r[k]).join(','))].join('\r\n')
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv'}))
 a.download=rows.length?'训练记录.csv':'训练模板.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
const metrics={reach:'助跑摸高',jump:'原地纵跳',rate:'扣篮成功率'}
const round=v=>Math.round(v*10)/10
const value=r=>metric==='rate'?(r.tries?r.made/r.tries*100:null):r[metric]
function graph(data,large){
 const set=data.filter(r=>value(r)!==null)
 const unit=metric==='rate'?'%':'cm',du=metric==='rate'?' 个百分点':' cm'
 let out='<div class="tabs">'+Object.keys(metrics).map(k=>`<button data-metric="${k}" class="${metric===k?'chosen':''}">${metrics[k]}</button>`).join('')+'</div>'
 if(!set.length)return out+'<div class="empty">暂无该项记录，填写后即可查看趋势。</div>'
 const last=set.at(-1),prev=set.at(-2),delta=prev?round(value(last)-value(prev)):0
 out+=`<div class="measure"><strong>${round(value(last))}</strong>${unit} ${prev?`<span class="delta ${delta<0?'down':''}">${delta>0?'↑':delta<0?'↓':'—'} ${Math.abs(delta)}${du}</span> 较上次`:''}</div>`
 if(!prev)return out+'<div class="empty">仅 1 条有效记录，再记录一次即可对比。</div>'
 const list=set.slice(large?-30:-7),values=list.map(value),lo=Math.min(...values),hi=Math.max(...values)
 const step=Math.max(1,Math.ceil((hi-lo)/4)),base=Math.max(0,Math.floor(lo/step)*step)
 const w=$(large?'full':'mini').clientWidth-42,h=large&&innerWidth>680?245:165
 const x=i=>38+(w-58)*i/(values.length-1),y=v=>h-26-(v-base)*(h-42)/(step*5)
 let lines='',dots='',ticks=''
 for(let i=0;i<=5;i++){
  const v=base+i*step
  if(metric==='rate'&&v>100)continue
  lines+=`<path stroke="#e2e4e7" stroke-dasharray="4 4" d="M38 ${y(v)}H${w-17}"/><text x="0" y="${y(v)+4}">${v}</text>`
 }
 const path=values.map((v,i)=>{
  dots+=`<circle cx="${x(i)}" cy="${y(v)}" r="4.3" fill="white" stroke="#fc5b20" stroke-width="2.6"><title>${list[i].date} · ${round(v)}${unit}</title></circle>`
  if(i===values.length-1||((values.length-1-i)%Math.ceil(values.length*45/w)===0))ticks+=`<text text-anchor="middle" x="${x(i)}" y="${h-4}">${list[i].date.slice(5).replace('-','/')}</text>`
  return (i?'L':'M')+x(i)+' '+y(v)
 }).join('')
 out+=`<svg class="chart" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" font-family="Arial" font-size="12" fill="#797e86"><defs><linearGradient id="fill${large}" x2="0" y2="1"><stop stop-color="#ff702e" stop-opacity=".28"/><stop offset="1" stop-color="#ff702e" stop-opacity=".02"/></linearGradient></defs>${lines}<path d="${path}V${h-26}H38Z" fill="url(#fill${large})"/><path d="${path}" fill="none" stroke="#fc5b20" stroke-width="3" stroke-linejoin="round"/>${dots+ticks}</svg>`
 if(large){
  const fmt=r=>r.date+' 的 '+round(value(r))+unit+(metric==='rate'?`（${r.made}/${r.tries}）`:'')
  out+=`<div class="insight">最近 ${list.length} 次有效记录中，最高为 ${round(hi)}${unit}。从 ${fmt(prev)} 到 ${fmt(last)}，${delta===0?'两次基本持平':(delta<0?'下降 ':'提升 ')+Math.abs(delta)+du}。${delta<0?'可回看这两次训练的起跳与摆臂标注，核对拍摄和测试条件。':''}仅凭两次数据不能判断原因。</div>`
 }
 return out
}
function saveCheck(date,name,snapshot){
 const checks={...planner.checks},details={...planner.details}
 const items={...details[date]}
 const names=new Set(checks[date]||[])
 if(snapshot){names.add(name);items[name]=snapshot}
 else{names.delete(name);delete items[name]}
 if(names.size){checks[date]=[...names];details[date]=items}
 else{delete checks[date];delete details[date]}
 return savePlan({...planner,checks,details})
}
function renderDaily(){
 const list=$('dailyList'),{checks,logs,details}=planner
 const days=Object.keys(checks).filter(d=>checks[d]?.length)
 const dates=[...new Set([...days,...Object.keys(logs)])].sort().reverse()
 const open=new Set([...list.querySelectorAll('details[open]')].map(el=>el.dataset.date))
 list.replaceChildren()
 const count=days.reduce((n,d)=>n+new Set(checks[d]).size,0)
 $('dailyCount').textContent=dates.length?
  '累计打卡 '+days.length+' 天 · '+count+' 项　｜　训练反馈 '+Object.keys(logs).length+' 天':
  '在训练计划中勾选动作，这里就会按日期记录。无需再手动填写。'
 let offset=0
 function more(){
  const end=Math.min(offset+7,dates.length)
  for(;offset<end;offset++){
   const d=dates[offset],names=[...new Set(checks[d]||[])],log=logs[d]
   const lifts=Object.values(log?.lifts||{})
   const titles=[...new Set([...names.map(n=>details?.[d]?.[n]?.title),log?.title].filter(Boolean))]
   const day=element(list,'details','')
   day.dataset.date=d
   day.open=open.has(d)||offset===0
   const head=element(day,'summary','')
   element(head,'b',(d===today()?'今天 · ':'')+d)
   element(head,'span',names.length?'已打卡 '+names.length+' 项':'仅反馈')
   element(head,'small',titles.join(' / ')||'训练计划')
   for(const name of new Set([...names,...lifts.map(x=>x.name)])){
    const row=element(day,'div','','dailyMove')
    const checked=names.includes(name),item=details?.[d]?.[name]
    element(row,'strong',(checked?'✓ ':'')+name)
    if(checked&&item?.target)element(row,'small','计划 · '+item.target)
    for(const x of lifts.filter(x=>x.name===name))element(row,'p','实绩 · '+x.summary)
    if(checked&&d===today())action(row,'撤销打卡',()=>{
     if(today()!==d)return renderDaily()
     if(confirm('撤销「'+name+'」的打卡？已填实绩与反馈会保留。')&&saveCheck(d,name,null)){
      renderPlan();renderDaily()
     }
    },'link')
   }
   if(log){
    element(day,'p',['反馈',feedbackText(log),log.note].filter(Boolean).join(' · '),'dayFeedback')
   }
  }
  if(offset<dates.length){
   const b=action(list,'查看更早记录',()=>{b.remove();more()},'link')
  }
 }
 more()
}
function renderData(){
 const large=page==='stats'
 if(page==='review')return
 if(large)renderDaily()
 const demo=!large&&!rows.length
 const c=$(large?'full':'mini')
 c.innerHTML=`<div class="head"><h2>${icon('graph')}训练趋势 ${demo?'<b class="tag pale">示例数据</b>':''}</h2>${large?'':'<button class="link" data-page="stats">查看全部 '+icon('arrow')+'</button>'}</div>`+graph(demo?samples:rows,large)
 const actions=large?'<div class="row"><button id="import" class="line">导入 CSV</button><button id="export" class="line">'+(rows.length?'导出 CSV':'下载模板')+'</button></div>':'<button class="link" data-page="stats">全部记录 '+icon('arrow')+'</button>'
 const display=rows.map((r,i)=>({...r,i})).reverse().slice(0,large?rows.length:3)
 $(large?'records':'recent').innerHTML=`<div class="head"><h2>${icon('list')}${large?'专项成绩':'最近训练'}</h2>${actions}</div>`+(display.length?`<div class="table"><table><thead><tr><th>训练日期</th><th>助跑摸高</th><th>原地纵跳</th><th>成功 / 尝试</th><th>操作</th></tr></thead><tbody>${display.map(r=>`<tr><td>${r.date}</td><td>${r.reach??'—'}</td><td>${r.jump??'—'}</td><td>${r.tries==null?'—':r.made+' / '+r.tries}</td><td><button data-edit="${r.i}">编辑</button><button data-delete="${r.i}">删除</button></td></tr>`).join('')}</tbody></table></div>`:'<div class="empty">暂无专项成绩，点击「记录训练」填写摸高、纵跳或扣篮成绩。</div>')
}
window.addEventListener('resize',renderData)


const video=document.querySelector('#stage video')
const clips=[{key:'dunk.demo',name:'示例 · 户外篮球场',duration:4,marks:read('dunk.demo',[])}]
let clip=clips[0],dt=0,raf=0,started=0,epoch=0,job=null,opening=0,session=null
const demo=()=>clip===clips[0],now=()=>demo()?dt:video.currentTime
const clock=(s,detail=true)=>{
 const ms=Math.round(s*1000)
 return [Math.floor(ms/60000),Math.floor(ms/1000)%60].map(v=>String(v).padStart(2,'0')).join(':')+(detail?'.'+String(ms%1000).padStart(3,'0'):'')
}
function update(){
 const t=now()
 if(demo()){
  const u=Math.min(t/3,1)
  $('ball').style.left=(12+57*u)+'%'
  $('ball').style.top=(68-194*u+158*u*u+Math.max(0,t-3)*48)+'%'
 }
 $('seek').value=t/clip.duration*10000
 $('time').innerHTML='<span>'+clock(t)+'</span><span>'+clock(clip.duration)+'</span>'
 $('saveMark').textContent='标记 '+clock(t)
}
function stop(){
 epoch++
 cancelAnimationFrame(raf);raf=0;video.pause();$('toggle').textContent='播放'
}
function seek(t){
 stop();clearPose()
 t=Math.min(clip.duration,Math.max(0,t))
 if(demo())dt=t;else video.currentTime=t
 update()
}
function loop(){
 syncPlate()
 if(demo())dt=Math.min(clip.duration,(performance.now()-started)/1000*parseFloat($('speed').value))
 update()
 if(demo()?dt>=clip.duration:video.ended||video.paused)stop()
 else raf=requestAnimationFrame(loop)
}
$('toggle').onclick=async()=>{
 if(raf||!video.paused){stop();return}
 if(now()>=clip.duration-.001)seek(0)
 clearPose()
 epoch++
 if(demo())started=performance.now()-dt*1000/parseFloat($('speed').value)
 else try{await video.play()}catch{return toast('播放失败，请检查视频编码')}
 $('toggle').textContent='暂停';loop()
}
video.onended=()=>{update();stop()}
video.onloadeddata=update
$('speed').onchange=()=>{
 video.playbackRate=parseFloat($('speed').value)
 if(demo())started=performance.now()-dt*1000/video.playbackRate
}
$('seek').oninput=()=>seek(clip.duration*$('seek').value/10000)
$('fps').onchange=()=>{
 if(!$('fps').checkValidity()||!+$('fps').value)$('fps').value=30
 write(clip.key+'.fps',+$('fps').value)
}
function step(dir){seek(now()+dir/(+$('fps').value||30))}
$('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1)
window.addEventListener('keydown',e=>{
 if(page!=='review'||e.target.closest('input,select,textarea,button,dialog')||document.querySelector('dialog[open]'))return
 if(['ArrowLeft','ArrowRight',' '].includes(e.key)){
  e.preventDefault();if(e.key===' ')$('toggle').click();else step(e.key==='ArrowLeft'?-1:1)
 }
})
function preview(){
 $('preview').innerHTML=(demo()?'<span class="poster"></span>':'<video muted playsinline preload="metadata"></video>')+'<span class="tag">'+(demo()?'示例动画':'本地视频')+'</span><span class="play"><svg width="25" height="26" viewBox="0 0 24 24"><path fill="currentColor" d="M5 4Q5 1 8 3L21 11Q23 12 21 14L8 22Q5 23 5 20Z"/></svg></span><span class="duration">'+clock(clip.duration,false)+'</span>'
 if(!demo())$('preview').querySelector('video').src=clip.url+'#t=0.05'
 $('clipTitle').textContent=clip.name
 $('clipNote').textContent=clip.marks.length+' 个标注'
}
let pendingImport=null
function selectClip(c,decoder){
 pendingImport?.()
 $('importState').hidden=true
 opening++;stop();cancelScan();clearPose();clip=c;session=null;resetEditor();$('samples').replaceChildren()
 resetPlate()
 $('clips').replaceChildren(...clips.map((v,i)=>new Option(v.name,i,false,v===clip)))
 $('jumpLinks').hidden=demo()
 $('targetTools').hidden=demo()
 $('removeClip').disabled=demo()
 video.hidden=demo();$('demo').hidden=!demo()
 if(demo()){video.removeAttribute('src');video.load();dt=0}
 else{video.src=c.url;video.load()}
 video.playbackRate=parseFloat($('speed').value)
 $('fps').value=read(c.key+'.fps',30)
 $('note').value='';$('detect').disabled=$('scan').disabled=demo()
 update();timeline();preview()
 if(demo()){
  $('manual').open=true
  status('示例动画仅演示手动复盘。导入视频后自动从头分析到片尾。')
  $('scan').textContent='重新分析全片'
 }else{
  $('manual').open=false
  analyze(null,decoder)
 }
}
$('clips').onchange=()=>selectClip(clips[+$('clips').value])
function importMessage(text){
 const box=$('importState')
 box.textContent=text
 box.hidden=false
}
for(const input of document.querySelectorAll('.anyVideo')){
 input.onclick=()=>{input.value=''}
 input.onchange=importVideo
}
$('file').onchange=importVideo
function importVideo(e){
 const f=e.target.files?.[0]
 if(!f)return
 pendingImport?.()
 show('review')
 const token=++opening
 const mov=/\.mov$/i.test(f.name)||f.type==='video/quicktime'
 const help=mov?'请先将原片下载到本机，在 Safari 或系统浏览器中点“从文件选择”。若仍无法解码，请导出 H.264 编码的 MP4 副本，改后缀无效。':'请选用本机可播放的视频，例如 H.264 编码的 MP4。'
 const key='dunk.clip.'+JSON.stringify([f.name,f.size,f.lastModified])
 const old=clips.find(c=>c.key===key)
 if(old&&!video.error){selectClip(old);return}
 let url,probe,timer,poll,done=false
 function clear(keep=false){
  clearTimeout(timer);clearInterval(poll)
  $('unlockClip').onclick=$('abortImport').onclick=null
  $('importActions').hidden=true
  if(probe){
   probe.onloadedmetadata=probe.onloadeddata=probe.oncanplay=probe.ondurationchange=probe.onerror=probe.onplaying=probe.onseeked=null
   probe.pause()
   if(!keep){probe.removeAttribute('src');probe.load();probe.remove()}
   probe=null
  }
  if(url&&!keep)URL.revokeObjectURL(url)
  url=null
 }
 function finish(keep=false){
  done=true;pendingImport=null;clear(keep)
 }
 pendingImport=()=>finish()
 function fail(reason){
  if(done)return
  finish()
  importMessage('导入失败 · '+f.name+'。'+reason+' '+help)
 }
 if(!f.size)return fail('文件为空或尚未下载到本机。')
 // Retry the same bytes with a different MIME hint. No transcoding or extension change.
 function attempt(retry){
  importMessage((retry?'正在尝试 MOV 兼容读取 · ':'正在读取首帧 · ')+f.name)
  try{
   const source=retry?f.slice(0,f.size,f.type==='video/mp4'?'video/quicktime':'video/mp4'):f
   url=URL.createObjectURL(source)
   const v=probe=document.createElement('video')
   v.className='importProbe';v.setAttribute('aria-label','本机视频预览')
   v.preload='auto';v.playsInline=true;v.muted=true;v.defaultMuted=true
   v.setAttribute('webkit-playsinline','')
   $('importActions').hidden=false
   $('importActions').after(v)
   const active=()=>!done&&probe===v&&token===opening
   $('abortImport').onclick=()=>{if(active()){finish();importMessage('已取消导入，未更改当前视频。')}}
   function reject(reason){
    if(!active())return
    if(mov&&!retry){clear();attempt(true)}else fail(reason)
   }
   function ready(){
    if(!active())return
    const duration=v.duration
    if(v.readyState<2||!v.videoWidth||!v.videoHeight||!Number.isFinite(duration)||duration<=0)return
    const c={url,key,name:f.name,duration,marks:currentProfile?[]:read(key,[])}
    finish(true)
    if(old){URL.revokeObjectURL(old.url);clips[clips.indexOf(old)]=c}else clips.push(c)
    try{selectClip(c,v)}catch{v.remove();importMessage('已解码首帧，但复盘初始化失败。请刷新后重试。')}
   }
   function missing(){
    if(v.readyState===0)return '尚未读到视频信息'
    if(!Number.isFinite(v.duration)||v.duration<=0)return '未取得有效时长'
    if(!v.videoWidth||!v.videoHeight)return '已取得时长，但未识别出视频画面尺寸'
    return '已读取 '+v.videoWidth+'×'+v.videoHeight+' · '+clock(v.duration)+'，等待首帧'
   }
   function arm(){
    clearTimeout(timer)
    timer=setTimeout(()=>{ready();if(active())reject(missing()+'超时。')},25000)
   }
   function start(){
    if(!active())return
    arm()
    importMessage(f.name+' · '+missing()+'…')
    v.play().then(ready).catch(err=>{
     if(!active())return
     if(err.name==='NotSupportedError')return reject('当前浏览器无法播放这个视频。')
     importMessage(f.name+' · '+missing()+'。'+(err.name==='NotAllowedError'?'自动播放受限，请点按播放并分析。':'播放未启动，请点按播放重试。'))
    })
   }
   $('unlockClip').onclick=start
   v.onloadeddata=v.oncanplay=v.ondurationchange=v.onplaying=v.onseeked=ready
   v.onloadedmetadata=()=>{
    ready()
    if(!active())return
    if(v.readyState<2&&v.duration>.1&&!v.currentTime)v.currentTime=.05
    start()
   }
   poll=setInterval(ready,250)
   v.onerror=()=>reject(v.error?.code===2?'读取中断，请检查原片是否已保存到本机。':'浏览器未能解码画面，可能不支持该编码或文件不完整。')
   v.src=url;v.load();start()
  }catch{fail('无法打开本地文件或初始化播放器。')}
 }
 attempt(false)
}
video.onerror=()=>{if(!pendingImport&&!demo()&&video.getAttribute('src'))importMessage('当前视频解码失败。请用系统浏览器打开，或选择 H.264 编码的 MP4 副本。')}
$('removeClip').onclick=()=>{
 if(demo()||!confirm('从列表移除此视频并清除本机标注与帧率设置？原文件不受影响。'))return
 try{if(!currentProfile){localStorage.removeItem(clip.key);localStorage.removeItem(clip.key+'.fps')}}catch{return toast('无法清除本地记录')}
 URL.revokeObjectURL(clip.url);clips.splice(clips.indexOf(clip),1);selectClip(clips.at(-1))
}
const phases=['助跑','下沉','起跳','腾空最高点','出手','触框','落地','其他']
$('phase').replaceChildren(...phases.map(v=>new Option(v,v)))
function setMarks(next){
 if(!write(clip.key,next))return false
 clip.marks=next;timeline();$('clipNote').textContent=next.length+' 个标注';return true
}
$('mark').onsubmit=e=>{
 e.preventDefault();stop()
 const mark={time:now(),phase:$('phase').value,note:$('note').value.trim()}
 if(setMarks([...clip.marks,mark].sort((a,b)=>a.time-b.time))){$('note').value='';toast('已标记 '+clock(mark.time))}
}
function timeline(){
 const list=$('timeline');list.innerHTML=clip.marks.length?'':'<p class="empty">暂无标注</p>'
 clip.marks.forEach((m,i)=>{
  const el=document.createElement('div');el.className='item'
  el.innerHTML='<button></button><div><strong></strong><p></p></div><button class="muted">删除</button>'
  el.firstChild.textContent=clock(m.time)
  el.firstChild.onclick=()=>{seek(m.time);$('stage').scrollIntoView({block:'center'})}
  el.querySelector('strong').textContent=m.phase;el.querySelector('p').textContent=m.note
  el.lastChild.onclick=()=>{if(confirm('删除此标注？'))setMarks(clip.marks.filter((_,j)=>j!==i))}
  list.append(el)
 })
 const start=clip.marks.find(m=>m.phase==='起跳'),end=clip.marks.find(m=>m.phase==='落地'&&m.time>start?.time)
 $('feedback').textContent=start&&end?'按手动标记，首次起跳到后续首次落地间隔 '+(end.time-start.time).toFixed(3)+' 秒。请确认属于同一次动作。':''
}


const names=['鼻','左眼内','左眼','左眼外','右眼内','右眼','右眼外','左耳','右耳','嘴左','嘴右','左肩','右肩','左肘','右肘','左腕','右腕','左小指','右小指','左食指','右食指','左拇指','右拇指','左髋','右髋','左膝','右膝','左踝','右踝','左跟','右跟','左脚尖','右脚尖']
const links=[[11,12],[11,23],[12,24],[23,24],[11,13],[13,15],[12,14],[14,16],[23,25],[25,27],[24,26],[26,28],[27,29],[29,31],[28,30],[30,32]]
const visible=DunkMotion.visible
function angle(a,b,c,w,h){
 if(![a,b,c].every(visible))return null
 const x=(a.x-b.x)*w,y=(a.y-b.y)*h,u=(c.x-b.x)*w,v=(c.y-b.y)*h
 const d=Math.hypot(x,y),f=Math.hypot(u,v)
 if(Math.min(d,f)<Math.max(6,.02*Math.min(w,h)))return null
 return Math.round(Math.acos(Math.min(1,Math.max(-1,(x*u+y*v)/(d*f))))*180/Math.PI)
}
function evaluate(poses,w,h,t){
 const r={t,angles:[],points:[],msg:''}
 if(poses.length!==1){
  r.msg=poses.length?'检测到多人，不能判断单人动作。':'未识别到人体，不能判断动作。';return r
 }
 const pts=r.points=poses[0]
 for(const i of [0,1]){
  r.angles.push(angle(pts[23+i],pts[25+i],pts[27+i],w,h))
  r.angles.push(angle(pts[11+i],pts[13+i],pts[15+i],w,h))
 }
 if(!r.angles.some(v=>v!==null))r.msg='关键点可能被遮挡、出画、距离过近或可见度不足，不能判断动作。'
 return r
}
let selection=null,drag=null
function resetSelection(){
 selection=drag=null
 $('targetLayer').hidden=$('targetRect').hidden=$('followTarget').hidden=true
 $('pickTarget').textContent='框选远景 / 多人目标'
 $('followTarget').textContent='跟踪此人'
 $('targetHint').textContent='全片用 Lite 初筛，必要时用 Full 局部复核。选清晰帧框住一人全身后，Full 每秒采样 24 次双向跟踪，耗时较长。'
}
function clearPose(){
 resetSelection()
 $('closeup').hidden=true
 $('bones').hidden=true;$('analysis').replaceChildren()
}
const layer=$('targetLayer')
$('pickTarget').onclick=()=>{
 if(!layer.hidden){resetSelection();return}
 if(video.readyState<2||video.seeking)return toast('请等当前画面解码完成再框选')
 stop();clearPose()
 layer.hidden=false
 $('pickTarget').textContent='取消框选'
 $('targetHint').textContent='在画面上拖出矩形，尽量贴近全身并避开旁人。可重新拖动。开始跟踪会替换当前分析。'
 $('stage').scrollIntoView({block:'center'})
}
function pointerPosition(e){
 const b=video.getBoundingClientRect()
 const scale=Math.min(b.width/video.videoWidth,b.height/video.videoHeight)
 const w=video.videoWidth*scale,h=video.videoHeight*scale
 const clamp=n=>Math.min(1,Math.max(0,n))
 return {x:clamp((e.clientX-b.left-(b.width-w)/2)/w),
  y:clamp((e.clientY-b.top-(b.height-h)/2)/h),w,h,left:(b.width-w)/2,top:(b.height-h)/2}
}
layer.onpointerdown=e=>{
 if(!e.isPrimary||e.button!==0)return
 layer.setPointerCapture(e.pointerId)
 drag=pointerPosition(e);selection=null
 $('targetRect').hidden=$('followTarget').hidden=true
}
layer.onpointermove=e=>{
 if(!drag||!e.isPrimary)return
 const p=pointerPosition(e)
 const x=Math.min(p.x,drag.x),y=Math.min(p.y,drag.y),w=Math.abs(p.x-drag.x),h=Math.abs(p.y-drag.y)
 const rect=$('targetRect')
 rect.hidden=false
 Object.assign(rect.style,{left:p.left+x*p.w+'px',top:p.top+y*p.h+'px',width:w*p.w+'px',height:h*p.h+'px'})
 selection={x,y,w,h,t:video.currentTime}
}
layer.onpointerup=e=>{
 if(!drag||!e.isPrimary)return
 layer.onpointermove(e);drag=null
 if(selection.w*video.videoWidth<16||selection.h*video.videoHeight<48){
  selection=null;$('targetRect').hidden=true
  $('targetHint').textContent='选区太小。请重新拖动，包含完整躯干和双脚。'
  return
 }
 $('followTarget').hidden=false
 $('targetHint').textContent=clock(selection.t)+' · 确认只框住一名目标后开始跟踪。若选错可重新拖动。'
}
layer.onpointercancel=resetSelection
window.addEventListener('resize',()=>{if(!layer.hidden)resetSelection()})
$('followTarget').onclick=()=>{
 if(!selection||drag)return
 const box=selection
 if(box.candidate&&Math.abs(video.currentTime-box.t)>.035){
  clearPose();return toast('画面已变化，请重新点选候选时间')
 }
 cancelScan();analyze(box)
 $('scanPanel').scrollIntoView({block:'center'})
}
const joints=['左膝','左肘','右膝','右肘']
function paintPose(r,torso){
 clearPose()
 const canvas=$('bones'),w=canvas.width=video.videoWidth,h=canvas.height=video.videoHeight
 const ctx=canvas.getContext('2d'),pts=r.points
 canvas.hidden=false
 ctx.lineWidth=Math.max(1,Math.min(Math.min(w,h)/150,(torso??1)*h/24));ctx.strokeStyle='#77ffe0'
 for(const [a,b] of links){
  if(!visible(pts[a])||!visible(pts[b]))continue
  ctx.beginPath();ctx.moveTo(pts[a].x*w,pts[a].y*h);ctx.lineTo(pts[b].x*w,pts[b].y*h);ctx.stroke()
 }
 const labels=[]
 pts.forEach((p,i)=>{
  if(!visible(p))return
  ctx.beginPath();ctx.arc(p.x*w,p.y*h,ctx.lineWidth*1.4,0,Math.PI*2)
  ctx.fillStyle='#ff5d1a';ctx.strokeStyle='white';ctx.stroke();ctx.fill()
  labels.push(names[i]+' '+Math.round(p.visibility*100)+'%')
 })
 let out='<strong>'+clock(r.t)+' · 可见点 '+labels.length+'/33</strong>'
 if(r.msg)out+='<p>'+r.msg+'</p>'
 else{
  out+='<p>'+r.angles.map((a,i)=>joints[i]+(a===null?'不能判断':a+'°')).join(' · ')+'</p>'
  if(r.angles.includes(null))out+='<p class="muted">缺失角度的关节可见度不足、出画或投影过短，不能判断。</p>'
 }
 if(labels.length)out+='<details><summary>关键点可见置信度 ≥70%</summary>'+labels.join(' · ')+'</details>'
 $('analysis').innerHTML=out
 if(!r.msg){
  const button=document.createElement('button')
  button.className='line';button.textContent='将角度填入标注'
  button.onclick=()=>{
   const note=$('note')
   const summary='模型估算（二维）'+r.angles.map((a,i)=>a===null?'':joints[i]+a+'°').filter(Boolean).join('、')
   const merged=[note.value,summary].filter(Boolean).join('\n')
   if(merged.length>note.maxLength)return toast('标注过长，请缩短内容。')
   note.value=merged;$('manual').open=true;$('mark').scrollIntoView({block:'center'})
  }
  $('analysis').append(button)
 }
}
const modelPromises=new Map()
const fullPath=new URL('vendor/pose_landmarker_full.task',document.baseURI).href
let fullBuffer=null
if(location.protocol==='http:')fetch(fullPath,{method:'HEAD',cache:'no-store'}).then(r=>{
 if(!r.ok)$('fullLocal').hidden=false
}).catch(()=>{$('fullLocal').hidden=false})
$('chooseFull').onclick=()=>{
 $('fullPicker').value=''
 $('fullPicker').click()
}
$('fullPicker').onchange=async e=>{
 const file=e.target.files[0]
 if(!file)return
 const note=$('fullNote')
 if(file.name!=='pose_landmarker_full.task'||file.size!==9398198){
  note.textContent='文件名或大小不符，请选择 vendor 中的 pose_landmarker_full.task。'
  return
 }
 $('chooseFull').disabled=true
 try{
  note.textContent='正在本机校验 Full…'
  const bytes=await file.arrayBuffer()
  const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('')
  if(sha!=='4eaa5eb7a98365221087693fcc286334cf0858e2eb6e15b506aa4a7ecdcec4ad'){
   note.textContent='模型校验失败。请使用本项目已核验的 Full 文件。'
   return
  }
  fullBuffer=bytes
  await getModel('full')
  $('chooseFull').hidden=true
  note.textContent='Full 已校验并在本页加载。可以导入视频、重新分析或框选跟踪。刷新后需重新选择。'
 }catch{
  note.textContent='本地 Full 校验或加载失败，请检查浏览器和设备内存。'
 }finally{$('chooseFull').disabled=false}
}
const assets={
 lite:[5777746,'59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a'],
 full:[9398198,'4eaa5eb7a98365221087693fcc286334cf0858e2eb6e15b506aa4a7ecdcec4ad'],
 simd:[9574032,'f00ec4731faa23b3e714d00e88d4d10e2df5c0a427d3a2b4ae6e3526fdd14ef7'],
 basic:[9448638,'3821ea9b1f7fb8c549ef2a064ef5c85750bf375c545a49fd6eea0df44a95f1f4']
}
let wasmURL,preparing=false,modelQueue=Promise.resolve()
const downloads=new Map(),readyModels=new Set(),temporaryAssets=new Set()
function modelNote(text){
 for(const el of document.querySelectorAll('.modelState')){
  el.hidden=false;el.textContent=text
 }
}
async function readAsset(key,url,signal,report){
 const [size,hash]=assets[key]
 const valid=async bytes=>{
  if(bytes.byteLength!==size)return false
  if(!globalThis.crypto?.subtle)return false
  const digest=await crypto.subtle.digest('SHA-256',bytes)
  return Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('')===hash
 }
 let cache
 try{
  cache=await caches.open('dunklab-models-v1')
  const hit=await cache.match(url)
  if(hit){
   const bytes=await hit.arrayBuffer()
   if(await valid(bytes)){report(size,'缓存');return bytes}
   await cache.delete(url)
  }
 }catch{cache=null}
 const res=await fetch(url,{signal,cache:'no-cache'})
 if(!res.ok)throw Error('HTTP '+res.status)
 let bytes
 if(res.body?.getReader){
  const reader=res.body.getReader()
  bytes=new Uint8Array(size)
  let offset=0
  for(;;){
   const {value,done}=await reader.read()
   if(done)break
   if(offset+value.length>size){await reader.cancel();throw Error('size')}
   bytes.set(value,offset);offset+=value.length;report(offset)
  }
  if(offset!==size)throw Error('size')
 }else bytes=new Uint8Array(await res.arrayBuffer())
 if(!await valid(bytes))throw Error('integrity')
 let saved=false
 if(cache)try{await cache.put(url,new Response(bytes));saved=true}catch{}
 report(size,saved?'已缓存':'仅本页')
 return bytes
}
function getModel(variant='lite'){
 if(variant!=='lite'&&variant!=='full')throw Error('variant')
 if(modelPromises.has(variant))return modelPromises.get(variant)
 const controller=new AbortController()
 const {signal}=controller
 downloads.set(variant,controller)
 const loading=modelQueue.then(async()=>{
  if(signal.aborted)throw Error('cancel')
  const name=variant==='lite'?'Lite':'Full',start=performance.now()
  const elapsed=()=>((performance.now()-start)/1000).toFixed(1)+' 秒'
  modelNote(name+' · 正在打开识别组件…')
  const {FilesetResolver,PoseLandmarker}=await import('./vendor/vision_bundle.mjs')
  const files=await FilesetResolver.forVisionTasks(new URL('vendor/wasm',document.baseURI).href)
  // Older local servers can restrict blob fetches. Keep the original WASM
  // loader path there instead of failing after downloading the runtime.
  if(!wasmURL){
   const test=URL.createObjectURL(new Blob(['ok']))
   try{if(await (await fetch(test)).text()!=='ok')throw Error('blob')}
   catch{wasmURL=files.wasmBinaryPath;temporaryAssets.add('runtime')}
   finally{URL.revokeObjectURL(test)}
  }
  const manual=variant==='full'&&fullBuffer
  const wasmKey=files.wasmBinaryPath.includes('nosimd')?'basic':'simd'
  const total=(wasmURL?0:assets[wasmKey][0])+(manual?0:assets[variant][0])
  const sizes={},sources={}
  let last=0
  const read=(key,url)=>readAsset(key,url,signal,(n,source)=>{
   sizes[key]=n
   if(source){
    sources[key]=source
    if(source==='仅本页')temporaryAssets.add(key)
    else temporaryAssets.delete(key)
   }
   if(signal.aborted||(!source&&performance.now()-last<150))return
   last=performance.now()
   const loaded=Object.values(sizes).reduce((a,b)=>a+b,0)
   modelNote(name+' · 读取资源 '+(loaded/1e6).toFixed(1)+' / '+(total/1e6).toFixed(1)+' MB · '+elapsed())
  })
  const [binary,weights]=await Promise.all([
   wasmURL?null:read(wasmKey,files.wasmBinaryPath),
   manual?fullBuffer.slice(0):read(variant,variant==='full'?fullPath:new URL('vendor/pose_landmarker_lite.task',document.baseURI).href)
  ])
  if(signal.aborted)throw Error('cancel')
  if(binary)wasmURL=URL.createObjectURL(new Blob([binary],{type:'application/wasm'}))
  const source=[...new Set(Object.values(sources))].join(' / ')||'本机'
  const init=performance.now()
  modelNote(name+' · '+source+' · 正在初始化…')
  const model=await PoseLandmarker.createFromOptions({...files,wasmBinaryPath:wasmURL},{
   baseOptions:{modelAssetBuffer:new Uint8Array(weights),delegate:'CPU'},
   runningMode:'IMAGE',numPoses:5,minPoseDetectionConfidence:.6,minPosePresenceConfidence:.6
  })
  if(signal.aborted){model.close();throw Error('cancel')}
  readyModels.add(variant)
  modelNote(name+' 就绪 · '+source+' · 读取 '+((init-start)/1000).toFixed(1)+' 秒 · 初始化 '+((performance.now()-init)/1000).toFixed(1)+' 秒')
  return model
 }).catch(err=>{
  if(!signal.aborted)modelNote((err.message==='integrity'||err.message==='size')?'资源校验失败，请刷新重试。':'模型加载失败，请检查网络或切换到系统浏览器重试。')
  controller.abort()
  if(modelPromises.get(variant)===loading)modelPromises.delete(variant)
  throw Error(variant,{cause:err})
 }).finally(()=>{if(downloads.get(variant)===controller)downloads.delete(variant)})
 modelQueue=loading.catch(()=>{})
 modelPromises.set(variant,loading)
 return loading
}
function stopDownloads(){
 for(const [variant,c] of downloads){
  if(readyModels.has(variant))continue
  c.abort();modelPromises.delete(variant)
  modelNote('已取消加载，已完成的缓存仍可复用。')
 }
}
$('warmModels').onclick=async()=>{
 if(job)return toast('分析进行中，当前任务会按需加载模型')
 if(preparing){preparing=false;stopDownloads();return}
 preparing=true
 $('warmModels').textContent='取消预加载'
 try{
  await getModel('lite')
  if(!preparing||job)return
  await getModel('full')
  if(preparing)modelNote('Lite 和 Full 已就绪，本页可以直接分析。'+(temporaryAssets.size?'部分资源未能保存，刷新后可能重新下载。':'浏览器清理缓存后需重新加载。'))
 }catch{}finally{
  preparing=false
  $('warmModels').textContent=readyModels.size===2?'模型已就绪':'提前加载模型'
 }
}
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))
function status(s){$('motion').textContent=s}
function finishJob(){
 job=null
 $('progress').hidden=true
 $('detect').disabled=demo()
 $('scan').textContent='重新分析全片'
}
function cancelScan(){
 if(!job)return
 if(!preparing)stopDownloads()
 job.release()
 finishJob()
 status('已取消，未生成本次报告。可重新分析全片。')
}
async function decoded(v,active){
 const start=performance.now()
 while(v.seeking||v.readyState<2){
  if(!active())return false
  if(v.error||performance.now()-start>12000)throw Error('decode')
  await delay(10)
 }
 return active()
}
function detector(v){
 const W=v.videoWidth,H=v.videoHeight
 const input=document.createElement('canvas'),ctx=input.getContext('2d')
 const patch=document.createElement('canvas')
 patch.width=12;patch.height=60
 const rgb=patch.getContext('2d',{willReadFrequently:true})
 let box
 function detect(model,region){
  box=region||{x:0,y:0,w:1,h:1}
  const sw=box.w*W,sh=box.h*H
  const scale=region?640/Math.max(sw,sh):Math.min(1,960/Math.max(W,H))
  const w=Math.max(1,Math.round(sw*scale)),h=Math.max(1,Math.round(sh*scale))
  if(input.width!==w)input.width=w
  if(input.height!==h)input.height=h
  ctx.drawImage(v,box.x*W,box.y*H,sw,sh,0,0,w,h)
  return model.detect(input).landmarks.map(points=>DunkMotion.remap(points,box))
 }
 // Colour changes can veto a match. Similar colours cannot prove identity.
 detect.color=r=>{
  const p=r.points
  const dx=(p[23].x+p[24].x-p[11].x-p[12].x)*W/2
  const dy=(p[23].y+p[24].y-p[11].y-p[12].y)*H/2
  rgb.clearRect(0,0,12,60)
  const offsets=[0,-.35,-.19,.19,.35]
  offsets.forEach((d,i)=>{
   const side=Math.max(2,(i ? .12 : .24)*r.s*H)
   rgb.drawImage(v,r.x*H+d*dx-side/2,r.y*H+d*dy-side/2,side,side,0,i*12,12,12)
  })
  const pixels=rgb.getImageData(0,0,12,60).data
  const zones=offsets.map((_,i)=>{
   const avg=[0,0,0]
   for(let j=i*576;j<(i+1)*576;j+=4){
    if(pixels[j+3]!==255)return null
    for(let c=0;c<3;c++)avg[c]+=pixels[j+c]
   }
   return avg.map(n=>n/144)
  })
  return {center:zones[0],sides:zones.slice(1)}
 }
 return detect
}
async function sampleFrame(v,model,detect,state,active,region,confirmCore){
 const local=!!state.focused
 function infer(engine,crop,isFull){
  if(isFull)state.fullCalls=(state.fullCalls||0)+1
  try{return detect(engine,crop)}catch(err){throw Error(isFull?'full':'lite',{cause:err})}
 }
 const primary=infer(model,region,local)
 const aspect=v.videoWidth/v.videoHeight
 const minSize=local?Math.max(16/v.videoHeight,.009):.045
 const box=region||state.predictedRegion(),mode=$('mode').value
 if(!DunkMotion.needsReview(primary,box,aspect,minSize,mode))return {poses:primary}
 // Keep the decoder parked at this exact time while Full loads. No fallback
 // to a Lite observation if Full cannot run or the job has been replaced.
 if(!local&&!state.fullCalls)status('Lite 初筛中，正在加载本地 Full 复核当前画面…')
 const full=local?model:await getModel('full')
 if(!active())return
 const frame=DunkMotion.verifyFrame(primary,box,aspect,minSize,mode,b=>infer(full,b,true),confirmCore)
 if(frame.retried)state.retries=(state.retries||0)+1
 if(frame.recovered)state.verified=(state.verified||0)+1
 if(frame.reason)state.conflicts=(state.conflicts||0)+1
 return frame
}
async function follow(v,model,detect,box,active,bar){
 const aim=DunkMotion.focus(box,v.videoWidth,v.videoHeight)
 const end=Math.max(0,clip.duration-.001),anchor=Math.min(end,box.t)
 const rate=24,before=Math.floor(anchor*rate),after=Math.floor((end-anchor)*rate)
 bar.max=before+after+1;bar.value=0
 async function stepAt(branch,t,label){
  if(!active())return false
  v.currentTime=t
  if(!await decoded(v,active))return false
  if(Math.abs(v.currentTime-t)>.035)throw Error('decode')
  const frame=await sampleFrame(v,model,detect,aim.state,active,branch.region(),
   rows=>branch.confirmCore(rows,t,detect.color))
  if(!active())return false
  const ok=branch.add(frame.poses,t,detect.color,frame.reason,frame.verifiedModes,frame.coreOnly,crop=>{
   aim.state.fullCalls=(aim.state.fullCalls||0)+1
   return detect(model,crop)
  })
  bar.value++
  status('Full 局部跟踪 · '+label+' · '+clock(t)+' · 已检查 '+aim.state.total+' 帧，遇到不确定时停止该方向。')
  await delay(8)
  return active()&&ok
 }
 if(!await stepAt(aim.forward,anchor,'核对选区'))return aim.state
 const back=aim.backward()
 for(let i=1;i<=after;i++)if(!await stepAt(aim.forward,anchor+i/rate,'向后'))break
 for(let i=1;i<=before;i++)if(!await stepAt(back,anchor-i/rate,'向前'))break
 return aim.finish(back)
}
async function analyze(box,decoder){
 if(job){cancelScan();return}
 if(demo())return
 const alternatives=box?session?.candidates:null
 stop();clearPose();session=null;autoCuts([])
 $('samples').replaceChildren()
 // Preserve the element that actually decoded a frame, including its playback permission.
 const v=decoder||document.createElement('video')
 if(!decoder){
  v.muted=true;v.playsInline=true;v.preload='auto';v.src=clip.url
 }else{
  $('progress').after(v)
  if(v.currentTime!==0||v.seeking)v.currentTime=0
 }
 const task=job={start:performance.now(),release(){v.pause();v.removeAttribute('src');v.load();v.remove()}}
 const active=()=>job===task
 const bar=$('progress')
 bar.hidden=false;bar.removeAttribute('value')
 $('detect').disabled=true;$('scan').textContent=box?'取消跟踪':'取消分析'
 status(box?'正在加载本地 Full 模型…':'正在加载本地 Lite 模型…')
 try{
  const model=await getModel(box?'full':'lite')
  if(!active())return
  task.start=performance.now()
  status('正在解码视频…')
  if(!await decoded(v,active))return
  const detect=detector(v)
  if(box){
   const result=await follow(v,model,detect,box,active,bar)
   if(active()){result.candidates=alternatives;session=result;renderTracks()}
   return
  }
  const track=DunkMotion.tracker(v.videoWidth/v.videoHeight)
  const duration=clip.duration,count=Math.ceil(duration*12)
  bar.max=count+1
  for(let i=0;i<=count;i++){
   const t=i/count*Math.max(0,duration-.001)
   if(i)v.currentTime=t
   if(!await decoded(v,active))return
   if(Math.abs(v.currentTime-t)>.035)throw Error('decode')
   const frame=await sampleFrame(v,model,detect,track,active)
   if(!active())return
   track.add(frame.poses,t,detect.color,frame.verifiedModes)
   bar.value=i+1
   status('Lite 全片采样 '+Math.floor(100*bar.value/bar.max)+'% · '+clock(t)+' / '+clock(duration)+' · '+bar.value+' 帧 · Full 复核 '+(track.fullCalls||0)+' 次')
   await delay(8)
   if(!active())return
  }
  // Sparse search only after the full scan. Keep candidate frames independent.
  if(!track.tracks.some(a=>a.length>=5)){
   track.candidates=track.tracks.map(a=>a[Math.floor(a.length/2)]).slice(0,8)
   const steps=Math.min(6,Math.ceil(duration*2))
   bar.max=steps;bar.value=0
   for(let i=0;i<steps;i++){
    const t=(i+.5)*duration/steps
    status('全景未找到连续目标，正在分区查找可框选的人物 · '+(i+1)+' / '+steps)
    v.currentTime=t
    if(!await decoded(v,active))return
    if(Math.abs(v.currentTime-t)>.035)continue
    const found=DunkMotion.findTargets(crop=>detect(model,crop),v.videoWidth,v.videoHeight,t)
    for(const r of found)if(!track.candidates.some(q=>q.t===r.t&&q.x===r.x))track.candidates.push(r)
    bar.value=i+1
    await delay(10)
    if(!active())return
   }
  }
  session=track
  renderTracks()
 }catch(err){
  if(active()){
   session=null;$('samples').replaceChildren()
   if(err.message==='full'&&!fullBuffer&&location.protocol==='http:')$('fullLocal').hidden=false
   const reason=err.message==='decode'?'视频解码中断，请检查编码。':err.message==='full'?
    '本地 Full 复核失败，请检查模型文件、本地服务版本与设备内存。未用 Lite 代替复核。':
    '本机识别失败，请检查本地 HTTP 打开方式、模型及 WebAssembly 支持。'
   status(reason+'未生成报告，可重试或手动复盘。')
  }
 }finally{
  if(active()){task.release();finishJob()}
 }
}
async function inspect(row,candidate=false){
 seek(row.t)
 const id=epoch
 try{
  if(!await decoded(video,()=>id===epoch))return
  paintPose(candidate?{t:row.t,points:row.points,msg:'候选位置，身份尚未确认。'}:evaluate([row.points],video.videoWidth,video.videoHeight,row.t),row.s)
  const zoom=$('closeup'),ctx=zoom.getContext('2d')
  const W=video.videoWidth,H=video.videoHeight
  const size=Math.min(W,H,Math.ceil(row.s*H*5.6))
  const x=Math.max(0,Math.min(W-size,row.x*H-size/2))
  const y=Math.max(0,Math.min(H-size,(row.y+.18*row.s)*H-size/2))
  zoom.width=zoom.height=480
  for(const source of [video,$('bones')])ctx.drawImage(source,x,y,size,size,0,0,480,480)
  zoom.hidden=false
  zoom.scrollIntoView({block:'center'})
  return true
 }catch{toast('未能解码该画面')}
}
function element(parent,tag,label,cls=''){
 const el=document.createElement(tag)
 el.textContent=label;el.className=cls;parent.append(el)
 return el
}
function action(parent,label,fn,cls='line'){
 const b=element(parent,'button',label,cls)
 b.onclick=fn
 return b
}
function evidence(parent,rows){
 const wrap=element(parent,'div','','evidence')
 for(const r of new Set(rows))action(wrap,clock(r.t),()=>inspect(r))
}
function renderTracks(){
 const {total,multi,usable,ambiguous,rejected,focused,stops=[],excluded=[]}=session
 const tracks=focused?session.tracks:session.tracks.filter(a=>a.length>=5)
 const panel=$('samples')
 panel.replaceChildren()
 const mode=$('mode').value
 const unsure=focused||multi>0||session.tracks.length>1||ambiguous>0||rejected>0||session.verified||session.conflicts
 const candidates=session.candidates||[]
 const longestRun=a=>DunkMotion.runs(a,mode).reduce((n,g)=>Math.max(n,g.length),0)
 const sizes=tracks.map(longestRun)
 const best=tracks.reduce((n,a,i)=>sizes[i]>sizes[n]||sizes[i]===sizes[n]&&a.length>tracks[n].length?i:n,0)
 if(job)session.scanSeconds=((performance.now()-job.start)/1000).toFixed(1)
 status((focused?'Full 局部跟踪结束 · 24':'Lite 已扫描全片 · 约 12')+' 次采样/秒 · '+(session.scanSeconds?'扫描用时 '+session.scanSeconds+' 秒（含中途复核） · ':'')+total+' 个时点中 '+usable+' 个可定位躯干。'+
  (session.fullCalls?'Full 局部推理 '+session.fullCalls+' 次。':'')+
  (session.retries?'同帧复核 '+session.retries+' 次，双尺度结果一致且关键点可用 '+(session.verified||0)+' 次。':'')+
  (multi?'检测到多人（'+multi+' 帧）。':'')+(ambiguous?'已排除位置重叠或匹配不明的候选。':'')+
  (rejected?'已排除过小、遮挡或结构异常的骨架。':'')+
  (candidates.length&&(!focused||usable<9)?'找到 '+candidates.length+' 个候选位置，请在动作报告中选人。':
   !tracks.length?'无法判断。可在清晰帧重新框选。':unsure?'请在动作报告中核对目标身份。':'请回看骨架核对目标。'))
 if(candidates.length){
  const choices=focused?element(panel,'details',''):panel
  if(focused){
   element(choices,'summary','换一个候选重新跟踪')
   choices.open=usable<9
  }
  element(choices,'p','点一个时间查看骨架，确认是你后点「确认目标并双向跟踪」。每次只从所选画面开始，其他候选不参与拼接。','notice')
  const list=element(choices,'div','','evidence')
  for(const r of [...candidates].sort((a,b)=>a.t-b.t))action(list,clock(r.t)+' · 距左 '+Math.round(r.x/r.aspect*100)+'%',async()=>{
   if(!await inspect(r,true)||!list.isConnected)return
   if(Math.abs(video.currentTime-r.t)>.035){clearPose();return toast('无法准确定位，请换一个时间')}
   selection=DunkMotion.candidateBox(r)
   $('followTarget').textContent='确认目标并双向跟踪'
   $('followTarget').hidden=false
   $('targetHint').textContent=clock(r.t)+' · 请核对下方骨架。位置不对可换候选或在原画面手动框选。'
   $('targetTools').scrollIntoView({block:'center'})
  })
 }
 for(const stop of stops){
  const note=element(panel,'div','','notice')
  element(note,'p',clock(stop.t)+' · '+(stop.dir>0?'往片尾':'往片头')+' · '+stop.reason+'。已停止，不跨中断关联。')
  action(note,'回看停止位置',()=>{seek(stop.t);$('stage').scrollIntoView({block:'center'})})
 }
 if(excluded.length){
  const first=excluded.reduce((a,b)=>a.t<b.t?a:b)
  element(panel,'p','仅保留肩髋定位的时点共 '+excluded.length+' 个，首次在 '+clock(first.t)+'（'+first.joint+'位置冲突）。这些时点不提供关节角度或动作证据，前后分段判断。','notice')
 }
 if(!tracks.length){
  if(candidates.length){
   element(panel,'p','暂时只有零散定位，无法判断动作。请选肩髋清晰、与旁人分开的时点开始跟踪。')
   return
  }
  element(panel,'p','没有可分辨的连续目标。'+(ambiguous?'目标重叠或身份不明确。':rejected?'有候选，但未通过躯干可见度、大小或骨架结构检查。':focused?'':'全景未检出可用人体。')+'请在肩髋清晰、人物分开的画面框选一人全身。无法判断动作阶段。')
  return
 }
 if(focused&&usable<9){
  element(panel,'p','仅连续定位 '+usable+' 个采样点，不足三分之一秒，无法判断动作。请回看停止位置，换一帧肩髋清晰、无遮挡的画面重新框选。')
  return
 }
 const coverage=element(panel,'div','','coverage')
 function describe(rows){
  coverage.replaceChildren()
  const groups=DunkMotion.runs(rows,mode)
  const count=groups.reduce((n,g)=>n+g.length,0)
  const longest=groups.reduce((a,b)=>a.length>=b.length?a:b,[])
  const span=rows.at(-1).t-rows[0].t
  element(coverage,'strong','目标连续跟踪 '+span.toFixed(2)+' 秒 / 全片 '+clip.duration.toFixed(2)+' 秒')
  element(coverage,'p','该段中符合当前动作关键点条件的采样为 '+count+' / '+rows.length+'。'+
   (longest.length?'最长连续可用区间 '+clock(longest[0].t)+' – '+clock(longest.at(-1).t)+'。':'无可用区间。')+
   '缺失处不插值，不跨段判断。','muted')
  const strip=element(coverage,'div','','coverageStrip')
  strip.setAttribute('aria-hidden','true')
  for(const g of groups){
   const mark=element(strip,'span','')
   mark.style.left=100*g[0].t/clip.duration+'%'
   mark.style.width=100*(g.at(-1).t-g[0].t)/clip.duration+'%'
  }
  element(coverage,'small','绿色为该目标关键点可用区间，灰色为其余时间。覆盖不代表动作已识别。')
  const pairs=mode==='clean'?[13,15,25,27]:mode==='dunk'?[25,27,31]:[25,27]
  const missing=pairs.map(i=>[names[i].slice(1),rows.filter(r=>!visible(r.points[i])||!visible(r.points[i+1])).length])
  if(missing.some(([,n])=>n))element(coverage,'p','双侧关键点不齐的采样数（可重叠） · '+missing.map(([name,n])=>name+' '+n+' / '+rows.length).join('，')+'。请让这些位置完整入镜并避开遮挡。','muted')
  if(rows.some(r=>!r.coreOnly&&r.verifiedModes&&!r.verifiedModes.includes(mode))){
   element(coverage,'p','部分复核帧缺少当前模式所需的证据，已排除。可选好动作后重新分析。','muted')
  }
 }
 describe(tracks[best])
 const report=element(panel,'div','')
 function showTrack(rows,n){
  report.replaceChildren()
  const events=DunkMotion.training(rows,mode)
  autoCuts(events,rows)
  element(report,'h3','片段 '+(n+1)+' · '+rows.length+' 帧')
  element(report,'p',clock(rows[0].t)+' – '+clock(rows.at(-1).t)+'。点击时间回看骨架，若目标变化请忽略该段。','muted')
  element(report,'p','仅采用可见度估计至少 70% 且在画面内的相关点。可见度不代表阶段正确率。时间为采样位置，可能漏掉短动作或跟错人。','muted')
  const valid=DunkMotion.runs(rows,mode).reduce((n,g)=>n+g.length,0)
  if(!events.length){
   element(report,'p','动作无法可靠判断。'+(mode==='dunk'?valid+' 帧可见双膝、踝和脚尖，未找到有前后参照的完整升降轨迹。':mode==='clean'?'未找到连续清晰的低位提拉、腕部移向肩高和髋部回落序列。':'没有满足可见性和连续位移条件的观察。'),'notice')
   const partial=DunkMotion.torsoMotion(rows)
   if(partial.length){
    element(report,'h3','可回看的局部运动')
    element(report,'p','以下仅描述双肩和双髋在画面中的共同位移。镜头移动也会造成这种变化，不能确认动作阶段、离地或发力。未据此生成剪辑。','muted')
    for(const p of partial){
     element(report,'strong',clock(p.frames[0].t)+' – '+clock(p.frames[2].t)+' · 肩髋共同'+p.direction)
     evidence(report,p.frames)
    }
   }else evidence(report,[rows[0],rows[Math.floor(rows.length/2)],rows.at(-1)])
  }
  events.forEach((phases,i)=>{
   element(report,'h3',({dunk:'疑似跳跃 ',clean:'疑似高翻序列 ',other:'运动观察 '})[mode]+(i+1))
   if(mode==="dunk" && phases.length===3)element(report,'p','助跑无法判断，起跳前的连续位移或双踝交替证据不足。','muted')
   for(const p of phases){
    const card=element(report,'section','','phaseCard')
    element(card,'strong',p.name+' · '+clock(p.frames[0].t)+' – '+clock(p.frames.at(-1).t))
    element(card,'p',p.note)
    evidence(card,p.frames)
    if(p.drill)element(card,'p','练习建议 · '+p.drill,'practice')
   }
  })
 }
 if(!unsure){showTrack(tracks[0],0);return}
 const picker=document.createElement('div')
 panel.prepend(picker)
 if(focused&&tracks[0].some(r=>r.checkColor))element(picker,'p','躯干中央颜色有变化，周围四处颜色和同帧肩髋复核一致。请逐个核对标记的画面及相邻帧，若被遮挡或不能确认是同一人，请勿确认。','notice')
 element(picker,'p',(focused?'框选帧 '+clock(session.anchor)+'。':'多人或轨迹不确定。')+'请分别查看下列骨架，核对是否始终是同一人。若有错位或换人，请重新框选。只分析确认过的连续片段。','notice')
 const select=element(picker,'select','')
 select.setAttribute('aria-label','选择目标片段')
 tracks.forEach((a,i)=>{
  const r=a[Math.floor(a.length/2)]
  select.add(new Option('#'+(i+1)+' · 连续可用 '+sizes[i]+' 帧 · 距左 '+Math.round((r.points[23].x+r.points[24].x)*50)+'% · '+clock(a[0].t)+' – '+clock(a.at(-1).t),i))
 })
 select.selectedIndex=best
 if(tracks.length>1)element(picker,'p','默认展示连续可用帧最多的片段，仍需确认人物。也可切换片段查看。','muted')
 const tools=element(picker,'div','','evidence')
 function reviewIdentity(){
  tools.replaceChildren()
  const n=select.selectedIndex,a=tracks[n]
  const checks=new Set([a[0],a[Math.floor(a.length/2)],a.at(-1)])
  for(const [i,r] of a.entries())if(r.checkColor){
   checks.add(r)
   checks.add(a[i+(r.t>session.anchor?-1:1)])
  }
  if(focused)checks.add(a.find(r=>r.t===session.anchor))
  const retried=a.find(r=>r.coreOnly)||a.find(r=>r.verifiedModes)
  if(retried)checks.add(retried)
  const seen=new Set()
  for(const r of [...checks].sort((a,b)=>a.t-b.t)){
   const label=clock(r.t)+(r.checkColor?' · 核对衣着':r.coreOnly?' · 仅肩髋':r.verifiedModes?' · 同帧复核':'')
   const b=action(tools,label,async()=>{
    if(await inspect(r)&&tools.contains(b)){
     seen.add(r);b.classList.add('checked');b.textContent='✓ '+label
     confirmButton.disabled=seen.size!==checks.size
    }
   })
  }
  const confirmButton=action(tools,'确认同一人并分析',()=>{
   if(seen.size===checks.size&&n===select.selectedIndex)showTrack(a,n)
  },'orange')
  confirmButton.disabled=true
 }
 reviewIdentity()
 select.onchange=()=>{autoCuts([]);report.replaceChildren();clearPose();describe(tracks[select.selectedIndex]);reviewIdentity()}
}
$('detect').onclick=async()=>{
 if(job||demo())return
 stop();clearPose()
 const id=epoch,t=now()
 $('analysis').textContent='正在识别当前帧…'
 try{
  const model=await getModel()
  if(id!==epoch||!await decoded(video,()=>id===epoch))return
  paintPose(evaluate(detector(video)(model),video.videoWidth,video.videoHeight,t))
 }catch{if(id===epoch)$('analysis').textContent='单帧识别失败，请检查视频和本地模型。'}
}
$('scan').onclick=()=>analyze()
$('mode').onchange=()=>{
 const mode=$('mode').value
 resetPlate()
 $('scope').textContent={
  dunk:'扣篮 · 按连续髋脚轨迹寻找跳跃，可切换动作复用全片采样。',
  clean:'高翻 · 人体阶段由双腕、肩髋和腿部估计。要看杠铃轨迹，在视频下点「标记圆心」。重量需手填，无法确认技术缺陷。',
  other:'其他动作 · 暂无专项技术规则。仅观察清晰可见的髋部相对画面变化，不诊断动作。'
 }[mode]
 $('phase').replaceChildren(...(mode==='dunk'?phases:mode==='clean'?['提拉','接杠','起身','其他']:['其他']).map(v=>new Option(v,v)))
 clearPose();autoCuts([])
 if(session)renderTracks()
}
$('force').oninput=()=>$('rate').textContent=''
$('calc').onclick=()=>{
 const r=DunkMotion.forceRate($('force').value)
 $('rate').textContent=r?'区间平均变化率 = '+r.df.toFixed(2)+' N ÷ '+r.dt.toFixed(2)+' ms × 1000 = '+r.rate.toFixed(2)+' N/s。仅基于输入，含义取决于传感器方向和所选区间。':'请至少输入两行有效实测值，时间须严格递增。'
}
const plateLayer=document.createElement('canvas')
plateLayer.id='plateLayer'
$('stage').append(plateLayer)
let plateJob=null,plateMark=null,plateData=null
function plateMsg(s){$('plateMsg').textContent=s}
function resetPlate(){
 plateJob?.release();plateJob=plateMark=plateData=null
 plateLayer.hidden=true;plateLayer.classList.remove('picking')
 $('plate').hidden=demo()||$('mode').value!=='clean'
 for(const id of ['plateProgress','plateRun','plateReset','plateResult','plateExportLabel','plateCut'])$(id).hidden=true
 for(const id of ['plateExport','plateFixed','plateOK'])$(id).checked=false
 $('plateLoad').value=$('plateSize').value=''
 $('platePick').textContent='标记圆心'
 plateMsg('暂停在清晰侧面，从杠铃片圆心拖到外缘一次。与人体分析独立。')
}
$('plateReset').onclick=resetPlate
$('platePick').onclick=()=>{
 if(plateJob||plateLayer.classList.contains('picking')){resetPlate();plateMsg('已取消。');return}
 if(video.readyState<2||video.seeking)return plateMsg('请等画面解码后再标记。')
 stop();clearPose();resetPlate()
 const k=Math.min(1,840/Math.max(video.videoWidth,video.videoHeight))
 plateLayer.width=Math.round(video.videoWidth*k);plateLayer.height=Math.round(video.videoHeight*k)
 plateLayer.hidden=false;plateLayer.classList.add('picking')
 $('platePick').textContent='取消标记'
 plateMsg('在原画面按住圆心，拖至圆片外沿。绿圈应贴合完整轮廓，可重新拖动。')
 $('stage').scrollIntoView({block:'center'})
}
function platePoint(e){
 const p=pointerPosition(e)
 return {x:p.x*plateLayer.width,y:p.y*plateLayer.height}
}
plateLayer.onpointerdown=e=>{
 if(!e.isPrimary||video.seeking)return
 stop();plateLayer.setPointerCapture(e.pointerId)
 plateMark={...platePoint(e),t:video.currentTime,r:0}
 $('plateRun').hidden=true
}
plateLayer.onpointermove=e=>{
 if(!plateMark||!plateLayer.hasPointerCapture(e.pointerId))return
 const p=platePoint(e),m=plateMark
 m.r=Math.hypot(p.x-m.x,p.y-m.y)
 const c=plateLayer.getContext('2d')
 c.clearRect(0,0,plateLayer.width,plateLayer.height)
 c.strokeStyle='#22ff98';c.lineWidth=3
 for(const radius of [m.r,3]){c.beginPath();c.arc(m.x,m.y,radius,0,2*Math.PI);c.stroke()}
}
plateLayer.onpointerup=e=>{
 if(!e.isPrimary||!plateMark)return
 plateLayer.onpointermove(e)
 $('plateRun').hidden=plateMark.r<10
 plateMsg(plateMark.r<10?'圆片太小，请选更清晰的画面。':'请确认绿圈贴合外缘，再开始跟踪。')
}
plateLayer.onpointercancel=resetPlate
function plateGray(v,ctx,w,h){
 ctx.drawImage(v,0,0,w,h)
 const data=ctx.getImageData(0,0,w,h).data,gray=new Uint8Array(w*h)
 for(let i=0;i<gray.length;i++)gray[i]=(data[i*4]*3+data[i*4+1]*6+data[i*4+2])/10
 return gray
}
$('plateRun').onclick=async()=>{
 const m=plateMark,w=plateLayer.width,h=plateLayer.height
 if(!m||plateJob)return
 if(Math.abs(video.currentTime-m.t)>.01)return plateMsg('画面已变，请在当前帧重新标记。')
 const v=document.createElement('video'),c=document.createElement('canvas')
 c.width=w;c.height=h
 const ctx=c.getContext('2d',{willReadFrequently:true})
 v.muted=true;v.playsInline=true;v.preload='auto';v.src=clip.url
 const task=plateJob={release(){v.pause();v.removeAttribute('src');v.load()}}
 const active=()=>task===plateJob,progress=$('plateProgress')
 $('platePick').textContent='取消跟踪';$('plateRun').hidden=true
 plateLayer.classList.remove('picking')
 const stops=[]
 try{
  const track=DunkMotion.plateTracker(w,h,m.r)
  progress.hidden=false;progress.value=0;progress.max=Math.ceil(clip.duration*30)+1
  plateMsg('正在核对圆片外缘…')
  if(!await decoded(v,active))return
  async function read(t){
   v.currentTime=t
   if(!await decoded(v,active)||!active()||Math.abs(v.currentTime-t)>.018)throw Error('decode')
   progress.value++
   return plateGray(v,ctx,w,h)
  }
  const seed={...track.start(await read(m.t),m.x,m.y),t:m.t}
  async function follow(dir){
   const part=[]
   let prev=seed,prior
   for(let i=1;active();i++){
    const t=m.t+dir*i/30
    if(t<0||t>=clip.duration-.001)break
    const point=track.next(await read(t),prev,prior)
    if(!point){stops.push(clock(t));break}
    prior=prev;prev={...point,t};part.push(prev)
    plateMsg('跟踪片心 · '+(dir>0?'往片尾 ':'往片头 ')+clock(t)+' · 已检查 '+progress.value+' 个时点')
    if(i%3===0)await delay(5)
   }
   return part
  }
  const after=await follow(1),before=await follow(-1)
  if(!active())return
  const rows=[...before.reverse(),seed,...after]
  if(rows.length<9)throw Error('连续匹配不足 9 个时点，无法绘图。请换清晰的侧面画面重新标记。')
  plateData={rows,w,h,r:m.r,original:video.videoHeight/h}
  $('plateResult').hidden=false
  plateMsg('已跟踪 '+clock(rows[0].t)+' – '+clock(rows.at(-1).t)+'。'+(stops.length?'在 '+stops.join('、')+' 处匹配不确定，已停止。':'')+'请慢放核对片心，若偏移请重新标记。')
  refreshPlate()
 }catch(e){
  if(active())plateMsg(e.message==='decode'?'无法连续解码，不输出轨迹。请换原速视频。':e.message)
 }finally{
  if(active()){
   task.release();plateJob=null;progress.hidden=true
   $('platePick').textContent='重新标记';$('plateReset').hidden=false
  }
 }
}
function refreshPlate(){
 const d=plateData
 if(!d)return
 const cm=+$('plateSize').value,ok=$('plateOK').checked
 const metric=ok&&$('plateFixed').checked&&cm>0&&$('plateSize').checkValidity()
 d.unit=metric?'m/s':'px/s';d.digits=metric?2:0
 d.load=$('plateLoad').checkValidity()&&+$('plateLoad').value>0?+$('plateLoad').value+' kg':''
 const scale=metric?cm/(200*d.r):d.original
 d.rates=DunkMotion.plateRates(d.rows,scale)
 const first=d.rows[0],last=d.rows.at(-1)
 d.average=(first.y-last.y)*scale/(last.t-first.t)
 const top=d.rates.reduce((a,b)=>a.v>b.v?a:b),bottom=d.rates.reduce((a,b)=>a.v<b.v?a:b)
 d.limit=Math.max(Math.abs(top.v),Math.abs(bottom.v),metric ? .1 : 1)
 $('plateCut').hidden=$('plateExportLabel').hidden=!ok
 if(!ok)$('plateExport').checked=false
 const box=$('plateStats');box.replaceChildren()
 element(box,'strong','整段均值 '+d.average.toFixed(d.digits)+' '+d.unit)
 for(const [name,s] of [['最大',top],['最小',bottom]]){
  action(box,name+' '+s.v.toFixed(d.digits)+' '+d.unit+' · '+clock(s.t),()=>{seek(s.t);$('stage').scrollIntoView({block:'center'})})
 }
 syncPlate()
}
$('plateCut').onclick=()=>{
 if(!plateData||!$('plateOK').checked)return
 const a=plateData.rows[0].t,b=plateData.rows.at(-1).t
 if(!cuts.some(c=>c.a===a&&c.b===b)){
  invalidate();modified=true;cuts.push({a,b});drawCuts()
 }
 $('plateExport').checked=true
 $('editor').scrollIntoView({block:'start'})
}
for(const id of ['plateSize','plateLoad','plateOK','plateFixed'])$(id).oninput=refreshPlate
function drawPlatePath(ctx,d,t){
 const a=d.rows
 if(t<a[0].t-.001||t>a.at(-1).t+.001)return
 ctx.save();ctx.strokeStyle='#22fa87';ctx.lineWidth=Math.max(2,d.w/170)
 ctx.lineJoin='round';ctx.beginPath()
 let last=a[0]
 for(const p of a){if(p.t>t+.001)break;ctx.lineTo(p.x,p.y);last=p}
 ctx.stroke();ctx.beginPath();ctx.arc(last.x,last.y,Math.max(4,d.w/100),0,Math.PI*2);ctx.stroke()
 ctx.restore()
}
function drawRate(ctx,d,t){
 const a=d.rows,start=a[0].t,end=a.at(-1).t
 const x=s=>74+(s-start)/(end-start)*616
 ctx.fillStyle='#101619';ctx.fillRect(0,0,720,238)
 ctx.font='23px sans-serif';ctx.fillStyle='#eaf3f4'
 const current=d.rates.find(p=>Math.abs(p.t-t)<=1/60)
 ctx.fillText('竖直估算  '+(current?current.v.toFixed(d.digits):'—')+' '+d.unit+'    '+d.load,18,32)
 ctx.font='19px sans-serif'
 ctx.fillText('均值 '+d.average.toFixed(d.digits),395,32,145)
 ctx.fillText(clock(t),555,32)
 ctx.font='18px sans-serif';ctx.fillStyle='#9fadb6'
 for(const i of [-1,0,1]){
  const y=126-i*62
  ctx.fillText((d.limit*i).toFixed(d.digits),6,y+6,64)
  ctx.fillRect(74,y,616,1)
 }
 ctx.fillText(start.toFixed(2)+' s',74,224);ctx.fillText(end.toFixed(2)+' s',610,224)
 ctx.beginPath();ctx.lineWidth=4;ctx.strokeStyle='#ff574f'
 for(const p of d.rates)ctx.lineTo(x(p.t),126-p.v/d.limit*62)
 ctx.stroke()
 if(t>=start&&t<=end){ctx.fillStyle='#22fa87';ctx.fillRect(x(t),52,3,149)}
}
function syncPlate(){
 if(!plateData)return
 const c=plateLayer.getContext('2d')
 c.clearRect(0,0,plateData.w,plateData.h)
 drawPlatePath(c,plateData,video.currentTime)
 drawRate($('ratePlot').getContext('2d'),plateData,video.currentTime)
}
video.addEventListener('seeked',syncPlate)
video.addEventListener('timeupdate',syncPlate)
$('ratePlot').onclick=e=>{
 if(!plateData)return
 const a=plateData.rows,b=e.currentTarget.getBoundingClientRect()
 const fraction=Math.min(1,Math.max(0,((e.clientX-b.left)*720/b.width-74)/616))
 seek(a[Math.round(fraction*(a.length-1))].t)
}
// Training plans use local calendar dates, independent of clip and pose state.
const planKey='dunk.plan.v1'
const dayPlus=(date,n)=>new Date(Date.parse(date+'T00:00:00Z')+n*86400000).toISOString().slice(0,10)
// [display name, unit, optional generic trial load]. No personal weights in the public bundle.
const loads={
 kgClean:['膝上悬垂高翻','杠铃总重'],
 kgA:['全蹲 A','杠铃总重'],
 kgB:['全蹲 B','杠铃总重'],
 kgSplit:['保加利亚分腿蹲','哑铃每手',0],
 kgPress:['坐姿哑铃推举','哑铃每手',5],
 kgRow:['胸托哑铃划船','哑铃每手',8],
 kgThrust:['杠铃臀推','杠铃总重',20],
 kgCurl:['俯卧腿弯举','器械刻度',5],
 kgCalf:['站姿提踵','哑铃每手',0]
}
const warm=['快走、踝关节前移、徒手深蹲','10 分钟',null,'连续热身','从慢到快，再给主项单独做递增热身组。']
const courtWarm=['慢跑、动态弓步、低强度助跑','15 分钟',null,'连续热身','先走后跑，逐步提高节奏。']
const easy=['轻松步行与肩踝活动','8 分钟',null,'按需休息','只做舒适范围内的动作。']
const dead=['仰卧死虫式','2 × 8 / 侧',null,'45 秒','对侧手脚缓慢伸展，躯干保持稳定。']
const upper=['上肢＋核心','上肢','40–50 分钟',[
 ['快走、肩绕环、靠墙滑臂','8 分钟',null,'连续热身','肩部活动后先做轻量推举。'],
 ['有靠背坐姿哑铃推举','3 × 6','kgPress','90 秒','背部贴稳靠垫，避免靠后仰借力。'],
 ['正握引体向上','3 × 5',null,'90–120 秒','不摆动借力，做不到可用弹力带辅助。'],
 ['上斜凳胸托哑铃划船','3 × 8','kgRow','90 秒','胸贴凳面，向髋部方向拉肘。'],
 dead,['屈肘侧桥','2 × 20 秒 / 侧',null,'45 秒','肩、髋、踝尽量连成一线。']]]
const rest=['休息','休息','不补课',[['休息与恢复','不安排负重或跳跃'],['记录恢复感受','睡前回顾']]]
const cycle=[
 ['高翻＋下肢力量 A','下肢 A','40–50 分钟',[warm,
 ['膝上悬垂高翻','4 × 2','kgClean','2–3 分钟','从膝上起杠，保持杠铃靠近身体。速度明显下降时结束该组。'],
 ['杠铃后蹲（全蹲 A）','3 × 4','kgA','3 分钟','逐级热身后再做工作组，保留约 3 次余力。'],
 ['保加利亚分腿蹲','2 × 6 / 侧','kgSplit','90 秒','后脚架凳，先自重练稳，左右各完成一次算一组。']]],
 upper,
 ['助跑技术＋扣篮','助跑','30–40 分钟',[courtWarm,
 ['双脚 Pogo 小幅踝跳','2 × 15',null,'60 秒','小幅连续弹跳，落地轻。'],
 ['倒数第二步跨步接制动步','3 × 3',null,'60 秒','低速走位，先练步幅和节奏。'],
 ['三步助跑双脚起跳摸高','3 × 2',null,'90 秒','固定起跑点，回看最后两步和摆臂。'],
 ['全程助跑双脚起跳摸高','2 × 2',null,'2 分钟','保持同一起跑线，对比触点。'],
 ['持球助跑扣篮','8–10 次',null,'每次 60–90 秒','用常用篮球，动作质量下降就结束，不追次数。']]],
 rest,
 ['下肢力量 B＋后链','下肢 B','45–55 分钟',[warm,
 ['杠铃后蹲（全蹲 B）','3 × 3','kgB','3–4 分钟','先用轻重量递增热身，保持动作稳定，不做极限组。'],
 ['靠凳杠铃臀推','2 × 8','kgThrust','90 秒','顶部停顿，避免过度挺腰。'],
 ['器械俯卧腿弯举','2 × 8','kgCurl','90 秒','按本机最轻可控档试起，慢速放回。'],
 ['双脚站姿提踵','2 × 12','kgCalf','60 秒','扶稳后抬起脚跟，控制下放。']]],
 upper,
 ['摸高＋扣篮＋增强式训练','摸高','35–45 分钟',[courtWarm,
 ['三步助跑双脚制动定住','3 × 2',null,'60 秒','最后一步停稳，不起跳。'],
 ['全程助跑双脚起跳摸高','3 × 2',null,'2 分钟','每次单独完成，记录触点。'],
 ['持球助跑扣篮','6 次',null,'每次 90 秒','逐次复位，留意落地稳定性。'],
 ['双脚原地跳上低箱','2 × 3',null,'2 分钟','仅在仍能稳定落地时做，逐次走下，不跳下。']]],
 rest
]
const lightTasks=[
 [easy,['徒手髋铰链练习','2 × 6',null,'60 秒','臀部向后移动。'],['徒手分腿蹲','2 × 5 / 侧',null,'60 秒','双脚着地，控制下降。']],
 [easy,['俯卧胸托徒手收肩胛','2 × 8',null,'60 秒','不耸肩，轻轻向后收拢。'],[dead[0],'2 × 6 / 侧',...dead.slice(2)]],
 [easy,['倒数第二步慢速走位','2 × 3',null,'60 秒','只练节奏，不起跳。'],['三步助跑到定点停步','2 × 2',null,'60 秒','低速停稳，不起跳。']],
 rest[3],
 [easy,['仰卧徒手臀桥','2 × 8',null,'60 秒','在舒适范围内抬髋。'],['扶墙双脚提踵','2 × 10',null,'60 秒','控制速度，缓慢放回。']],
 null,
 [easy,['慢速助跑节奏走位','2 × 3',null,'60 秒','不起跳。'],['双脚定点制动停步','2 × 2',null,'60 秒','只做低速停步。']],
 rest[3]
]
function taskInfo([name,dose,key,pause,tip],weights){
 let load=pause?'自重 · 额外 0 kg':''
 if(name==='持球助跑扣篮')load='常用篮球 · 无额外负重'
 if(key){
  const [,unit,trial]=loads[key]
  const custom=Number.isFinite(weights[key])&&(weights[key]>0||trial===0)
  const kg=custom?weights[key]:trial
  load=kg==null?unit+' · 待填工作重量':kg===0?'自重 · 额外 0 kg':unit+' '+kg+' kg'+(custom?'':'（试重示例）')
 }
 return [name,dose,load,pause,tip]
}
let planDate=today(),viewDay=0
function blankPlanner(){return {anchor:today(),level:'normal',weights:{},logs:{},checks:{}}}
let planner=read(planKey,null)
if(!planner?.anchor||!planner.logs||!planner.checks){
 planner=blankPlanner()
 try{localStorage.setItem(planKey,JSON.stringify(planner))}catch{toast('本机存储不可用，计划暂时仅可预览')}
}
function cycleIndex(date,state=planner){
 const days=Math.round((Date.parse(date)-Date.parse(state.anchor))/86400000)
 return (days%8+8)%8
}
function completeFeedback(f){
 return !!f.completion&&['effort','fatigue','morning','discomfort'].every(k=>Number.isFinite(f[k]))
}
function feedbackText(f){
 const parts=[({all:'完成',part:'部分完成',skip:'未训练',rest:'休息'})[f.completion]]
 if(f.effort!=null)parts.push('RPE '+f.effort)
 if(f.fatigue!=null)parts.push('疲劳 '+['轻松','一般','很累'][f.fatigue])
 if(f.morning!=null)parts.push('晨起 '+['好','一般','差'][f.morning])
 if(f.discomfort!=null)parts.push(['无不适','轻微酸胀','明显酸胀','疼痛或加重'][f.discomfort])
 return parts.filter(Boolean).join(' · ')
}
function adjustNext(date,logs){
 const prev=dayPlus(date,-1),f=logs[prev]
 if(f?.discomfort==null){
  const last=Object.keys(logs).filter(d=>d<date&&logs[d].discomfort!=null).sort().at(-1)
  if(last&&logs[last].discomfort===3)return {level:2,why:'最近一次记录有疼痛，尚无更新。请先评估恢复状态。'}
  if(!f)return {level:0,why:'尚无前一天的反馈，沿用各动作安排。'}
 }
 const notes=(f.note||'').replace(noPain,'').replace(/没有很累|不吃力|不觉得吃力|不算很累|不太吃力/g,'')
 if(f.discomfort>=3||Object.values(f.lifts||{}).some(x=>x.quality==='pain')||/疼|刺痛|锐痛|麻木|受伤|扭伤|腰痛|膝痛/.test(notes))
  return {level:2,why:'反馈包含疼痛或风险提示。暂停训练，先评估症状；如持续或加重请寻求专业评估。'}
 if(f.discomfort>=2||f.effort>=9||f.fatigue===2&&f.morning===2)
  return {level:2,why:'明显不适、用力很高或恢复差且疲劳重，安排休息，不补课。'}
 const reasons=[]
 if(f.effort>=8)reasons.push('主观用力较高')
 if(f.fatigue===2)reasons.push('疲劳较重')
 if(f.discomfort===1)reasons.push('仍有酸胀')
 if(f.morning===2)reasons.push('晨起恢复差')
 if(f.completion==='part')reasons.push('仅部分完成')
 if(/很累|吃力|睡不好|腿沉|不稳/.test(notes))reasons.push('备注提示疲劳或不稳')
 // Compare only chronological pairs. Never predict from a missing next day.
 const near=[]
 for(const [d,p] of Object.entries(logs)){
  const next=dayPlus(d,1)
  if(next>prev||logs[next]?.morning==null||!completeFeedback(f)||!completeFeedback(p)||p.kind!==f.kind||p.completion!==f.completion||!f.effort)continue
  const dist=Math.abs(f.effort-p.effort)/2+Math.abs(f.fatigue-p.fatigue)+Math.abs(f.discomfort-p.discomfort)+Math.abs(f.morning-p.morning)
  if(dist<=2)near.push({dist,bad:logs[next].morning===2})
 }
 const sample=near.sort((a,b)=>a.dist-b.dist).slice(0,5)
 const bad=sample.filter(p=>p.bad).length
 if(sample.length>=3&&bad>sample.length/2)reasons.push('相似训练后常恢复不佳')
 const evidence=sample.length>=3?' 相似记录 '+sample.length+' 次，其中 '+bad+' 次次晨恢复差。':' 相似记录不足 3 次，仅使用规则。'
 return {level:reasons.length?1:0,why:(reasons.length?reasons.join('、')+'，建议精简。':'按各动作的最新目标执行。')+evidence}
}
const defaultSteps={barStep:2.5,dbStep:1,pinStep:5}
function liftSpec(task,i){
 const [name,dose,key]=task
 const m=dose.match(/^(\d+) × (\d+)(.*)$/)
 if(!m&&!dose.endsWith('次'))return
 const court=i===2||i===6,upperDay=cycle[i]===upper
 const sets=m?+m[1]:1,reps=m?+m[2]:parseInt(dose,10)
 if(!Number.isFinite(reps))return
 const suffix=m?m[3]:'次'
 const timed=suffix.includes('秒')
 const step=key==='kgCurl'?'pinStep':key&&loads[key][1].includes('每手')?'dbStep':'barStep'
 return {id:key||((upperDay?'upper':i)+'-'+name),name,key,sets,reps,suffix,timed,step,court,upperDay,
  interval:upperDay?4:8,main:['kgA','kgB','kgClean'].includes(key),
  display:(s,n)=>m?s+' × '+n+suffix:n+' 次'}
}
function liftHistory(spec,date,state){
 const since=state.resets?.[spec.id]||''
 return Object.keys(state.logs).filter(d=>d<date&&d>=since&&state.logs[d].lifts?.[spec.id])
  .sort().reverse().slice(0,2).map(d=>{
   const log=state.logs[d],x=log.lifts[spec.id]
   const mornings=Array.from({length:spec.upperDay?1:3},(_,i)=>state.logs[dayPlus(d,i+1)])
   const response=adjustNext(dayPlus(d,1),state.logs)
   const pain=log.discomfort===3||x.quality==='pain'||mornings.some(f=>f?.discomfort===3)||
    response.level===2&&/疼痛|风险/.test(response.why)
   const tired=log.fatigue===2||log.discomfort>0||log.effort>=9||log.morning===2||
    mornings.some(f=>f&&(f.morning===2||f.discomfort>0))
   const missed=x.sets<x.targetSets||x.reps<x.targetReps
   const complete=mornings.every(f=>f&&f.morning===0&&f.discomfort===0)
   const easy=!pain&&!tired&&!missed&&complete&&completeFeedback(log)&&log.completion==='all'&&log.effort>0&&log.effort<=7&&
    (x.targetKg==null||x.targetKg===x.kg)&&
    x.quality==='good'&&(spec.court||spec.timed||x.rir>=3)&&response.level===0
   return {d,x,pain,tired,missed,easy,complete}
  })
}
function adaptiveTask(task,i,date,state){
 const base=taskInfo(task,state.weights),s=liftSpec(task,i)
 if(!s)return base
 const [a,b]=liftHistory(s,date,state)
 let kg=s.key?state.weights[s.key]??loads[s.key][2]:0,sets=s.sets,reps=s.reps,why='',paused=false
 if(a){
  const x=a.x,step=state.steps?.[s.step]||defaultSteps[s.step]
  kg=Math.min(x.kg,x.targetKg??x.kg)
  sets=Math.min(sets,x.targetSets)
  reps=x.targetReps
  const consecutive=b&&dayPlus(b.d,s.interval)===a.d&&dayPlus(a.d,s.interval)===date
  const progress=state.autoLevel!=='down'&&state.level==='normal'&&a.easy&&consecutive&&b.easy&&b.x.kg===kg&&
   b.x.targetReps===reps&&b.x.targetSets===sets
  const unit=s.timed?5:1
  const hard=a.tired||a.missed||x.quality==='slow'||(x.rir!=null&&x.rir<=1)
  if(a.pain){
   paused=true;why='记录中有疼痛风险，暂停此动作。先评估并确认恢复。'
  }else if(hard){
   const reason=a.tired?'疲劳或恢复不佳':a.missed?'未完成目标':x.quality==='slow'?'动作质量下降':'余力不足'
   const less=kg>0?Math.ceil(kg*.05/step)*step:0
   if(less>0&&less<=kg*.15)kg=+(kg-less).toFixed(3)
   if(s.court&&sets>1)sets--
   else if(reps>unit&&(s.key!=='kgClean'||kg===x.kg))reps=Math.max(unit,Math.min(reps-unit,x.reps||unit))
   else if(kg===x.kg&&sets>1)sets--
   else if(kg===x.kg)paused=true
   why=reason+(paused?'，已达最低量，暂停评估。':'，减少下次负荷。')
  }else if(progress){
   if(sets<s.sets){sets++;why='连续两次完成，恢复一组。'}
   else if(reps<s.reps){reps=Math.min(s.reps,reps+unit);why='连续两次完成，逐步恢复次数。'}
   else if(s.court)why='质量稳定，保持专项训练量，不追加跳跃。'
   else if(kg>0&&step<=kg*.05&&kg+step<=500&&(s.main||reps>=s.reps+2)){
    kg=+(kg+step).toFixed(3);reps=s.reps;why='连续两次轻松完成且恢复良好，加一个档位。'
   }else if(!s.main&&reps<s.reps+2*unit){
    reps+=unit;why=s.timed?'连续两次稳定，每组增加 5 秒。':'连续两次稳定，每组增加 1 次。'
   }else why='已到次数上限或器械增量过大，维持。'
  }else why=!a.complete?'恢复记录未齐或状态一般，暂不增加。':state.autoLevel==='down'?'只减量模式，维持。':'未满足连续两次进阶条件，维持。'
  if(s.key)base[2]=kg===0?'自重 · 额外 0 kg':loads[s.key][1]+' '+kg+' kg'
  if(x.kg>kg&&!hard&&!paused)why+=' 不按超出目标的实重上调。'
  base[1]=s.display(sets,reps)
  if(paused){base[1]='暂停';base[2]='';base[3]='';base[4]=''}
 }
 base[5]={...s,kg,sets,reps,why,paused}
 return base
}
function dayPlan(date,state=planner){
 const i=cycleIndex(date,state),[name,kind,time,full]=cycle[i]
 const a=adjustNext(date,state.logs),off=cycle[i]===rest||a.level===2
 const light=!off&&(a.level===1||state.level!=='normal')
 const tasks=off?rest[3]:light?lightTasks[i]||lightTasks[1]:full
 const title=off?'休息与恢复':light?['下肢 A · 徒手练习','上肢与核心','助跑步法','休息','后链 · 徒手练习','上肢与核心','助跑制动步法'][i]:name
 return {i,title,kind,badge:off?'休息日':light?'精简 · 约 20 分钟':time,
  why:(off&&cycle[i]!==rest?'原定'+name+'。':'')+(cycle[i]===rest&&a.level<2?'保留固定休息日，不顺延补课。':a.why)+(light&&state.level!=='normal'?' 当前为恢复模式，可在循环设置中修改。':''),
  tasks:tasks.map(task=>off||light?taskInfo(task,state.weights):adaptiveTask(task,i,date,state))}
}
function savePlan(next){
 if(!write(planKey,next))return false
 planner=next;return true
}
function renderPlan(){
 const date=dayPlus(planDate,viewDay),p=dayPlan(date)
 $('planHome').textContent=dayPlan(planDate).title+' · '+dayPlan(planDate).badge
 $('cycleDays').replaceChildren()
 for(let n=0;n<8;n++){
  const d=dayPlus(planDate,n),q=dayPlan(d)
  const b=action($('cycleDays'),'',()=>{viewDay=n;renderPlan()},'')
  b.setAttribute('aria-pressed',String(n===viewDay))
  element(b,'small',n===0?'今天':n===1?'明天':d.slice(5).replace('-','/'))
  element(b,'span',q.badge==='休息日'?'休息':q.kind)
 }
 $('planDate').textContent=date+' · 第 '+(p.i+1)+' / 8 天'
 $('planBadge').textContent=p.badge
 $('planTitle').textContent=p.title
 $('planReason').textContent=p.why
 $('basePlan').hidden=cycle[p.i]===rest||p.title===cycle[p.i][0]
 $('basePlan').open=false
 $('baseList').replaceChildren()
 element($('baseList'),'p',cycle[p.i][0]+' · '+cycle[p.i][2]+'（仅供对照）','muted')
 for(const task of cycle[p.i][3]){
  const [name,dose,load,pause]=taskInfo(task,planner.weights)
  element($('baseList'),'div',[name,dose,load,pause].filter(Boolean).join(' · '))
 }
 $('editLoads').hidden=cycle[p.i]===rest
 $('planTasks').replaceChildren()
 const done=planner.checks[date]||[]
 p.tasks.forEach(([name,dose,load,pause,tip,s])=>{
  const label=element($('planTasks'),'label',''),input=element(label,'input','')
  input.type='checkbox';input.checked=done.includes(name);input.disabled=!!viewDay||!!s?.paused
  input.onchange=()=>{
   if(today()!==date){refreshDay();return}
   const item=input.checked?{title:p.title,target:[load,dose].filter(Boolean).join(' · ')}:null
   if(saveCheck(date,name,item))renderPlan()
   else input.checked=!input.checked
  }
  const lift=element(label,'span','','lift')
  element(lift,'b',name)
  element(lift,'em',[load,dose].filter(Boolean).join(' · '))
  if(pause)element(lift,'small',(/^\d/.test(pause)?'组间休息 ':'')+pause+' · '+tip)
  if(s?.why)element(lift,'small',s.why)
  if(s?.paused&&!viewDay)action($('planTasks'),'已评估恢复，重设此动作',()=>{
   if(!confirm('确认已适合恢复此动作？将从基础设置重新开始，请先核对参考重量。'))return
   if(savePlan({...planner,resets:{...planner.resets,[s.id]:planDate}})){renderPlan();buildLiftForm()}
  })
 })
 $('planCount').textContent=viewDay?'预览 · 当天可勾选':'完成 '+p.tasks.filter(([n])=>done.includes(n)).length+' / '+p.tasks.length
 $('planCheck').textContent=viewDay?'回到今天':'填写训练感受 ↓'
 const tomorrow=dayPlan(dayPlus(planDate,1)),panel=$('nextPlan')
 panel.replaceChildren()
 element(panel,'strong','明天 · '+tomorrow.title)
 element(panel,'p',tomorrow.why)
 action(panel,'查看明天的安排',()=>{viewDay=1;renderPlan();$('dayCard').scrollIntoView({block:'center'})},'link')
 renderNextLifts()
 const entries=Object.entries(planner.logs).sort(([a],[b])=>b.localeCompare(a))
 $('logCount').textContent='· '+entries.length+' 天'
 $('planHistory').replaceChildren()
 for(const [d,f] of entries){
  const item=element($('planHistory'),'details','')
  element(item,'summary',d+' · '+f.title)
  if(feedbackText(f))element(item,'p',feedbackText(f))
  if(f.note)element(item,'p',f.note)
  for(const x of Object.values(f.lifts||{}))element(item,'p',x.name+' · '+x.summary)
  element(item,'p','次日建议 · '+f.advice,'muted')
 }
}
let liftFields=[]
function buildLiftForm(){
 const panel=$('liftLog')
 panel.replaceChildren();liftFields=[]
 for(const [name,dose,load,,,s] of dayPlan(planDate).tasks){
  if(!s||s.paused)continue
  if(!liftFields.length){
   element(panel,'strong','逐项填写今天的实绩')
   element(panel,'p','只记录做过的动作。按工作组填写，组间不同时取最少次数和最少余力。单侧按较弱侧。未填不进阶。','muted')
  }
  const saved=planner.logs[planDate]?.lifts?.[s.id]
  const item=element(panel,'details',''),summary=element(item,'summary',name)
  element(summary,'small',saved?'已记录 · '+saved.summary:'目标 · '+load+' · '+dose)
  const group=element(item,'div','','pair')
  function number(label,key,placeholder,min,max){
   const input=element(element(group,'label',label),'input','')
   input.type='number';input.inputMode=key==='kg'?'decimal':'numeric'
   input.min=min;input.max=max;input.step=key==='kg'?'any':1
   input.placeholder=placeholder??'实重';input.value=saved?.[key]??''
   input.oninvalid=()=>{item.open=true}
   return input
  }
  const kg=s.key?number(loads[s.key][1]+' kg','kg',s.kg,loads[s.key][2]===0?0:.1,500):null
  const sets=number('完成组数','sets',s.sets,1,50)
  const reps=number(s.timed?'每组秒数':s.suffix.includes('侧')?'每侧次数':'每组次数','reps',s.reps,1,600)
  const rir=s.court||s.timed?null:number('剩余次数（选填）','rir','0–10',0,10)
  const quality=element(element(item,'label','动作感受（选填）'),'select','')
  for(const [k,v] of Object.entries({none:'未记录',good:'稳定、速度正常',slow:'明显变慢或变形',pain:'疼痛，停止'}))quality.add(new Option(v,k))
  quality.value=saved?.quality||'none'
  const fill=action(item,'按目标填组次和重量',()=>{
   if(kg)kg.value=s.kg??''
   sets.value=s.sets;reps.value=s.reps
   if(!kg?.value&&kg)kg.focus()
  })
  fill.type='button'
  const clear=action(item,'清除此项',()=>{
   for(const el of [kg,sets,reps,rir])if(el)el.value=''
   quality.value='none'
  },'link')
  clear.type='button'
  liftFields.push({item,s,kg,sets,reps,rir,quality})
 }
}
function getLiftLog(completion){
 const result={}
 for(const {item,s,kg,sets,reps,rir,quality} of liftFields){
  const fields=[kg,sets,reps,rir].filter(Boolean)
  if(quality.value==='none'&&fields.every(el=>el.value===''))continue
  if(['rest','skip'].includes(completion)||fields.some(el=>el!==rir&&el.value==='')){
   item.open=true;item.scrollIntoView({block:'center'})
   toast('请补全「'+s.name+'」的组数、次数或秒数及适用的重量，或清除此项。未练或休息不填实绩。')
   return null
  }
  const x={name:s.name,kg:kg?+kg.value:0,sets:+sets.value,reps:+reps.value,rir:rir?.value?+rir.value:null,
   quality:quality.value,targetSets:s.sets,targetReps:s.reps,targetKg:s.kg}
  x.summary=(kg?loads[s.key][1]+' '+x.kg+' kg · ':'')+x.sets+' × '+x.reps+(s.timed?' 秒':' 次')+
   (x.rir!=null?' · 余力 '+x.rir:'')+(x.quality==='none'?'':' · '+quality.selectedOptions[0].text)
  result[s.id]=x
 }
 return result
}
function renderNextLifts(){
 const panel=$('nextLifts')
 panel.replaceChildren()
 const records=Object.keys(planner.logs).filter(d=>d<=planDate&&d>dayPlus(planDate,-8)&&Object.keys(planner.logs[d].lifts||{}).length)
 if(!records.length)return
 element(panel,'strong','下次同动作目标')
 element(panel,'p','按当前记录预估，后续反馈会更新。当天休息或精简安排优先。')
 const ids=new Set(records.flatMap(d=>Object.keys(planner.logs[d].lifts)))
 for(let n=1;n<=8;n++){
  const date=dayPlus(planDate,n),i=cycleIndex(date)
  for(const task of cycle[i][3]){
   const spec=liftSpec(task,i)
   if(!spec||!ids.delete(spec.id)||!planner.logs[dayPlus(date,-spec.interval)]?.lifts?.[spec.id])continue
   const day=dayPlan(date)
   if(day.title!==cycle[i][0]){
    const card=element(panel,'div','')
    element(card,'strong',date.slice(5)+' · '+spec.name)
    element(card,'small','当天已切换为'+day.title+'，不执行此动作。')
    continue
   }
   const [name,dose,load,,,s]=adaptiveTask(task,i,date,planner)
   const card=element(panel,'div','')
   element(card,'strong',date.slice(5)+' · '+name)
   element(card,'b',[load,dose].filter(Boolean).join(' · '))
   element(card,'small',s.why||'采用当前基础设置。')
  }
 }
 if(!panel.querySelector('div'))panel.replaceChildren()
}
const voiceHint=$('voiceHint'),voiceGuide=voiceHint.textContent
let voice=null
function endVoice(job,message){
 if(voice!==job)return
 voice=null
 clearTimeout(job.timer)
 $('voiceNote').disabled=false
 $('voiceNote').querySelector('span').textContent='语音转文字'
 $('voiceCancel').hidden=true
 $('saveFeeling').disabled=false
 voiceHint.textContent=message
}
function cancelVoice(){
 if(!voice)return
 const job=voice
 endVoice(job,'已取消，本次语音未写入。')
 try{job.engine?.abort()}catch{}
}
$('voiceCancel').onclick=cancelVoice
window.addEventListener('pagehide',cancelVoice)
document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelVoice()})
$('voiceNote').onclick=async()=>{
 const note=$('feelNote')
 if(voice){
  const job=voice
  $('voiceNote').disabled=true
  voiceHint.textContent='正在整理文字…'
  try{job.engine.stop()}catch{cancelVoice()}
  return
 }
 if(note.value.length>=note.maxLength)return voiceHint.textContent='已达 500 字上限，请先删减文字。'
 const Engine=window.SpeechRecognition||window.webkitSpeechRecognition
 const fallback='此浏览器暂不能本机识别普通话。请点输入框，再点键盘上的麦克风听写，或直接打字。键盘听写遵循系统隐私设置。'
 if(!Engine||!('processLocally' in Engine.prototype)){
  voiceHint.textContent=fallback
  note.focus()
  return
 }
 const job={text:''}
 voice=job
 $('voiceCancel').hidden=false
 $('saveFeeling').disabled=true
 $('voiceNote').disabled=true
 voiceHint.textContent='正在检查本机普通话识别…'
 job.timer=setTimeout(()=>{if(voice===job){cancelVoice();voiceHint.textContent='识别超时，请重试或使用键盘听写。'}},60000)
 try{
  if(Engine.available){
   const state=await Engine.available({langs:['zh-CN'],processLocally:true,quality:'dictation'})
   if(voice!==job)return
   if(state!=='available')return endVoice(job,fallback)
  }
  const engine=job.engine=new Engine()
  engine.lang='zh-CN'
  engine.processLocally=true
  if(engine.processLocally!==true)return endVoice(job,fallback)
  engine.continuous=false
  engine.interimResults=true
  engine.onstart=()=>{
   if(voice!==job)return
   $('voiceNote').disabled=false
   $('voiceNote').querySelector('span').textContent='结束说话'
   voiceHint.textContent='正在听，请说出今天的训练感受…'
  }
  engine.onresult=e=>{
   if(voice!==job)return
   const results=Array.from(e.results)
   job.text=results.filter(r=>r.isFinal).map(r=>r[0].transcript).join('').trim()
   voiceHint.textContent='识别中 · '+results.map(r=>r[0].transcript).join('')
  }
  engine.onerror=e=>{
   const msg={'not-allowed':'没有麦克风权限，请允许后重试或改用键盘。','audio-capture':'无法使用麦克风，请检查是否被占用。','no-speech':'没有听清，请再试一次。'}
   endVoice(job,msg[e.error]||fallback)
  }
  engine.onend=()=>{
   if(voice!==job)return
   if(!job.text)return endVoice(job,'没有识别到文字，请重试或使用键盘听写。')
   const addition=(note.value&&!/\s$/.test(note.value)?'\n':'')+job.text
   const kept=addition.slice(0,note.maxLength-note.value.length).replace(/[\uD800-\uDBFF]$/,'')
   note.value+=kept
   applyNote()
   endVoice(job,addition===kept?'已追加文字，请核对后保存。':'已达 500 字上限，超出部分未写入，请核对。')
  }
  engine.start()
 }catch{endVoice(job,fallback)}
}
const feedbackFields=['completion','effort','fatigue','morning','discomfort']
const feedbackNames={completion:'完成情况',effort:'主观用力',fatigue:'训练后疲劳',morning:'晨起恢复',discomfort:'当前不适'}
const noPain=/(?:没有|没|无|不再|不)(?:任何|出现|感觉到)?(?:疼痛|疼|痛|刺痛|受伤|扭伤|麻木)(?!感?加重|感?减轻)/g
function noteSignals(text){
 const hits={}
 function add(k,value,source){
  if(!hits[k])hits[k]={value:String(value),source}
  else if(hits[k].value!==String(value))hits[k].value=null
 }
 for(let part of text.normalize('NFKC').split(/[，,。！!；;、\n]|但是|不过|然而|但/)){
  part=part.replace(/\s/g,'').replace(/(?:昨天|昨日|前天|上次|之前|明天|下次).*?(?=今天|现在|目前|$)/g,'')
  if(!part||/如果|假如|可能|不确定|计划要|打算|应该|希望|[?？]|不是|不知道|好像/.test(part))continue
  const scan=(k,s,rules)=>rules.forEach(([v,re])=>{
   const m=s.match(re)
   if(m)add(k,v,k==='morning'?s.slice(0,24):m[0])
  })
  scan('completion',part,[
   ['rest',/休息日|^(?:今天)?(?:是|在)?休息(?:了|一天)?$/],
   ['skip',/没(?:有)?(?:去)?(?:训练|练)(?!完|够|全)|未训练|没有进行训练|跳过了?训练/],
   ['part',/部分完成|只(?:做|练|完成)了?(?:一半|部分|几组|一部分|半程|\d+%)|没(?:有)?(?:全部|完全)?(?:做完|练完|完成)|完成了?一半|中途停止/]
  ])
  if(!/没(?:有)?(?:练|做|全部|完成|全|按计划)|未完成|不能完成|完成度|完成率|完成不了|完成了?\d+%|只|部分|一半|还差/.test(part))scan('completion',part,[
   ['all',/(?:全部|全都|都|全|按计划)(?:已|已经)?(?:完成|练完|做完)|完成了?(?:全部|所有)(?:动作|训练|项目)|(?:训练|计划|任务)(?:已经|已)?完成|^(?:今天)?(?:已完成|练完了|完成了)$/]
  ])
  for(const m of part.matchAll(/(?:RPE|主观用力(?:程度)?|用力程度|用力评分)(?:是|为|大概|大约|约|[:=])?(10|[1-9一二三四五六七八九十])(?:分)?(?![分\d一二三四五六七八九十点到至~\-或]|[.]\d)/gi)){
   add('effort',Number(m[1])||'零一二三四五六七八九十'.indexOf(m[1]),m[0])
  }
  const morning=part.match(/(?:早上|早晨|今早|晨起|起床|早起|今晨).*?(?=练完|训练后|练后|现在|目前|全部|今天训练|RPE|$)/)?.[0]
  if(morning&&!/不差|不算差|不算好/.test(morning)){
   scan('morning',morning,[
    [0,/(?:状态|恢复|精神)(?:得|的)?(?:很|挺|非常|比较)?好|恢复不错|状态不错|精神饱满/],
    [1,/(?:状态|恢复|精神)(?:得)?(?:一般|普通|还行)/],
    [2,/(?:状态|恢复|精神)(?:得)?(?:很|较|比较)?(?:差|不好|不太好|不佳)|没(?:有)?恢复|很疲惫/]
   ])
  }
  const after=morning?part.replace(morning,''):part
  if(!/不是很累|不算累|并非|最后一组|热身|训练前|练前|组间|不太累|没那么累|不怎么累|不算很累|没(?:有)?很累|不轻松|不很累/.test(after)){
   scan('fatigue',after,[
    [0,/(?:全程|练完|训练后|练后|练得|感觉|今天)(?:都|很|挺|比较|非常)?轻松|^很?轻松$|不累|没有疲劳感/],
    [1,/有点累|有些累|稍累|疲劳(?:程度|感)?一般|一般累/],
    [2,/很累|特别累|非常累|太累|挺累|累坏了|累死了|累爆了|非常疲劳|很疲惫|疲劳感很强/]
   ])
  }
  const body=after.replace(/不疼不痒|没有任何疼痛/g,'').replace(noPain,'').replace(/(?:没有|没|不|无)(?:任何)?(?:酸痛|酸胀|酸疼|酸)/g,'')
  if(!/没(?:有)?明显|无明显|不太|不算|不怎么|没有加重/.test(body)){
   scan('discomfort',body,[
    [0,/没(?:有)?(?:任何)?(?:不适|不舒服)|无(?:任何)?不适/],
    [1,/(?:轻微|有点|有些|稍微|一点点)(?:的)?(?:肌肉)?酸(?:胀|痛|疼)?|酸胀轻微/],
    [2,/(?:明显|非常|特别|很|严重)(?:的)?(?:肌肉)?酸(?:胀|痛|疼)?|酸(?:痛|胀)(?:很)?明显/]
   ])
  }
  scan('discomfort',body.replace(/酸痛|酸疼|(?:没有|无)明显疼痛/g,''),[[3,/疼痛|刺痛|锐痛|扭伤|受伤|疼|痛|不适加重/]])
 }
 if(['skip','rest'].includes(hits.completion?.value)&&hits.effort)hits.completion.value=hits.effort.value=null
 return hits
}
let noteEnabled=true
const lockedFeedback=new Set()
function noteMode(enabled){
 noteEnabled=enabled
 $('noteToggle').setAttribute('aria-pressed',String(enabled))
 $('noteToggle').textContent=enabled?'关闭预填':'开启预填'
}
function applyNote(){
 const list=$('noteMatches')
 list.replaceChildren()
 const hits=noteEnabled?noteSignals($('feelNote').value):{}
 for(const k of feedbackFields){
  const el=$(k),hit=hits[k]
  if(el.hasAttribute('data-auto')){
   if(el.value===el.dataset.auto)el.value=''
   else lockedFeedback.add(k)
   delete el.dataset.auto
  }
  if(!hit)continue
  if(hit.value==null){
   element(list,'p',feedbackNames[k]+'有不同说法，请手动确认。','reviewMatch')
   continue
  }
  if(lockedFeedback.has(k)||el.value!==''){
   if(el.value!==hit.value)element(list,'p',feedbackNames[k]+'已保留原选择，请核对「'+hit.source+'」。','reviewMatch')
   continue
  }
  el.value=hit.value
  el.dataset.auto=el.value
  element(list,'p',feedbackNames[k]+' · '+el.selectedOptions[0].text+'　「'+hit.source+'」')
 }
 if(!list.childElementCount&&$('feelNote').value.trim())list.textContent=noteEnabled?'没有新预填项，仍可直接保存文字。':'已关闭，保留手动填写的内容。'
}
$('feelNote').addEventListener('input',e=>{if(!e.isComposing)applyNote()})
$('feelNote').addEventListener('compositionend',applyNote)
for(const k of feedbackFields)$(k).addEventListener('change',()=>{
 lockedFeedback.add(k)
 delete $(k).dataset.auto
 applyNote()
})
$('noteToggle').onclick=()=>{noteMode(!noteEnabled);applyNote()}
function loadDiary(){
 cancelVoice();voiceHint.textContent=voiceGuide
 const f=planner.logs[planDate]
 $('diaryDate').textContent=planDate
 lockedFeedback.clear()
 noteMode(f?.autoNote!==false)
 $('noteMatches').replaceChildren()
 for(const k of feedbackFields){
  delete $(k).dataset.auto
  $(k).value=f?.[k]??''
  if(f?.manualFields?.includes(k))lockedFeedback.add(k)
  else if(f?.noteFields?.includes(k)&&$(k).value!=='')$(k).dataset.auto=$(k).value
 }
 $('feelNote').value=f?.note||''
 $('saveFeeling').textContent=f?'更新下次训练':'保存并更新下次训练'
 $('autoLevel').value=planner.autoLevel||'auto'
 for(const [id,v] of Object.entries(defaultSteps))$(id).value=planner.steps?.[id]||v
 buildLiftForm()
 $('cycleStart').value=cycleIndex(planDate)
 $('cycleLevel').value=planner.level
 for(const key of Object.keys(loads))$(key).value=planner.weights[key]||''
 renderPlan()
}
function refreshDay(){
 if(today()===planDate)return
 planDate=today();viewDay=0;loadDiary();if(page==='stats')renderDaily()
}
for(const [key,[name,unit,trial]] of Object.entries(loads)){
 const label=element($('loadInputs'),'label',name+' · '+unit+' kg')
 const input=element(label,'input','')
 input.type='number';input.id=key;input.min=trial===0?'0':'0.1';input.max='500';input.step='any'
 input.placeholder=trial==null?'填入工作重量':trial?'试重 '+trial:'自重 0'
}
$('editLoads').onclick=()=>{
 $('planSetup').open=true
 $('planSetup').scrollIntoView({block:'start'})
}
$('fillLoads').onclick=()=>{
 const values=$('quickLoads').value.trim().split(/[\s,，、]+/).map(Number)
 if(values.length!==3||values.some(v=>!Number.isFinite(v)||v<.1||v>500))return toast('请输入三个有效的公斤数，用空格隔开')
 ;['kgClean','kgA','kgB'].forEach((key,i)=>$(key).value=values[i])
 $('quickLoads').value=''
 toast('已填入，请核对并保存设置')
}
cycle.forEach(([name],i)=>$('cycleStart').add(new Option('第 '+(i+1)+' 天 · '+name,i)))
$('effort').add(new Option('请选择',''))
for(let i=0;i<=10;i++)$('effort').add(new Option(i===0?'0 · 未练':i===10?'10 · 极限':String(i),i))
$('completion').onchange=()=>{
 if(lockedFeedback.has('effort')||$('effort').hasAttribute('data-auto'))return
 if(['skip','rest'].includes($('completion').value)){
  if(!$('effort').value)$('effort').value=0
 }else if($('effort').value==='0')$('effort').value=''
}
$('cycleForm').onsubmit=e=>{
 e.preventDefault()
 if(today()!==planDate){refreshDay();return}
 const weights={}
 if($('quickLoads').value.trim())return toast('请先点击「填入三个主项」并核对')
 for(const k of Object.keys(loads))if($(k).value!=='')weights[k]=+$(k).value
 const anchor=dayPlus(planDate,-Number($('cycleStart').value))
 const resets={...planner.resets},steps={}
 for(const k of Object.keys(defaultSteps))steps[k]=+$(k).value
 for(const k of Object.keys(loads))if(weights[k]!==planner.weights[k])resets[k]=planDate
 if(!savePlan({...planner,anchor,weights,steps,resets,autoLevel:$('autoLevel').value,level:$('cycleLevel').value}))return
 buildLiftForm()
 renderPlan();$('planSetup').open=false;$('dayCard').scrollIntoView({block:'start'});toast('已更新循环设置')
}
$('feelForm').onsubmit=e=>{
 e.preventDefault()
 if(voice)return toast('请先结束语音或取消。')
 if(today()!==planDate){refreshDay();return toast('日期已切换，请重新确认今天的反馈')}
 const p=dayPlan(planDate),f={kind:p.title,title:p.title,note:$('feelNote').value.trim()}
 for(const k of feedbackFields)f[k]=$(k).value===''?null:k==='completion'?$(k).value:+$(k).value
 if(f.completion&&f.effort!=null&&['skip','rest'].includes(f.completion)!==(f.effort===0))return toast('休息或未练请选 0，已训练请选择 1–10')
 f.lifts=getLiftLog(f.completion)
 if(!f.lifts)return
 if(!f.note&&!Object.keys(f.lifts).length&&feedbackFields.every(k=>f[k]==null))return toast('请至少填一项，或写一句感受。')
 if(f.effort===0&&Object.keys(f.lifts).length)return toast('已记录动作，请清空用力评分或选择 1–10。')
 if(Object.values(f.lifts).some(x=>x.quality==='pain'))f.discomfort=3
 f.autoNote=noteEnabled;f.manualFields=[...lockedFeedback]
 f.noteFields=feedbackFields.filter(k=>$(k).dataset.auto===String(f[k]))
 const logs={...planner.logs,[planDate]:f}
 const next=dayPlan(dayPlus(planDate,1),{...planner,logs})
 f.advice=next.title+' · '+next.why
 if(!savePlan({...planner,logs}))return
 $('discomfort').value=f.discomfort??''
 $('saveFeeling').textContent='更新下次训练'
 buildLiftForm()
 renderPlan();$('nextPlan').scrollIntoView({block:'center'});toast('明日安排已更新')
}
$('planToday').onclick=()=>{viewDay=0;renderPlan()}
$('planCheck').onclick=()=>{
 if(viewDay){viewDay=0;renderPlan()}else $('planDiary').scrollIntoView({block:'start'})
}
function switchProfile(profile,data){
 currentProfile=profile
 rows=data.rows;planner=data.planner
 editing=-1;metric='reach';planDate=today();viewDay=0
 $('training').reset();$('cycleForm').reset();$('feelForm').reset()
 $('csv').value='';$('file').value=''
 document.querySelectorAll('.anyVideo').forEach(el=>el.value='')
 $('planSetup').open=false
 for(const old of clips.splice(1))URL.revokeObjectURL(old.url)
 clips[0].marks=profile?[]:read('dunk.demo',[])
 $('importState').textContent=''
 selectClip(clips[0])
 for(const id of ['full','records','mini','recent','dailyList','dailyCount'])$(id).replaceChildren()
 loadDiary();show('home')
}
function localTraining(){
 return {rows:read('dunk.rows',[]),planner:read(planKey,blankPlanner())}
}
loadDiary()
window.addEventListener('focus',refreshDay)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshDay()})
setInterval(refreshDay,60000)
if(typeof initEditor==='function' && typeof DunkMotion!=='undefined'){
 initEditor();selectClip(clip);$('mode').onchange();show('home')
 $('startup').hidden=true
}


const cloudConfig={url:'https://vrtoqmuysfqgqtowwhie.supabase.co',key:'sb_publishable_6alZlefm8ShF6Sdn5vb0QA_0yivi6-c'}
const utf8=new TextEncoder()
function base64(bytes){
 let s=''
 for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192))
 return btoa(s)
}
async function credentials(phone,password){
 const c=crypto.subtle
 const source=await c.importKey('raw',utf8.encode(password),'PBKDF2',false,['deriveBits'])
 const salt=utf8.encode('DunkLab/1/+86'+phone)
 const bits=new Uint8Array(await c.deriveBits({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt},source,512))
 const key=await c.importKey('raw',bits.slice(32),'AES-GCM',false,['encrypt','decrypt'])
 const alias=Array.from(new Uint8Array(await c.digest('SHA-256',salt)),x=>x.toString(16).padStart(2,'0')).join('').slice(0,48)
 return {key,auth:{email:'dl'+alias+'@accounts.dunklab.invalid',password:base64(bits.slice(0,32))}}
}
function trainingData(data){
 const p=data.planner
 if(!/^\d{4}-\d\d-\d\d$/.test(p.anchor)||!p.weights||!p.logs||!p.checks)throw Error('训练计划格式错误')
 const planner={}
 for(const k of ['anchor','level','weights','logs','checks','details','steps','resets','autoLevel'])planner[k]=p[k]
 return {rows:data.rows.map(r=>validate(fields.map(k=>String(r[k]??'')))),planner}
}
async function seal(p,data){
 const iv=crypto.getRandomValues(new Uint8Array(12))
 const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv},p.key,utf8.encode(JSON.stringify(trainingData(data))))
 const bytes=new Uint8Array(12+encrypted.byteLength)
 bytes.set(iv);bytes.set(new Uint8Array(encrypted),12)
 return base64(bytes)
}
async function unseal(p,payload){
 const bytes=Uint8Array.from(atob(payload),c=>c.charCodeAt(0))
 const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12)},p.key,bytes.slice(12))
 return trainingData(JSON.parse(new TextDecoder().decode(raw)))
}
async function requestCloud(path,method,body,token){
 if(!cloudConfig.url||!cloudConfig.key)throw Error('云同步尚未接通，请继续使用游客模式。')
 const headers={apikey:cloudConfig.key,'Content-Type':'application/json'}
 if(token){headers.Authorization='Bearer '+token;headers.Prefer='return=representation'}
 const ctrl=new AbortController(),timeout=setTimeout(()=>ctrl.abort(),20000)
 try{
  const res=await fetch(cloudConfig.url+path,{method,headers,body:JSON.stringify(body),signal:ctrl.signal,credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store'})
  if(res.status===409)throw Error('云端版本已变化，请先核对其他设备的记录。')
  if(res.status===429)throw Error('操作过于频繁，请稍后重试。')
  if(!res.ok)throw Error(path.startsWith('/auth/')?'账号或密码错误、号码已注册或认证暂不可用。':'云端请求失败（'+res.status+'），请检查网络及登录状态。')
  return res.status===204?null:await res.json()
 }finally{clearTimeout(timeout)}
}
const trainingPath='/rest/v1/training_v1'
async function db(p,query='',method='GET',body){
 if(Date.now()>p.expires){
  p.refreshing??=requestCloud('/auth/v1/token?grant_type=refresh_token','POST',{refresh_token:p.refresh}).then(s=>tokens(p,s)).finally(()=>p.refreshing=null)
  await p.refreshing
 }
 return requestCloud(trainingPath+query,method,body,p.token)
}
function tokens(p,s){
 if(!s.access_token||!s.refresh_token||!s.user?.id||p.id&&p.id!==s.user.id)throw Error('未取得有效登录会话。')
 Object.assign(p,{id:s.user.id,token:s.access_token,refresh:s.refresh_token,expires:Date.now()+(s.expires_in-60)*1000})
}
async function readAccount(p){
 const list=await db(p,'?select=version,payload,user_id')
 if(!list.length){
  if(p.version)throw Error('未找到原记录，已停止读取。')
  return {rows:[],planner:blankPlanner()}
 }
 if(list.length!==1||list[0].user_id!==p.id)throw Error('账号校验失败。')
 const data=await unseal(p,list[0].payload)
 p.version=list[0].version
 return data
}
function syncStatus(p,label,message,warn=false){
 if(currentProfile!==p)return
 $('account').textContent=label
 $('account').dataset.warn=warn
 $('cloudMessage').textContent=message
 $('retryCloud').hidden=!p.dirty||p.busy
 $('copyGuest').hidden=!!p.version||p.dirty
 $('pullCloud').disabled=!!p.busy
 $('logout').disabled=!!p.busy
}
function queueTraining(p){
 p.dirty=true
 p.change++
 if(p.busy)return
 p.busy=true
 syncStatus(p,'同步中','正在加密并保存，请勿关闭页面。',true)
 queueMicrotask(async()=>{
  try{
   while(p.dirty){
    const change=p.change,payload=await seal(p,{rows,planner})
    if(payload.length>2000000)throw Error('记录超过单账号同步上限。')
    const v=p.version
    const result=await db(p,v?'?version=eq.'+v:'',v?'PATCH':'POST',{payload,version:v+1})
    if(result.length!==1||result[0].user_id!==p.id||result[0].version!==v+1)throw Error('云端记录已变化，未覆盖另一台设备的修改。')
    p.version=v+1
    p.dirty=p.change!==change
   }
   p.busy=false
   syncStatus(p,'已同步','保存成功。切换设备前请确认已同步。')
  }catch(e){
   p.busy=false
   syncStatus(p,'未同步',e.message+' 本页修改尚未保存，关闭会丢失。请重试或先抄录修改。',true)
   toast('保存失败，点右上角「未同步」查看。')
  }
 })
}
window.addEventListener('beforeunload',e=>{if(currentProfile?.dirty){e.preventDefault();e.returnValue=true}})
let registering=false,authBusy=false
function authMode(reg){
 registering=reg
 $('repeatLabel').hidden=!reg
 $('accountRepeat').required=reg
 $('accountPass').autocomplete=reg?'new-password':'current-password'
 $('authSubmit').textContent=reg?'注册并登录':'登录'
 $('authToggle').textContent=reg?'已有账号':'注册新账号'
 $('cloudMessage').textContent=''
}
$('account').onclick=()=>{
 cancelVoice()
 $('authForm').hidden=!!currentProfile
 $('sessionPanel').hidden=!currentProfile
 if(!currentProfile)authMode(false)
 $('accountBox').showModal()
}
$('accountBox').onclose=()=>$('authForm').reset()
$('accountBox').oncancel=e=>{if(authBusy)e.preventDefault()}
$('authToggle').onclick=()=>authMode(!registering)
$('authForm').onsubmit=async e=>{
 e.preventDefault()
 if(authBusy)return
 const phone=$('accountPhone').value.replace(/[\s-]/g,'').replace(/^\+86/,'')
 const password=$('accountPass').value
 const msg=$('cloudMessage')
 if(!/^1[3-9]\d{9}$/.test(phone))return msg.textContent='请输入有效的 11 位大陆手机号。'
 if(password.length<12||!password.trim())return msg.textContent='密码至少 12 位。'
 if(registering&&password!==$('accountRepeat').value)return msg.textContent='两次密码不一致。'
 if(!crypto.subtle)return msg.textContent='请通过 HTTPS 使用支持加密的浏览器。'
 const controls=$('accountBox').querySelectorAll('#authForm input,#authForm button,.close')
 authBusy=true
 controls.forEach(el=>el.disabled=true)
 msg.textContent='正在保护账号并读取云端训练…'
 try{
  const {key,auth}=await credentials(phone,password)
  const session=await requestCloud(registering?'/auth/v1/signup':'/auth/v1/token?grant_type=password','POST',auth)
  const p={key,version:0,change:0}
  tokens(p,session)
  const data=await readAccount(p)
  switchProfile(p,data)
  $('who').textContent=phone.slice(0,3)+' **** '+phone.slice(-4)
  $('authForm').reset()
  $('authForm').hidden=true;$('sessionPanel').hidden=false
  syncStatus(p,'已登录',p.version?'已读取云端训练。':'云端暂无记录，可从本机导入或开始新训练。')
 }catch(e){msg.textContent='登录未完成。'+(e instanceof TypeError?'网络连接失败，请稍后重试。':e.message)}
 finally{authBusy=false;controls.forEach(el=>el.disabled=false)}
}
$('copyGuest').onclick=()=>{
 const p=currentProfile
 if(!p||p.busy||p.version||p.dirty||!confirm('确认本机的游客训练记录、计划和感受都属于你？将加密复制到当前账号，本机原记录仍保留。'))return
 try{switchProfile(p,trainingData(localTraining()));queueTraining(p)}catch{$('cloudMessage').textContent='本机训练记录格式异常，未同步，请在游客模式核对。'}
}
$('retryCloud').onclick=()=>{if(currentProfile?.dirty)queueTraining(currentProfile)}
$('pullCloud').onclick=async()=>{
 const p=currentProfile
 if(!p||p.busy||!confirm('重新读取云端将丢弃本页未同步的改动和视频编辑，继续吗？'))return
 p.busy=true
 syncStatus(p,'读取中','正在读取…')
 $('accountBox').querySelector('.close').disabled=true
 authBusy=true
 try{
  const data=await readAccount(p)
  switchProfile(p,data);p.dirty=false;p.busy=false
  syncStatus(p,'已同步','已读取最新记录。')
 }catch(e){p.busy=false;syncStatus(p,'读取失败',e.message,true)}
 finally{authBusy=false;$('accountBox').querySelector('.close').disabled=false}
}
$('logout').onclick=()=>{
 const p=currentProfile
 if(!p||p.busy||p.dirty&&!confirm('尚有未同步修改，退出会丢失。仍退出？'))return
 requestCloud('/auth/v1/logout?scope=local','POST',undefined,p.token).catch(()=>{})
 switchProfile(null,localTraining())
 $('who').textContent='';$('account').textContent='登录 / 注册';$('account').dataset.warn=false
 $('cloudMessage').textContent='';$('accountBox').close()
}
