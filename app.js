
const $=s=>document.querySelector(s),app=$('#app'),modal=$('dialog')
const icons={
train:'M5 17V6Q5 3 12 3T19 6V17Q19 19 17 19H7Q5 19 5 17ZM5 12H19M12 5V12M8 15h1m6 0h1M8 19l-3 3m11-3 3 3',
home:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
station:'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
track:'M8 5h9a3.5 3.5 0 0 1 0 7H7a3.5 3.5 0 0 0 0 7h9M8 5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M21 19a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
map:'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15m6 3V6',
logout:'M10 4H4v16h6m-1-8h12m-4-4 4 4-4 4',
search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6',
plus:'M12 4v16M4 12h16',swap:'M3 8h17l-4-4M21 16H4l4 4',
length:'M3 12h18M7 8l-4 4 4 4m10-8 4 4-4 4',
close:'M5 5l14 14M5 19 19 5',delete:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7'}
function icon(i,size=18){return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="${icons[i]}"/></svg>`}
const brandHtml=()=>`<a class="brand" href="${demo?'landing.html':'/'}"><span class="logo"><svg width="24" height="24" viewBox="0 0 28 28" fill="none"><path d="M7 20C9.5 14 11.5 9.5 14 8C16.5 9.5 18.5 14 21 20" stroke="#30302A" stroke-width="1.8" stroke-linecap="round"/><path d="M9.5 16H18.5M11 12.5H17" stroke="#30302A" stroke-width="1.5" stroke-linecap="round"/><circle cx="14" cy="8" r="2.8" fill="#C96A48"/></svg></span>RailDesk</a>`
let data,page,toastTimer,demo=false,demoMem=null
const DEMO_KEY='raildesk_demo_v1',AUTH_KEY='raildesk_demo_auth'
const pages={home:'Dashboard',map:'Route planner',station:'Stations',track:'Tracks',train:'Timetable'}
function demoSeed(){
 return {
  stations:[[1,'ADI','Ahmedabad',14,19],[2,'BRC','Vadodara',29,39],[3,'ST','Surat',29,67],[4,'BVI','Borivali',44,84],[5,'MMCT','Mumbai Central',65,84],[6,'RTM','Ratlam',56,19],[7,'DHD','Dahod',44,39],[8,'BSL','Bhusaval',75,51],[9,'NK','Nashik Road',75,70],[10,'INDB','Indore',86,19]],
  tracks:[[1,2,100,85,0],[2,3,130,100,0],[3,4,233,155,0],[4,5,30,40,0],[2,7,148,145,0],[6,7,114,100,0],[6,10,135,130,0],[8,10,330,310,0],[8,9,257,210,0],[5,9,171,165,0],[3,8,335,300,0],[1,6,390,245,0]],
  trains:[[12934,'Karnavati Express',365,[1,2,3,4,5]],[19019,'Western Express',435,[5,4,3,2,7,6]],[22944,'Malwa Link',495,[10,8,9,5]],[19045,'Tapti Express',570,[3,8,9]],[12931,'Gujarat Intercity',860,[5,4,3,2,1]],[19310,'Narmada Express',1090,[10,6,7,2]]]
 }
}
function demoLoad(){
 if(demoMem) return structuredClone(demoMem)
 try{const raw=localStorage.getItem(DEMO_KEY);if(raw){demoMem=JSON.parse(raw);return structuredClone(demoMem)}}catch{}
 demoMem=demoSeed();return structuredClone(demoMem)
}
function demoSave(db){demoMem=structuredClone(db);try{localStorage.setItem(DEMO_KEY,JSON.stringify(db))}catch{}}
function demoInt(v){const s=String(v??'');return /^\d{1,6}$/.test(s)?Number(s):-1}
function demoLabel(s,max){return typeof s==='string'&&s.length>0&&s.length<=max&&/^[A-Za-z0-9][A-Za-z0-9 .()-]*$/.test(s)}
function demoRoute(db,start,end,fast){
 const cost=new Map(db.stations.map(s=>[s[0],Infinity])),parent=new Map(),used=new Set()
 cost.set(start,0)
 for(;;){
  let u=null,best=Infinity
  for(const [id] of db.stations) if(!used.has(id)&&cost.get(id)<best){best=cost.get(id);u=id}
  if(u===null) return []
  if(u===end) break
  used.add(u)
  for(const [a,b,km,min,closed] of db.tracks){
   if(closed||(a!==u&&b!==u)) continue
   const v=a===u?b:a,next=best+(fast?min:km)
   if(next<(cost.get(v)??Infinity)){cost.set(v,next);parent.set(v,u)}
  }
 }
 const path=[];for(let v=end;v!==undefined;v=parent.get(v)){path.push(v);if(v===start)break}
 return path.reverse()
}
function demoApi(...args){
 const p=args.map(v=>String(v??'')),act=p[0]
 if(act==='login'){
  if(p[1]!=='admin'||p[2]!=='Rail@123') throw Error('Incorrect username or password.')
  try{sessionStorage.setItem(AUTH_KEY,'1')}catch{}
  return 'ok'
 }
 let authed=false;try{authed=sessionStorage.getItem(AUTH_KEY)==='1'}catch{authed=true}
 if(!authed){login();throw Error('Please sign in again.')}
 if(act==='logout'){try{sessionStorage.removeItem(AUTH_KEY)}catch{};return 'ok'}
 const db=demoLoad(),has=id=>db.stations.some(s=>s[0]===id)
 if(act==='data') return db
 if(act==='route'){
  const a=demoInt(p[1]),b=demoInt(p[2])
  if(!has(a)||!has(b)||a===b) throw Error('Choose two different stations.')
  const path=demoRoute(db,a,b,demoInt(p[3])===1)
  if(!path.length) throw Error('No open path between these stations.')
  return path
 }
 if(act==='station'){
  let a=demoInt(p[1]);const code=p[2],lbl=p[3],x=demoInt(p[4]),y=demoInt(p[5])
  if(a===0){a=1;while(a<64&&has(a))a++;if(a===64)throw Error('Station limit reached.')}
  else if(!has(a)) throw Error('Unknown station.')
  if(!/^[A-Z]{1,6}$/.test(code)||!demoLabel(lbl,40)) throw Error('Check station code and name.')
  if(x<6||x>94||y<8||y>90) throw Error('Check map coordinates.')
  for(const s of db.stations) if(s[0]!==a){
   if(s[1]===code) throw Error('Station code already exists.')
   if(Math.abs(s[3]-x)<10&&Math.abs(s[4]-y)<14) throw Error('Too close to another station. Choose another position.')
  }
  const idx=db.stations.findIndex(s=>s[0]===a),row=[a,code,lbl,x,y]
  if(idx<0) db.stations.push(row);else db.stations[idx]=row
  db.stations.sort((u,v)=>u[0]-v[0])
 }else if(act==='removeStation'){
  const a=demoInt(p[1])
  if(!has(a)) throw Error('Unknown station.')
  if(db.tracks.some(t=>t[0]===a||t[1]===a)) throw Error('Remove connecting tracks first.')
  db.stations=db.stations.filter(s=>s[0]!==a)
 }else if(act==='track'||act==='removeTrack'){
  const a=demoInt(p[1]),b=demoInt(p[2])
  if(!has(a)||!has(b)||a===b) throw Error('Choose two different stations.')
  const u=Math.min(a,b),v=Math.max(a,b),idx=db.tracks.findIndex(t=>t[0]===u&&t[1]===v)
  if(act==='removeTrack'){
   for(const t of db.trains) for(let j=1;j<t[3].length;j++){
    const x=t[3][j-1],y=t[3][j]
    if((x===a&&y===b)||(x===b&&y===a)) throw Error('Replan or delete trains using this track first.')
   }
   if(idx>=0) db.tracks.splice(idx,1)
  }else{
   const km=demoInt(p[3]),min=demoInt(p[4]),closed=demoInt(p[5])
   if(km<1||km>9999||min<1||min>1440||closed<0||closed>1) throw Error('Check track values.')
   if(p[6]==='new'&&idx>=0) throw Error('Track already exists.')
   const row=[u,v,km,min,closed]
   if(idx<0) db.tracks.push(row);else db.tracks[idx]=row
   db.tracks.sort((x,y)=>x[0]-y[0]||x[1]-y[1])
  }
 }else if(act==='train'||act==='removeTrain'){
  const a=demoInt(p[1]),idx=a>0?db.trains.findIndex(t=>t[0]===a):-1
  if((a===0&&(act!=='train'||db.trains.length>=128))||(a!==0&&idx<0)||a<0) throw Error('No matching service or timetable full.')
  if(act==='removeTrain') db.trains.splice(idx,1)
  else{
   const num=demoInt(p[2]),lbl=p[3],orig=demoInt(p[4]),dest=demoInt(p[5]),dep=demoInt(p[6])
   if(num<1||num>99999||!demoLabel(lbl,40)||!has(orig)||!has(dest)||orig===dest||dep<0||dep>=1440)
    throw Error('Check train details and choose different stations.')
   if(db.trains.some((t,i)=>i!==idx&&t[0]===num)) throw Error('Train number already used.')
   const stops=demoRoute(db,orig,dest,demoInt(p[7])===1)
   if(!stops.length) throw Error('No open path between these stations.')
   const row=[num,lbl,dep,stops]
   if(a===0) db.trains.push(row);else db.trains[idx]=row
  }
 }else throw Error('Invalid action.')
 demoSave(db);return db
}
async function resetDemo(){demoMem=null;try{localStorage.removeItem(DEMO_KEY)}catch{};data=await api('data');render();toast('Sample network restored')}
async function api(...args){
 if(demo) return demoApi(...args)
 let res,body
 try{
  res=await fetch('/api',{method:'POST',headers:{'X-Rail':'1'},body:args.join('|')})
  body=await res.text()
 }catch(err){
  if(location.hostname.endsWith('.github.io')||location.protocol==='file:'){demo=true;return demoApi(...args)}
  throw err
 }
 if(res.status===404||res.status===405||res.status===501){demo=true;return demoApi(...args)}
 if(res.status===401 && args[0]!=='login'){
  if(!demo && location.pathname!=='/login') history.replaceState(null,'','/login')
  login()
 }
 if(!res.ok) throw Error(body)
 return body==='ok'?body:JSON.parse(body)
}
function login(){
 data=null;modal.close()
 if(!demo && location.pathname!=='/login') history.replaceState(null,'','/login')
 app.innerHTML=`<div class="login"><div><a class="back-home" href="${demo?'landing.html':'/'}">← Back to home</a><br>${brandHtml()}<h1>Railway route<br>management<br><em style="font-style:italic;color:#C96A48">system.</em></h1><p>Plan routes, manage tracks and schedule trains.</p>
 <svg class="art" viewBox="0 0 500 140"><g fill="none" stroke-width="6.5" stroke-linejoin="round" stroke-linecap="round"><path stroke="#C96A48" d="M5 117H110L205 22H490"/><path stroke="#9C8F7C" d="M5 60H190L254 124H470"/><path stroke="#6D7A67" d="M25 19H105L170 84H340L402 22H490"/></g>
 ${[[60,19],[101,60],[146,60],[170,84],[226,22],[260,84],[302,124],[340,84],[402,22],[435,124],[62,117]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="8" stroke="#30302A" stroke-width="3.5" fill="#FAF9F5"/>`).join('')}</svg></div>
 <section><h2>Welcome back</h2><p style="display:block;color:#77756C;font-size:14px">Sign in to your operations dashboard.</p>
 <form><label>Username<input name="user" required autocomplete="username" placeholder="Enter username"></label><label>Password<input type="password" name="pass" required autocomplete="current-password" placeholder="Enter password"></label><button class="btn">Sign in &nbsp; →</button><div class="error" role="alert"></div></form><div class="muted">${demo?'Static preview':'Local demo'} · admin / Rail@123</div></section></div>`
 $('form').onsubmit=async e=>{
  e.preventDefault()
  try{
   const {user,pass}=e.target.elements
   if(pass.value.includes('|')||user.value.includes('|')) throw Error('Invalid credentials.')
   await api('login',user.value,pass.value)
   if(!demo && location.pathname!=='/dashboard') history.replaceState(null,'','/dashboard'+location.hash)
   data=await api('data');render()
  }catch(err){$('.error').textContent=err.message}
 }
}
const station=id=>data.stations.find(s=>s[0]==id)
const name=id=>station(id)[2]
const edge=(a,b)=>data.tracks.find(t=>(t[0]==a&&t[1]==b)||(t[0]==b&&t[1]==a))
const service=id=>data.trains.find(t=>t[0]==id)
const time=m=>[Math.floor(m/60)%24,m%60].map(v=>String(v).padStart(2,'0')).join(':')+(m>=1440?` +${Math.floor(m/1440)}d`:'')
function info(path){
 let km=0,min=0,closed=false
 const times=path.map((id,i)=>{
  if(i){const t=edge(path[i-1],id);km+=t[2];min+=t[3];closed ||= !!t[4]}
  return min
 })
 return {km,min,closed,times}
}
function network(path=[]){
 const point=id=>[station(id)[3]*6.4,station(id)[4]*2.95]
 const lines=data.tracks.map(([a,b,k,m,c])=>{
  const [x,y]=point(a),[u,v]=point(b)
  const selected=path.some((id,i)=>i&&edge(path[i-1],id)===edge(a,b))
  const color=c?'#B44D36':selected?'#C96A48':'#6D7A67'
  const bend=Math.min(Math.abs(u-x),Math.abs(v-y))
  return `<path d="M${x} ${y} L${x+Math.sign(u-x)*bend} ${y+Math.sign(v-y)*bend} L${u} ${v}" fill="none" stroke="${color}" stroke-linejoin="round" stroke-width="${selected?8:5}" opacity="${path.length && !selected ? .18 : 1}" ${c?'stroke-dasharray="8 6"':''}><title>${name(a)} – ${name(b)} · ${k} km · ${m} min</title></path>`
 }).join('')
 const nodes=data.stations.map(([id,code,label])=>{
  const [x,y]=point(id)
  return `<g transform="translate(${x},${y})"><title>${label} (${code})</title><circle r="${path.includes(id)?9:6}" fill="#FAF9F5" stroke="#30302A" stroke-width="3"/><text y="${y<185?-15:25}" font-family="'Instrument Serif',Georgia,serif" font-size="16" font-weight="400" text-anchor="middle" stroke="#FAF9F5" stroke-width="5" paint-order="stroke" fill="#30302A">${label.length>14||x<65||x>560?code:label}</text></g>`
 }).join('')
 return `<svg viewBox="0 0 640 305" role="img" aria-label="Schematic railway network">${lines}${nodes}</svg>`
}
function options(id){return data.stations.map(([i,c,n])=>`<option value="${i}" ${i==id?'selected':''}>${n} (${c})</option>`).join('')}
function endpoints(a,b){return `<label>From<select required name="origin">${options(a)}</select></label><label>To<select required name="destination">${options(b)}</select></label>`}
const mode=`<div class="switch full"><label><input type="radio" name="mode" value="0" checked>Shortest</label><label><input type="radio" name="mode" value="1">Fastest</label></div>`
function planner(){
 const closed=data.tracks.filter(t=>t[4]).length
 return `<div class="grid"><section style="display:flex;flex-direction:column"><div class="heading row"><h2>Network map</h2><span class="tag ${closed?'warn':''}">${closed?closed+' closed':'All tracks open'}</span></div>
 <div class="map" style="flex:1">${network()}</div><div class="legend"><span>◉ &nbsp;Station</span><span><i style="color:#6D7A67"></i>Open lines</span><span><i style="color:#B44D36;border-top-style:dashed"></i>Closed</span><span style="margin-left:auto">Schematic</span></div></section>
 <section class="pad"><div class="row"><h2>Find a route</h2><button class="swap" onclick="swap()">${icon('swap',16)} Swap</button></div>
 <form class="finder" onsubmit="findRoute(event)">${endpoints(data.stations[0]?.[0],station(5)?5:data.stations.at(-1)?.[0])}${mode}<button class="btn">${icon('search')} Find route</button><div id="answer" aria-live="polite"></div></form></section></div>`
}
function swap(){
 const {origin:a,destination:b}=$('.finder').elements
 ;[a.value,b.value]=[b.value,a.value];resetRoute()
}
function resetRoute(){$('#answer').innerHTML='';$('.map').innerHTML=network()}
async function findRoute(e){
 e.preventDefault()
 const {origin,destination,mode}=e.target.elements
 try{
  const path=await api('route',origin.value,destination.value,mode.value)
  const {km,min}=info(path)
  $('.map').innerHTML=network(path)
  $('#answer').innerHTML=`<div class="result"><b>${km} km · ${Math.floor(min/60)} h ${min%60} min</b><br>${path.map(name).join(' → ')}<br><button type="button" class="text" onclick="edit('train',0,${path[0]},${path.at(-1)},${mode.value})">Schedule train →</button></div>`
 }catch(err){resetRoute();$('#answer').textContent=err.message}
}


function badge(closed,normal,problem){return `<span class="tag ${closed?'warn':''}">${closed?problem:normal}</span>`}
function table(kind,preview=false){
 const heads={station:['Code','Station name','Tracks','Map position'],track:['Stations','Distance','Travel time','Status'],train:['Train','Route','Departure','Arrival','Status']}
 const rows=data[kind+'s'].map(([id,b,c,d,f])=>{
  const args=`'${kind}',${id}`+(kind==='track'?','+b:'')
  let cells,action=''
  if(kind==='station') cells=[`<b>${b}</b>`,c,data.tracks.filter(t=>t[0]==id||t[1]==id).length,`${d}%, ${f}%`]
  if(kind==='track'){
   cells=[`${name(id)} ↔ ${name(b)}`,c+' km',d+' min',badge(f,'Open','Closed')]
   action=`<button class="text" onclick="commit('track',${id},${b},${c},${d},${1-f})">${f?'Reopen':'Close'}</button>`
  }
  if(kind==='train'){
   const {min,closed}=info(d)
   cells=[`<button class="text" onclick="details(${id})">${b}</button><small>#${id}</small>`,`${name(d[0])} → ${name(d.at(-1))}`,time(c),time(c+min),badge(closed,'Scheduled','Needs replan')]
   action=`<button class="text" onclick="details(${id})">Stops</button>`
  }
  return `<tr>${cells.map(v=>`<td>${v}</td>`).join('')}${preview?'':`<td><div class="actions">${action}<button onclick="edit(${args})">Edit</button><button class="danger" aria-label="Delete ${kind}" onclick="removeItem(${args})">${icon('delete',16)}</button></div></td>`}</tr>`
 })
 return `<section class="tablebox"><div class="heading row"><h2>${preview?'Daily timetable':pages[kind]+' ('+rows.length+')'}</h2>${preview?'<a class="text" href="#train">View all →</a>':`<input class="search" type="search" placeholder="Search ${pages[kind].toLowerCase()}" aria-label="Search" oninput="filterRows(this.value)">`}</div><div class="scroll"><table><thead><tr>${heads[kind].map(h=>`<th>${h}</th>`).join('')}${preview?'':'<th>Actions</th>'}</tr></thead><tbody>${rows.slice(0,preview?4:rows.length).join('')}</tbody></table></div><p class="pad" id="empty" ${rows.length?'hidden':''}>No matching records.</p></section>`
}
function filterRows(value){
 let count=0
 document.querySelectorAll('tbody tr').forEach(r=>{
  r.hidden=!r.textContent.toLowerCase().includes(value.trim().toLowerCase())
  if(!r.hidden)count++
 })
 $('#empty').hidden=count>0
}
function render(){
 if(!data)return
 modal.close()
 page=location.hash.slice(1)
 if(!Object.hasOwn(pages,page))page='home'
 const {stations,tracks,trains}=data
 trains.sort((a,b)=>a[2]-b[2])
 const stats=[['station','Stations',stations.length,'#C96A48','#F7EBE5'],['track','Open tracks',tracks.filter(t=>!t[4]).length,'#476342','#EBF1E8'],['train','Daily trains',trains.length,'#77756C','#F3F1EB'],['length','Total track km',tracks.reduce((s,t)=>s+t[2],0).toLocaleString('en-IN'),'#B85A3B','#FAEDE7']]
 const subtitles={home:'Overview of your railway network and daily services.',map:'Compare routes by distance or travel time on open tracks.',station:'Manage station codes, names and positions on the schematic.',track:'Manage two-way connections and track closures.',train:'Manage daily services. Select a train to see its stops.'}
 const label={station:'station',track:'track',train:'train'}[page]
 const affected=trains.filter(t=>info(t[3]).closed).length
 app.innerHTML=`<aside>${brandHtml()}<div class="eyebrow">WORKSPACE</div><nav>${Object.entries(pages).map(([id,title])=>`<a class="${page===id?'active':''}" href="#${id}">${icon(id,19)} ${title}</a>`).join('')}</nav><div class="foot"><a href="${demo?'landing.html':'/'}">${icon('home')} Overview</a><button onclick="logout()">${icon('logout')} Sign out</button>${demo?`<small>RailDesk · Static preview · <button type="button" style="display:inline;color:#C96A48;font-weight:600" onclick="resetDemo()">Reset</button></small>`:`<small>RailDesk · Local demo</small>`}</div></aside>
 <main><header class="row"><b>Railway Route Management System</b><div class="row"><small>Sample network</small> &nbsp; <span class="avatar">AD</span><b>Administrator</b></div></header>
 <article><div class="row"><div><h1>${pages[page]}</h1><p>${subtitles[page]}</p></div>${label||page==='home'?`<button class="btn" onclick="edit('${label||'train'}',0)">${icon('plus')} Add ${label||'train'}</button>`:''}</div>
 ${affected?`<p class="result" style="background:#FAEDE7;color:#B44D36;border:1px solid #E6CBC0">${affected} service(s) use closed tracks. <a href="#train" class="text">Review timetable →</a></p>`:''}
 ${page==='home'?`<div class="stats">${stats.map(([i,l,v,c,b])=>`<section class="stat"><span class="symbol" style="color:${c};background:${b}">${icon(i,23)}</span><div><small>${l}</small><strong>${v}</strong></div></section>`).join('')}</div>`:''}
 ${label?table(page):planner()+(page==='home'?table('train',true):'')}</article></main>`
 if($('.finder'))$('.finder').onchange=resetRoute
}
function show(title,body){
 modal.innerHTML=`<div class="row"><h2>${title}</h2><button aria-label="Close" onclick="modal.close()">${icon('close',22)}</button></div>${body}<div class="error" role="alert"></div>`
 modal.showModal()
}
function details(id){
 const [,n,m,path]=service(id),{times,km,min,closed}=info(path)
 show(n,`<p>#${id} · ${km} km · ${min} min · Daily</p>${closed?'<div class="error">Track closed. Edit and save to plan a new path.</div>':''}<div class="timeline">${path.map((s,i)=>`<div class="row"><b>${name(s)}</b>${time(m+times[i])}</div>`).join('')}</div><small>Times assume no dwell at intermediate stops.</small><p><button class="btn" onclick="edit('train',${id})">Edit &amp; replan</button></p>`)
}
function field(title,key,val='',type='text',attrs=''){
 return `<label>${title}<input required name="${key}" type="${type}" value="${val}" ${attrs}></label>`
}
function edit(kind,id,a,b,fast=0){
 let fields='',hint='',args
 
 if(kind==='station'){
  const [,code,n,x,y]=station(id)||[]
  fields=field('Station code','code',code,'text','pattern="[A-Za-z]{1,6}"')+field('Station name','label',n,'text','maxlength="40"')+field('X position (%)','x',x,'number','min="6" max="94"')+field('Y position (%)','y',y,'number','min="8" max="90"')
  hint='Map position from left (6–94%) and top (8–90%). Use English letters, digits, spaces, periods, hyphens or parentheses in names.'
  args=f=>[id,f.code.value.toUpperCase(),f.label.value.trim(),f.x.value,f.y.value]
 }else if(kind==='track'){
  const [,,km,min,c]=id?edge(id,a):[]
  fields=endpoints(id,a)+field('Distance (km)','km',km,'number','min="1" max="9999"')+field('Time (minutes)','minutes',min,'number','min="1" max="1440"')+`<label class="full">Availability<select name="closed"><option value="0">Open</option><option value="1" ${c?'selected':''}>Closed</option></select></label>`
  hint='Tracks work in both directions. Changes to travel time update the timetable.'
  args=f=>[f.origin.value,f.destination.value,f.km.value,f.minutes.value,f.closed.value,id?'edit':'new']
 }else{
  const [num,n,dep,path]=service(id)||[]
  fields=field('Train number','num',num,'number','min="1" max="99999"')+field('Train name','label',n,'text','maxlength="40"')+endpoints(path?.[0]||a,path?.at(-1)||b)+field('Daily departure','dep',time(dep??480),'time','class="full"')+mode
  hint='Saving recalculates all stops using open tracks. Choose the shortest distance or fastest travel time.'
  args=f=>[id,f.num.value,f.label.value.trim(),f.origin.value,f.destination.value,Math.round(f.dep.valueAsNumber/60000),f.mode.value]
 }
 show((id?'Edit ':'Add ')+kind,`<p>${hint}</p><form id="editor"><div class="fields">${fields}</div><button class="btn">Save ${kind}</button></form>`)
 const form=$('#editor')
 if(kind==='track'&&id)form.elements.origin.disabled=form.elements.destination.disabled=true
 if(kind==='train')form.elements.mode.value=String(fast)
 form.onsubmit=e=>{e.preventDefault();commit(kind,...args(form.elements))}
}
function removeItem(kind,id,b){
 const label=kind==='track'?name(id)+' ↔ '+name(b):kind==='station'?name(id):service(id)[1]
 show('Delete '+kind+'?',`<p>${label} will be removed from the network.</p><button class="btn" id="confirm">Delete ${kind}</button>`)
 $('#confirm').onclick=()=>commit('remove'+kind[0].toUpperCase()+kind.slice(1),id,b??'')
}
function toast(msg){
 clearTimeout(toastTimer);$('#toast').textContent=msg
 toastTimer=setTimeout(()=>$('#toast').textContent='',2500)
}
async function commit(...args){
 try{
  if(args.some(x=>String(x).includes('|')))throw Error('Use a name without vertical bars.')
  data=await api(...args);render();toast('Network updated')
 }catch(err){if(modal.open)$('dialog .error').textContent=err.message;else toast(err.message)}
}
async function logout(){await api('logout');location.assign(demo?'landing.html':'/')}
window.onhashchange=render
api('data').then(d=>{data=d;render()}).catch(login)

