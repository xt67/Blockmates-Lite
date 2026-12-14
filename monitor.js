const fs = require('node:fs')
const path = require('node:path')
const http = require('node:http')
const nbt = require('prismarine-nbt')
const log = path.join(__dirname,'Alex-1.18.2/logs/latest.log')
const world = process.env.BLOCKMATES_WORLD || path.join(process.env.APPDATA || '.', '.minecraft/saves/New World')
const save = path.join(world,'playerdata/36532b5e-c442-3dbb-a24c-c7e55d0f979a.dat')

function session() {
  return {tasks:[], history:[], awards:[], retries:0, refreshes:0, connected:false}
}

function record(s, line, now) {
  const time = line.slice(1,9)
  const stamp = new Date(now)
  const [h,m,sec] = time.split(':').map(Number)
  if (![h,m,sec].every(Number.isFinite)) return
  stamp.setHours(h,m,sec,0)
  if (+stamp > now+60000) stamp.setDate(stamp.getDate()-1)
  function event(text,kind='task') {
    if (s.history[0]?.text===text) return
    s.history.unshift({time,text,kind})
    s.history.length=Math.min(s.history.length,60)
  }
  if (line.includes('Connecting to ')) {
    Object.assign(s,session(),{progress:null})
    s.connected=true
    event('Connecting to world')
  }
  if (/Stopping!|Disconnected from|Lost connection|Disconnecting from/.test(line)) {
    s.connected=false
    s.tasks=[]
    event('Session ended')
  }
  const award = line.match(/\[CHAT\] Alex has (?:made the advancement|completed the challenge|reached the goal) \[(.+)\]/)
  if (award) {
    s.awards.unshift({time,text:award[1]})
    s.progress=+stamp
    s.retries=0
    event(award[1],'award')
  }
  if (/\[Alto Clef\].*Refresh(?:ed|ing) inventory/.test(line)) s.refreshes++
  if (/\[Alto Clef\].*Failed(?: exploring|, blacklisting)/.test(line)) {
    s.retries++
    event('Exploration failed','warn')
  }
  const task = line.match(/ALTO CLEF: Task (START|STOP): <([^>]+)>/)
  if (!task) return
  const name=task[2]
  const index=s.tasks.indexOf(name)
  if(index>=0) s.tasks.splice(index)
  if(task[1]==='STOP') return
  s.tasks.push(name)
  if (/^(Clicking|Moving item|Doing stuff|Destroy block|Mining or Collecting)/.test(name)) return
  event(name)
}

let state=session()
let offset=0, identity='', partial=''
function readLog() {
  const stat=fs.statSync(log)
  const id=stat.ino+'-'+stat.birthtimeMs
  if(identity!==id || stat.size<offset) {
    identity=id
    offset=0
    partial=''
    state=session()
  }
  if(stat.size>offset) {
    const file=fs.openSync(log,'r')
    try {
      const bytes=Buffer.alloc(Math.min(stat.size-offset,1024*1024))
      while(offset<stat.size) {
        const n=fs.readSync(file,bytes,0,Math.min(bytes.length,stat.size-offset),offset)
        if (!n) break
        offset+=n
        const lines=(partial+bytes.toString('utf8',0,n)).split(/\r?\n/)
        partial=lines.pop()
        for(const line of lines) record(state,line,stat.mtimeMs)
      }
    } finally { fs.closeSync(file) }
  }
  state.updated=stat.mtimeMs
}

let snapshot
function readPlayer() {
  const saved=fs.statSync(save).mtimeMs
  if(snapshot?.saved===saved) return snapshot
  const raw=require('node:zlib').gunzipSync(fs.readFileSync(save))
  const data=nbt.simplify(nbt.parseUncompressed(raw))
  const items=data.Inventory.map(i=>({name:i.id.replace('minecraft:','').replaceAll('_',' '),count:i.Count,slot:i.Slot}))
  snapshot={saved,world:path.basename(world),health:data.Health,hunger:data.foodLevel,
    coords:data.Pos.map(Math.floor),dimension:data.Dimension.replace('minecraft:',''),
    equipment:items.filter(i=>i.slot>=100 || i.slot===-106 || i.slot===data.SelectedItemSlot),
    inventory:items.filter(i=>i.slot>=0 && i.slot<36).sort((a,b)=>a.slot-b.slot)}
  return snapshot
}

if(require.main===module) {
  const page=path.join(__dirname,'monitor.html')
  http.createServer((req,res)=>{
    res.setHeader('Cache-Control','no-store')
    if(req.method!=='GET') { res.writeHead(405); return res.end() }
    if(req.url==='/') {
      res.setHeader('Content-Type','text/html; charset=utf-8')
      return res.end(fs.readFileSync(page))
    }
    if(req.url!=='/state') { res.writeHead(404); return res.end() }
    let player=null, logError=false
    try { readLog() } catch { logError=true }
    try { player=readPlayer() } catch {}
    res.setHeader('Content-Type','application/json')
    res.end(JSON.stringify({state,player,logError}))
  }).listen(3021,'127.0.0.1',()=>console.log('Alex monitor http://127.0.0.1:3021'))
}
module.exports={record,session,readPlayer}
