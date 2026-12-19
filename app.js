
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
const brand=`<div class="brand"><span class="logo">${icon('train',27)}</span>RailDesk</div>`
let data,page,toastTimer
const pages={home:'Dashboard',map:'Route planner',station:'Stations',track:'Tracks',train:'Timetable'}
async function api(...args){
 const res=await fetch('/api',{method:'POST',headers:{'X-Rail':'1'},body:args.join('|')})
 const body=await res.text()
 if(res.status===401 && args[0]!=='login') login()
 if(!res.ok) throw Error(body)
 return body==='ok'?body:JSON.parse(body)
}
function login(){
 data=null;modal.close()
 app.innerHTML=`<div class="login"><div>${brand}<h1>Railway route<br>management<br><span style="color:#48dfbc">system</span></h1><p>Plan routes, manage tracks and schedule trains.</p>
 <svg class="art" viewBox="0 0 500 140"><g fill="none" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"><path stroke="#4385f4" d="M5 117H110L205 22H490"/><path stroke="#faad60" d="M5 60H190L254 124H470"/><path stroke="#32d4b2" d="M25 19H105L170 84H340L402 22H490"/></g>
 ${[[60,19],[101,60],[146,60],[170,84],[226,22],[260,84],[302,124],[340,84],[402,22],[435,124],[62,117]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="8" stroke="#10243a" stroke-width="4" fill="white"/>`).join('')}</svg></div>
 <section><h2>Welcome back</h2><p style="display:block;color:#68768c;font-size:14px">Sign in to your operations dashboard.</p>
 <form><label>Username<input name="user" required autocomplete="username" placeholder="Enter username"></label><label>Password<input type="password" name="pass" required autocomplete="current-password" placeholder="Enter password"></label><button class="btn">Sign in &nbsp; →</button><div class="error" role="alert"></div></form><div class="muted">Local demo · admin / Rail@123</div></section></div>`
 $('form').onsubmit=async e=>{
  e.preventDefault()
  try{
   const {user,pass}=e.target.elements
   if(pass.value.includes('|')||user.value.includes('|')) throw Error('Invalid credentials.')
   await api('login',user.value,pass.value)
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
  const color=c?'#d45d43':selected?'#073e9f':'#0caa91'
  const bend=Math.min(Math.abs(u-x),Math.abs(v-y))
  return `<path d="M${x} ${y} L${x+Math.sign(u-x)*bend} ${y+Math.sign(v-y)*bend} L${u} ${v}" fill="none" stroke="${color}" stroke-linejoin="round" stroke-width="${selected?8:5}" opacity="${path.length && !selected ? .18 : 1}" ${c?'stroke-dasharray="8 6"':''}><title>${name(a)} – ${name(b)} · ${k} km · ${m} min</title></path>`
 }).join('')
 const nodes=data.stations.map(([id,code,label])=>{
  const [x,y]=point(id)
  return `<g transform="translate(${x},${y})"><title>${label} (${code})</title><circle r="${path.includes(id)?9:6}" fill="white" stroke="#1b3456" stroke-width="3"/><text y="${y<185?-15:25}" font-size="14" font-weight="600" text-anchor="middle" stroke="#fafcfe" stroke-width="5" paint-order="stroke" fill="#203858">${label.length>14||x<65||x>560?code:label}</text></g>`
 }).join('')
 return `<svg viewBox="0 0 640 305" role="img" aria-label="Schematic railway network">${lines}${nodes}</svg>`
}
function options(id){return data.stations.map(([i,c,n])=>`<option value="${i}" ${i==id?'selected':''}>${n} (${c})</option>`).join('')}
function endpoints(a,b){return `<label>From<select required name="origin">${options(a)}</select></label><label>To<select required name="destination">${options(b)}</select></label>`}
const mode=`<div class="switch full"><label><input type="radio" name="mode" value="0" checked>Shortest</label><label><input type="radio" name="mode" value="1">Fastest</label></div>`
function planner(){
 const closed=data.tracks.filter(t=>t[4]).length
 return `<div class="grid"><section style="display:flex;flex-direction:column"><div class="heading row"><h2>Network map</h2><span class="tag ${closed?'warn':''}">${closed?closed+' closed':'All tracks open'}</span></div>
 <div class="map" style="flex:1">${network()}</div><div class="legend"><span>◉ &nbsp;Station</span><span><i style="color:#0caa91"></i>Open lines</span><span><i style="color:#d45d43;border-top-style:dashed"></i>Closed</span><span style="margin-left:auto">Schematic</span></div></section>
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
 const stats=[['station','Stations',stations.length,'#08786d','#dff7ef'],['track','Open tracks',tracks.filter(t=>!t[4]).length,'#3567d0','#e5eeff'],['train','Daily trains',trains.length,'#7c50ca','#f0eaff'],['length','Total track km',tracks.reduce((s,t)=>s+t[2],0).toLocaleString('en-IN'),'#c56c13','#fff1dc']]
 const subtitles={home:'Overview of your railway network and daily services.',map:'Compare routes by distance or travel time on open tracks.',station:'Manage station codes, names and positions on the schematic.',track:'Manage two-way connections and track closures.',train:'Manage daily services. Select a train to see its stops.'}
 const label={station:'station',track:'track',train:'train'}[page]
 const affected=trains.filter(t=>info(t[3]).closed).length
 app.innerHTML=`<aside>${brand}<div class="eyebrow">WORKSPACE</div><nav>${Object.entries(pages).map(([id,title])=>`<a class="${page===id?'active':''}" href="#${id}">${icon(id,19)} ${title}</a>`).join('')}</nav><div class="foot"><button onclick="logout()">${icon('logout')} Sign out</button><small>RailDesk · Local demo</small></div></aside>
 <main><header class="row"><b>Railway Route Management System</b><div class="row"><small>Sample network</small> &nbsp; <span class="avatar">AD</span><b>Administrator</b></div></header>
 <article><div class="row"><div><h1>${pages[page]}</h1><p>${subtitles[page]}</p></div>${label||page==='home'?`<button class="btn" onclick="edit('${label||'train'}',0)">${icon('plus')} Add ${label||'train'}</button>`:''}</div>
 ${affected?`<p class="result" style="background:#fff2df;color:#924516">${affected} service(s) use closed tracks. <a href="#train" class="text">Review timetable →</a></p>`:''}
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
async function logout(){await api('logout');location.hash='';login()}
window.onhashchange=render
api('data').then(d=>{data=d;render()}).catch(login)

