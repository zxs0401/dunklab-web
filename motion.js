'use strict'
// Coordinates use frame height for both axes. Each track is continuous only.
const DunkMotion=(()=>{
 const visible=p=>p && p.visibility>=.7 && (p.presence??1)>=.7 &&
  p.x>=0 && p.x<=1 && p.y>=0 && p.y<=1
 const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
 function plausible(p,aspect,s){
  // Lengths are projected, so allow foreshortening but reject collapsed legs,
  // detached feet, impossible spans and wildly different torso sides.
  const length=(a,b)=>Math.hypot((p[a].x-p[b].x)*aspect,p[a].y-p[b].y)/s
  if(length(11,12)>1.55||length(23,24)>1.25)return false
  for(const i of [0,1]){
   const side=length(11+i,23+i)
   if(side<.48||side>1.65||p[23+i].y<=p[11+i].y)return false
   if(visible(p[27+i])&&p[27+i].y<p[23+i].y-.15*s)return false
   for(const [a,b,min,max] of [[23,25,.08,1.75],[25,27,.08,1.8],[27,31,0,.85],[11,13,0,1.5],[13,15,0,1.55]]){
    if(!visible(p[a+i])||!visible(p[b+i]))continue
    const d=length(a+i,b+i)
    if(d<min||d>max)return false
   }
  }
  return true
 }
 function body(points,aspect,t,minSize=.045){
  if(![11,12,23,24].every(i=>visible(points[i])))return
  const mid=i=>({x:(points[i].x+points[i+1].x)*aspect/2,y:(points[i].y+points[i+1].y)/2})
  const hip=mid(23),shoulder=mid(11),s=dist(hip,shoulder)
  if(s<minSize || hip.y-shoulder.y<s*.55 || !plausible(points,aspect,s))return
  const r={points,t,s,aspect,x:(hip.x+shoulder.x)/2,y:(hip.y+shoulder.y)/2,hip:hip.y}
  if([25,26,27,28,31,32].every(i=>visible(points[i]))){
   r.foot=Math.max(...[27,28,31,32].map(i=>points[i].y))
   r.stride=(points[27].x-points[28].x)*aspect
  }
  return r
 }
 const gapRGB=(a,b)=>a&&b?Math.hypot(...a.map((v,i)=>v-b[i])):Infinity
 const centerRGB=a=>Array.isArray(a)?a:a?.center
 function aligned(a,b,limit){
  return a?.sides?.length===4&&b?.sides?.length===4&&
   a.sides.every((zone,i)=>gapRGB(zone,b.sides[i])<limit)
 }
 function compatible(a,b){
  if(!a&&!b)return true
  if(gapRGB(centerRGB(a),centerRGB(b))>=102)return false
  if(!a?.sides&&!b?.sides)return true
  return a?.sides?.filter((zone,i)=>gapRGB(zone,b?.sides?.[i])<102).length>=3
 }
 const required={
  dunk:[25,26,27,28,31,32],
  clean:[13,14,15,16,25,26,27,28],
  other:[25,26,27,28]
 }
 function usableFor(r,mode){
  if(r.verifiedModes&&!r.verifiedModes.includes(mode))return false
  const p=r.points
  if(!required[mode].every(i=>visible(p[i])))return false
  if(mode!=='clean')return true
  const collapsed=(u,v)=>Math.hypot((u.x-v.x)*r.aspect,u.y-v.y)<.035*r.s
  return ![0,1].some(i=>collapsed(p[13+i],p[15+i])||collapsed(p[11+i],p[13+i])) &&
   Math.abs(p[15].y-p[16].y)<=.38*r.s && r.hip-(p[11].y+p[12].y)/2>=.65*r.s
 }
 function runs(rows,mode){
  const groups=[]
  let run
  for(const r of rows){
   if(!usableFor(r,mode)){run=null;continue}
   if(!run||r.t<=run.at(-1).t||r.t-run.at(-1).t>.14){
    run=[];groups.push(run)
   }
   run.push(r)
  }
  return groups
 }
 function needsReview(primary,region,aspect,minSize,mode){
  if(!region||primary.length>1)return false
  if(!primary.length)return true
  const base=body(primary[0],aspect,0,minSize)
  return base?!usableFor(base,mode):![11,12,23,24].every(i=>visible(primary[0][i]))
 }
 // Retry the SAME decoded image only. Never average skeletons, borrow a joint
 // from another pose, or search a later frame for a plausible replacement.
 function verifyFrame(primary,region,aspect,minSize,mode,read,confirmCore){
  const original={poses:primary}
  if(!needsReview(primary,region,aspect,minSize,mode))return original
  const p=primary[0]
  const base=p&&body(p,aspect,0,minSize)
  const torso=[11,12,23,24]
  const cx=(region.x+region.w/2)*aspect,cy=region.y+region.h/2
  const scale=Math.max(region.w*aspect,region.h)
  const views=[1.32,.84].map(k=>cropBox(cx,cy,k*scale,aspect))
  if(views.some(b=>Math.abs(b.w-region.w)+Math.abs(b.h-region.h)<.002)){
   // A full-width crop may be clamped to the source. Require distinct views.
   views[0]=cropBox(cx,cy,scale*.94,aspect)
   if(views.some(b=>Math.abs(b.w-region.w)+Math.abs(b.h-region.h)<.002))return original
  }
  const reject=reason=>({poses:[],reason,retried:true})
  const matches=[],disputed=new Set()
  for(const view of views){
   const found=read(view)
   if(found.length>1)return reject('同帧复核发现多人')
   if(!found.length)continue
   const candidate=body(found[0],aspect,0,minSize)
   if(!candidate)return reject('同帧复核骨架不可靠')
   const s=candidate.s
   for(const other of [p,...matches.map(m=>m.points)].filter(Boolean)){
    for(const i of [...torso,...required.clean,31,32]){
     const a=other[i],b=found[0][i]
     if(!visible(a)||!visible(b))continue
     const tolerance=torso.includes(i) ? .22 : .35
     if(Math.hypot((a.x-b.x)*aspect,a.y-b.y)>s*tolerance){
      if(torso.includes(i))return reject('不同裁剪的肩髋位置冲突，身份不确定')
      disputed.add(i)
     }
    }
   }
   matches.push(candidate)
  }
  if(required[mode].some(i=>disputed.has(i))){
   const joint=[...disputed][0]
   const name=({15:'左腕',16:'右腕',31:'左脚尖',32:'右脚尖'})[joint]
   const observed=[base,...matches]
   // A single distal disagreement can invalidate the action without invalidating
   // identity. Require three independent single-person observations of the core,
   // including the original crop. Never vote away a conflicting torso or leg.
   const core=[...torso,25,26,27,28,...(mode==='clean'?[13,14]:[])]
   const stable=name&&disputed.size===1&&base&&matches.length===2&&observed.every((r,n)=>
    core.every(i=>{
     const a=r.points[i]
     return visible(a)&&observed.slice(0,n).every(q=>{
      const b=q.points[i]
      return visible(b)&&Math.hypot((a.x-b.x)*aspect,a.y-b.y)<=
       Math.min(r.s,q.s)*(torso.includes(i) ? .10 : .20)
     })
    }))
   if(!stable||!confirmCore?.(observed))return reject((name&&disputed.size===1?name:'肢体')+'位置冲突，未能独立确认身份')
   // Only keep the observed shoulders and hips for locating the next crop.
   // No limb coordinates, joint angles or action evidence survive this sample.
   return {poses:[p.map((point,i)=>torso.includes(i)?point:null)],retried:true,
    verifiedModes:[],coreOnly:name}
  }
  if(matches.length!==2||!matches.every(r=>usableFor(r,mode))){
   return base?{...original,retried:true}:reject('同帧复核缺少两组有效证据')
  }
  // Changing modes may need different joints. Only reuse a recovered sample
  // where both views also meet that mode's requirements.
  const verifiedModes=Object.keys(required).filter(key=>
   !required[key].some(i=>disputed.has(i))&&matches.every(r=>usableFor(r,key)))
  return {poses:[matches[0].points],retried:true,recovered:true,verifiedModes}
 }
 function tracker(aspect){
  let last=[]
  const tracks=[]
  const state={tracks,multi:0,total:0,usable:0,ambiguous:0,rejected:0,add,
   predictedRegion(){
    if(last.length!==1||last[0].track.length<2)return
    const a=last[0]
    return cropBox(a.px,a.py+a.s*.22,a.s*6,aspect)
   }}
  function add(poses,t,color,verifiedModes){
   state.total++
   if(poses.length>1)state.multi++
   const rows=poses.map(p=>body(p,aspect,t)).filter(Boolean)
   state.rejected+=poses.length-rows.length
   for(const row of rows){row.color=color?.(row);row.verifiedModes=verifiedModes}
   if(poses.length>1&&rows.length!==poses.length){
    state.ambiguous++;last=[];return
   }
   if(rows.length)state.usable++
   // Require unique matches in both directions. Never bridge a missing sample.
   const matches=rows.map(r=>last.filter(a=>{
    const scale=(a.s+r.s)/2
    return t>a.t && t-a.t<=.14 && Math.abs(a.s-r.s)<scale*.32 &&
      dist(r,a)<scale*.85 && Math.hypot(r.x-a.px,r.y-a.py)<scale*.68 &&
      compatible(a.color,r.color)&&compatible(a.track[0].color,r.color)
   }))
   const next=[]
   rows.forEach((r,i)=>{
    const a=matches[i][0]
    const near=rows.some(q=>q!==r && dist(q,r)<Math.max(r.s,q.s)*1.25) ||
     (a&&last.some(q=>q!==a&&dist(q,r)<Math.max(r.s,q.s)))
    if(near || matches[i].length>1 || (a && matches.some((m,j)=>j!==i && m.includes(a)))){
     state.ambiguous++
     return
    }
    const track=a?a.track:[]
    if(!a)tracks.push(track)
    track.push(r)
    next.push({...r,track,px:r.x+(a?(r.x-a.x)*.7:0),py:r.y+(a?(r.y-a.y)*.7:0)})
   })
   last=next
  }
  return state
 }
 // Source coordinates: x,y are fractions of width and height respectively.
 // Internally the tracker uses height units for both axes.
 function cropBox(cx,cy,size,aspect){
  const w=Math.min(1,size/aspect),h=Math.min(1,size)
  return {x:Math.max(0,Math.min(1-w,cx/aspect-w/2)),y:Math.max(0,Math.min(1-h,cy-h/2)),w,h}
 }
 function remap(points,box){
  return points.map(({x,y,visibility,presence})=>({
   x:box.x+x*box.w,y:box.y+y*box.h,presence,
   visibility:x>=0&&x<=1&&y>=0&&y<=1?visibility:0
  }))
 }
 function candidateBox(r){
  // Frame-height units. The rectangle guides the crop, not the identity test.
  const h=Math.min(1,4.3*r.s),w=Math.min(1,2.6*r.s/r.aspect)
  return {x:Math.max(0,Math.min(1-w,r.x/r.aspect-w/2)),
   y:Math.max(0,Math.min(1-h,r.y+.22*r.s-h/2)),w,h,t:r.t,candidate:r}
 }
 function focus(box,width,height){
  const aspect=width/height
  const cx=(box.x+box.w/2)*aspect,cy=box.y+box.h/2
  const initial=cropBox(cx,cy,Math.max(box.w*aspect,box.h)*1.4,aspect)
  const rows=[],stops=[],state={tracks:[],total:0,usable:0,multi:0,ambiguous:0,rejected:0,focused:true,stops,excluded:[]}
  let seed
  function branch(dir){
   let prev=seed,dx=0,dy=0,closed=false
   const samples=[]
   function region(){
    if(!prev)return initial
    return cropBox(prev.x+dx,prev.y+dy+prev.s*.22,Math.max(seed.s*5,prev.s*6),aspect)
   }
   function matchesPrevious(r){
    return Math.hypot(r.x-prev.x-dx,r.y-prev.y-dy)<prev.s*.72 &&
      dist(r,prev)<prev.s*.95 && Math.abs(r.s-prev.s)<prev.s*.3
   }
   function confirmCore(observations,t,color){
    if(closed||!prev||!samples.length||state.multi||!color||!seed.color||!prev.color)return false
    const dt=(t-prev.t)*dir
    if(dt<=0||dt>.14)return false
    return observations.every(r=>{
     const rgb=color(r)
     return rgb&&matchesPrevious(r)&&compatible(prev.color,rgb)&&compatible(seed.color,rgb)
    })
   }
   function add(poses,t,color,failure,verifiedModes,coreOnly,recheck){
    if(closed)return false
    state.total++
    const stop=reason=>{
     closed=true;stops.push({t,dir,reason});return false
    }
    if(failure)return stop(failure)
    if(!poses.length)return stop('未检出目标')
    if(poses.length>1)state.multi++
    const candidates=poses.map(p=>body(p,aspect,t,Math.max(16/height,.009)))
    if(candidates.some(r=>!r)){
     state.rejected++
     return stop('躯干过小、遮挡或骨架异常')
    }
    const hits=candidates.filter(r=>{
     if(!prev)return Math.abs(r.x-cx)<=box.w*aspect/2 && Math.abs(r.y-cy)<=box.h/2
     return matchesPrevious(r)
    })
    if(hits.length!==1 || candidates.some(q=>q!==hits[0] &&
       (dist(q,hits[0])<1.6*Math.max(q.s,hits[0].s)||prev&&dist(q,prev)<1.4*prev.s))){
     state.ambiguous++
     return stop('位置不匹配、多人靠近或交叉')
    }
    const r=hits[0]
    if(!prev&&box.candidate){
     const c=box.candidate
     const limit=.22*Math.min(c.s,r.s)
     if(t!==c.t||c.aspect!==aspect||candidates.length!==1||
        [11,12,23,24].some(i=>{
         const a=c.points[i],b=r.points[i]
         return !visible(a)||!visible(b)||Math.hypot((a.x-b.x)*aspect,a.y-b.y)>limit
        })){
      state.ambiguous++
      return stop('Full 未能在同一时点唯一核实所选候选的肩髋位置')
     }
    }
    r.verifiedModes=verifiedModes
    if(!prev&&(r.s>box.h*.65||r.s<box.h*.1))return stop('框选范围与躯干比例不符')
    r.color=color?.(r)
    if(color&&!centerRGB(r.color))return stop('无法读取躯干中央颜色')
    if(prev){
     const dt=(t-prev.t)*dir
     if(!(dt>0&&dt<=.14))return stop('采样时间顺序或间隔异常')
     const refs=[prev,seed]
     const failed=refs.find(q=>!compatible(q.color,r.color))
     if(failed){
      const reason='躯干颜色与'+(failed===seed?'起点':'上一采样点')+'不一致'
      // Only a localized central change can trigger an independent same-frame
      // check. No re-identification across a gap, drift or nearby person.
      if(!recheck||state.multi||coreOnly||(prev.checkColor&&!compatible(seed.color,r.color))||
         !refs.every(q=>aligned(q.color,r.color,42))||
         Math.hypot(r.x-prev.x-dx,r.y-prev.y-dy)>.28*prev.s||
         Math.abs(r.s-prev.s)>.15*prev.s)return stop(reason)
      const prior=region()
      const alt=cropBox(r.x,r.y+r.s*.22,r.s*4.9,aspect)
      if(Math.abs(prior.w-alt.w)+Math.abs(prior.h-alt.h)<.01)return stop(reason+'，无法取得独立裁剪')
      const found=recheck(alt)
      const q=found.length===1&&body(found[0],aspect,t,Math.max(16/height,.009))
      if(!q||!matchesPrevious(q)||[11,12,23,24].some(i=>{
       const a=q.points[i],b=r.points[i]
       return Math.hypot((a.x-b.x)*aspect,a.y-b.y)>.10*Math.min(q.s,r.s)
      }))return stop(reason+'，同帧复核未得到唯一且一致的肩髋')
      const other=color(q)
      if(!refs.every(z=>aligned(z.color,other,42))||!compatible(r.color,other))
       return stop(reason+'，局部颜色复核不一致')
      r.checkColor=true
     }
     dx=.75*(r.x-prev.x);dy=.75*(r.y-prev.y)
     samples.push(r)
    }else{
     seed=r;rows.push(r);state.tracks=[rows];state.anchor=t
    }
    state.usable++
    if(coreOnly){r.coreOnly=coreOnly;state.excluded.push({t,joint:coreOnly})}
    prev=r
    return true
   }
   return {region,add,samples,confirmCore}
  }
  const forward=branch(1)
  return {state,forward,backward:()=>branch(-1),finish(back){
   if(seed)state.tracks=[back.samples.slice().reverse().concat(seed,forward.samples)]
   return state
  }}
 }
 // Require a bracketed excursion of both hips and the lower foot in image space.
 // Thresholds are conservative visual heuristics, not calibrated biomechanics.
 function events(track){
  const out=[]
  let run=[]
  for(const r of track){
   if(r.foot==null || (run.length && r.t-run.at(-1).t>.14)){scan(run);run=[]}
   if(r.foot!=null)run.push(r)
  }
  scan(run)
  return out
  function scan(a){
   for(let i=2;i+5<a.length;i++){
    const start=a[i],s=start.s,ground=start.foot
    const stable=r=>Math.abs(r.foot-ground)<s*.10
    if(!stable(a[i-1])||!stable(a[i-2])||ground-a[i+1].foot<s*.105)continue
    let j=i+1
    while(j<a.length && ground-a[j].foot>s*.10 && a[j].t-start.t<1.6)j++
    if(j+2>=a.length || j-i<4 || a[j].t-start.t<.27 || !a.slice(j,j+3).every(stable))continue
    const air=a.slice(i+1,j),peak=air.reduce((p,r)=>p.hip<r.hip?p:r)
    const k=a.indexOf(peak,i+1),land=a[j]
    if(k-i<2 || j-k<2 || Math.min(start.hip,land.hip)-peak.hip<s*.32 ||
       ground-peak.foot<s*.23 || air.filter(r=>ground-r.foot>s*.2).length<2 ||
       a.slice(i-2,j+3).some(r=>Math.abs(r.s-s)>.32*s))continue
    const trend=(from,to,sign)=>{
     let count=0
     for(let n=from+1;n<=to;n++){
      const d=(a[n].hip-a[n-1].hip)*sign/s
      if(d<-.07 || d>.65)return false
      if(d>.035)count++
     }
     return count>=2
    }
    if(!trend(i,k,-1)||!trend(k,j,1))continue
    const phases=[]
    function add(name,frames,note,drill){phases.push({name,frames,note,drill})}
    const lead=a.slice(Math.max(0,i-11),i+1)
    const dx=start.x-lead[0].x
    const strides=lead.filter(r=>Math.abs(r.stride)>s*.32)
    const changes=strides.filter((r,n)=>n && r.stride*strides[n-1].stride<0)
    if(start.t-lead[0].t>=.5 && Math.abs(dx)>s*1.3 && changes.length>=2 &&
       lead.every((r,n)=>!n || (r.x-lead[n-1].x)*Math.sign(dx)>-s*.08)){
     add('助跑',[strides[0],...changes.slice(-2),start],
      '躯干持续向画面'+(dx>0?'右':'左')+'移动，左右踝的水平先后位置至少交换两次。',
      '做三步助跑到定点停步，回看最后两步的落脚位置。')
    }
    add('起跳',[a[i-1],start,a[i+1],a[i+2]],'髋部向上移动，双脚从此前相近的脚部高度上移。','原地小幅屈膝起跳，侧拍对照髋部上移和脚离开原位的顺序。')
    add('空中',[air[0],peak,air.at(-1)],'双脚连续高于先前位置，髋部先升后降。中间按钮对应髋部最高采样点。','低强度起跳摸固定目标，回看伸手和髋部高点的相对时机。')
    add('落地',[a[j-1],land,a[j+1],a[j+2]],'髋部回落后，较低一侧的脚回到此前高度附近，并连续保持。','做小跳落地定住练习，回看落地后能否保持平衡。')
    out.push(phases)
    i=j+1
   }
  }
 }
 // Only use a continuous run with visible bilateral joints. No bar tracking.
 function training(rows,mode){
  return runs(rows,mode).flatMap(run=>{
   // Keep the original ~12 Hz timing of the phase rules. Split on EVERY
   // low-quality sample before decimation, including the intervening frames.
   const dense=run.length>1&&run[1].t-run[0].t<.06
   return phasesFor(dense?run.filter((r,i)=>i%2===0):run,mode)
  })
 }
 function phasesFor(rows,mode){
  if(mode==='dunk')return events(rows)
  const clean=mode==='clean',out=[]
  let run=[]
  for(const r of rows){
   const p=r.points
   const avg=i=>(p[i].y+p[i+1].y)/2
   const h=avg(11),w=avg(15)
   run.push({...r,h,w,knee:avg(25),ankle:avg(27)})
  }
  scan(run)
  return out
  function scan(a){
   // Short windows with coherent vertical trends and a stable ankle reference.
   for(let i=0;i+4<a.length;i++){
    const b=a[i],s=b.s
    const valid=r=>Math.abs(r.ankle-b.ankle)<.16*s && Math.abs(r.s-s)<.28*s
    function trend(l,u,key,dir){
     let n=0
     for(let k=l+1;k<=u;k++){
      const d=dir*(a[k][key]-a[k-1][key])/s
      if(d<-.055||d>.68)return false
      if(d>.025)n++
     }
     return n>=2
    }
    if(!clean){
     const j=i+4,e=a[j],sign=Math.sign(e.hip-b.hip)
     if(!a.slice(i,j+1).every(valid)||Math.abs(e.hip-b.hip)<.22*s||!trend(i,j,'hip',sign))continue
     out.push([{name:'髋部'+(sign>0?'下移':'上移'),frames:[b,a[i+2],e],
      note:'双踝平均高度变化较小，髋部中点在画面中'+(sign>0?'下降':'上升')+'。仅描述投影位置。'}])
     i=j;continue
    }
    if(b.w<b.hip+.25*s || b.w<b.knee-.38*s)continue
    for(let j=i+3;j<Math.min(a.length-3,i+19);j++){
     const top=a[j]
     if(b.hip-top.hip<.24*s || b.w-top.w<.65*s || top.w>top.hip-.15*s ||
        !trend(i,j,'hip',-1)||!trend(i,j,'w',-1))continue
     let end=j+3
     const rack=r=>Math.abs(r.w-r.h)<.31*s && [15,16].every(k=>Math.abs(r.points[k].y-r.h)<s*.42)
     while(end<a.length && end-j<=10 &&
      !(a.slice(end-2,end+1).every(rack)&&a[end].hip-top.hip>.18*s&&trend(j,end,'hip',1)))end++
     if(end>=a.length || end-j>10 || !a.slice(i,end+1).every(valid))continue
     const phases=[
      {name:'提拉候选',frames:[b,a[Math.floor((i+j)/2)],top],note:'双腕中点从膝附近或更低处上移至髋以上，髋部同步上移。',drill:'用空杆做分段提拉，在膝附近暂停，侧拍核对髋和手腕的移动顺序。'},
      {name:'转入接杠姿势候选',frames:[top,a[end-2],a[end-1],a[end]],note:'髋部回落，双腕连续靠近肩的画面高度。无法确认杠铃位置、承重或接杠成功。',drill:'用轻杆慢练翻肘至前架，暂停后从侧面核对前架位置。'}
     ]
     for(let k=end+3;k<Math.min(a.length,end+17);k++){
      if(!a.slice(end,k+1).every(r=>valid(r)&&rack(r)))break
      if(a[end].hip-a[k].hip>.18*s && trend(end,k,'hip',-1)){
       phases.push({name:'起身候选',frames:[a[end],a[Math.floor((end+k)/2)],a[k]],note:'双腕保持在肩高附近，髋部再次上移。',drill:'用轻杆练习前架停顿起身，核对起身时手腕与肩的相对位置。'})
       end=k;break
      }
     }
     out.push(phases);i=end;break
    }
   }
  }
 }
 // Search crops only propose a frame for manual identity selection. They never
 // enter the tracker, phase rules or cut list, even if just one person appears.
 function findTargets(read,width,height,t){
  const aspect=width/height,side=Math.min(.76,aspect*.76)
  const nx=Math.min(5,Math.ceil(aspect/side)),ny=Math.min(5,Math.ceil(1/side))
  const out=[]
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
   const region=cropBox(side/2+i*(aspect-side)/(nx-1),side/2+j*(1-side)/(ny-1),side,aspect)
   const found=read(region)
   if(found.length!==1)continue
   const r=body(found[0],aspect,t,Math.max(16/height,.009))
   if(!r||out.some(q=>dist(q,r)<Math.min(q.s,r.s)*.5))continue
   out.push(r)
  }
  return out
 }
 // Independent, image-space evidence only. Never turn these into phases or cuts.
 function torsoMotion(rows){
  const out=[]
  for(let i=0;i+4<rows.length&&out.length<6;i++){
   let j=i+4
   while(j<rows.length&&rows[j].t-rows[i].t<.30)j++
   if(j>=rows.length)break
   const a=rows.slice(i,j+1),b=a[0],s=b.s
   if(a.some((r,k)=>r.coreOnly||r.verifiedModes?.length===0||
    ![11,12,23,24].every(n=>visible(r.points[n]))||Math.abs(r.s-s)>.18*s||
    k&&(r.t<=a[k-1].t||r.t-a[k-1].t>.14)))continue
   const sign=Math.sign(rows[j].hip-b.hip)
   if(!sign)continue
   const coherent=[11,12,23,24].every(n=>{
    const y=r=>r.points[n].y
    if((y(rows[j])-y(b))*sign<.24*s)return false
    let steps=0
    for(let k=1;k<a.length;k++){
     const d=(y(a[k])-y(a[k-1]))*sign/s
     if(d<-.04||d>.45)return false
     if(d>.025)steps++
    }
    return steps>=3
   })
   if(!coherent)continue
   out.push({direction:sign>0?'下移':'上移',frames:[b,rows[Math.floor((i+j)/2)],rows[j]]})
   i=j-1
  }
  return out
 }
 function forceRate(raw){
  const rows=raw.trim().split(/\r?\n/).map(line=>line.trim().split(/[,，\s]+/))
  if(rows.length<2||rows.some((r,i)=>r.length!==2||r.some(x=>!x||!Number.isFinite(+x))||i&&+r[0]<=+rows[i-1][0]))return null
  const dt=+rows.at(-1)[0]-rows[0][0],df=+rows.at(-1)[1]-rows[0][1],rate=df*1000/dt
  return [df,dt,rate].every(Number.isFinite)?{df,dt,rate}:null
 }
 // Fixed camera. Search for one user-selected circular plate, never for wrists.
 function plateTracker(w,h,r){
  if(!Number.isFinite(r)||r<10||r>Math.min(w,h)*.46)throw Error('请选完整、清晰的杠铃片，半径至少 10 个分析像素。')
  const rays=Array.from({length:16},(_,i)=>{
   const a=i*Math.PI/8
   return [.36,.73,.90,.97,1.04,1.12].map(k=>Math.round(Math.sin(a)*r*k)*w+Math.round(Math.cos(a)*r*k))
  })
  let seed
  function score(data,x,y,init=false){
   x=Math.round(x);y=Math.round(y)
   const m=Math.ceil(r*1.13)
   if(x<m||y<m||x>=w-m||y>=h-m)return
   const pos=x+y*w
   let edges=0,contrast=0,drift=0,agree=0
   const values=init?[]:null
   for(let i=0;i<16;i++){
    const q=rays[i],inner=data[pos+q[2]],outer=data[pos+q[5]]
    const edge=Math.abs(inner-outer)
    if(edge>=22)edges++
    contrast+=Math.min(90,edge)+Math.min(90,Math.abs(data[pos+q[3]]-data[pos+q[4]]))
    for(let j=0;j<3;j++){
     const z=data[pos+q[j]]
     if(init)values.push(z)
     else{
      const diff=Math.abs(z-seed[i*3+j])
      drift+=Math.min(100,diff)
      if(diff<38)agree++
     }
    }
   }
   if(edges<10||(!init&&(agree<33||drift/48>32)))return
   return {x,y,quality:contrast/32-drift/24,values}
  }
  function start(data,x,y){
   const s=score(data,x,y,true)
   if(!s)throw Error('片缘不够清晰。请从正中心拖到外缘，确保完整圆片在画面内。')
   seed=s.values
   return {x:s.x,y:s.y}
  }
  function next(data,prev,prior){
   const x=prev.x+(prior?prev.x-prior.x:0),y=prev.y+(prior?prev.y-prior.y:0)
   const candidates=[],step=Math.max(1,Math.floor(r*.06)),range=Math.ceil(r*.85)
   for(let dy=-range;dy<=range;dy+=step)for(let dx=-range;dx<=range;dx+=step){
    const s=score(data,x+dx,y+dy)
    if(s&&s.quality>4)candidates.push(s)
   }
   candidates.sort((a,b)=>b.quality-a.quality)
   let best=candidates[0]
   if(!best)return
   const origin=best
   for(let j=-step;j<=step;j++)for(let i=-step;i<=step;i++){
    const s=score(data,origin.x+i,origin.y+j)
    if(s&&s.quality>best.quality)best=s
   }
   if(best.quality<12||Math.hypot(best.x-x,best.y-y)>.72*r||
     Math.hypot(best.x-prev.x,best.y-prev.y)>.84*r||
     candidates.some(s=>s.quality>=best.quality-8&&Math.hypot(s.x-best.x,s.y-best.y)>.38*r))return
   return {x:best.x,y:best.y}
  }
  return {start,next}
 }
 function plateRates(rows,scale){
  if(rows.length<9||!(scale>0&&Number.isFinite(scale)))return []
  if(rows.some((r,i)=>!Number.isFinite(r.t+r.y)||i&&(r.t<=rows[i-1].t||r.t-rows[i-1].t>.05)))return []
  return rows.slice(2,-2).map((r,i)=>({t:r.t,v:(rows[i].y-rows[i+4].y)*scale/(rows[i+4].t-rows[i].t)}))
 }
 return {tracker,events,training,forceRate,visible,remap,focus,verifyFrame,needsReview,runs,findTargets,torsoMotion,candidateBox,plateTracker,plateRates}
})()
if(typeof module!=='undefined')module.exports=DunkMotion

