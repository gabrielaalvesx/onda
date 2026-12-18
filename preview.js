const today=()=>new Date().toISOString().slice(0,19).replace('T',' ')
const initial={
 shows:['Entre Códigos','Fora de Órbita','Ponto e Vírgula'].map((name,i)=>({name,id:i+1,category:['Tecnologia','Ciência','Cultura'][i],following:0})),
 tracks:['Pulso digital','Viagem lunar','Pausa para o café'].map((name,i)=>({id:i+1,title:'Vinheta • '+name,created:today(),showId:i+1,plays:0,src:'./samples/'+(i+1)+'.mp3'})).reverse(),
 events:[],next:4
}
let state=initial,db
const ready=new Promise(resolve=>{
 const req=indexedDB.open('onda-demo',1)
 req.onupgradeneeded=()=>req.result.createObjectStore('library')
 req.onerror=()=>resolve()
 req.onsuccess=()=>{
 db=req.result
 const read=db.transaction('library').objectStore('library').get('state')
 read.onsuccess=()=>{state=read.result||initial;resolve()}
 read.onerror=()=>resolve()
 }
})
const media=new WeakMap()
function urlFor(file){
 if(typeof file==='string')return file
 if(!media.has(file))media.set(file,URL.createObjectURL(file))
 return media.get(file)
}
function rssLink(show){
 const escape=str=>str.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
 const items=state.tracks.filter(t=>t.showId===show.id).map(t=>'<item><title>'+escape(t.title)+'</title><guid isPermaLink="false">onda-'+t.id+'</guid></item>').join('')
 return URL.createObjectURL(new Blob(['<rss version="2.0"><channel><title>'+escape(show.name)+'</title><link>'+location.href+'</link><description>'+escape(show.category)+'</description>'+items+'</channel></rss>'],{type:'application/rss+xml'}))
}
async function api(path,method='GET',data){
 await ready
 const u=new URL(path,location.origin+'/')
 const [kind,key,action]=u.pathname.slice(1).split('/')
 const id=Number(key)
 const {shows,tracks,events}=state
 if(method==='GET'){
 if(kind==='history')return events.slice(0,100)
 if(kind==='episodes')return [...tracks]
 if(kind==='podcasts')return [...shows]
 const counts={}
 for(const e of events){
 const d=new Date(e.started.replace(' ','T')+'Z')
 const day=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
 counts[day]=(counts[day]||0)+1
 }
 return Object.entries(counts).map(([day,total])=>({day,total}))
 }
 const parsed=typeof data==='string'?JSON.parse(data):{}
 if(kind==='podcasts'&&!key){
 const name=parsed.name.trim(),category=parsed.category.trim()
 if(!name||!category)throw Error('Preencha nome e categoria.')
 if(shows.some(s=>s.name.toLowerCase()===name.toLowerCase()))throw Error('Esse podcast já existe.')
 shows.push({name,category,id:shows.length+1,following:0})
 }else if(kind==='podcasts'){
 const s=shows.find(s=>s.id===id)
 if(action==='subscription')s.following=Number(method==='PUT')
 if(action==='cover'){s.hasCover=method==='PUT';s.cover=data}
 if(action==='episodes'){
 const title=u.searchParams.get('title').trim()
 if(!title||!data.size||data.size>104857600||!data.name.toLowerCase().endsWith('.mp3'))throw Error('Informe um título e um MP3 de até 100 MB.')
 tracks.unshift({id:state.next++,title,showId:id,plays:0,created:today(),src:data})
 }
 }else{
 const e=tracks.find(e=>e.id===id)
 if(action==='favorite')e.favorite=method==='PUT'
 else if(action==='plays'){e.plays++;events.unshift({episodeId:id,started:today()})}
 else if(method==='PATCH'){
 if(!parsed.title.trim())throw Error('Digite um título.')
 Object.assign(e,parsed)
 }else if(method==='DELETE'){
 state.tracks=tracks.filter(e=>e.id!==id)
 state.events=events.filter(e=>e.episodeId!==id)
 }
 }
 if(db)await new Promise((resolve,reject)=>{
 const tx=db.transaction('library','readwrite')
 tx.objectStore('library').put(state,'state')
 tx.oncomplete=resolve
 tx.onabort=()=>reject(Error('Não foi possível salvar no navegador. Confira o espaço disponível.'))
 })
}
