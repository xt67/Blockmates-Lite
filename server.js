const mineflayer = require('mineflayer')
const http = require('node:http')
const fs = require('node:fs')
const {setup,execute} = require('./skills')
const state = {connection:'Offline', auto:false, goal:'Waiting', action:'', error:''}
let bot, controller, owner
let pending = Promise.resolve()

async function interpret(text, signal) {
  const simple = text.toLowerCase().replace(/^alex[, ]+/,'').replace(/[.!?]+$/,'').trim()
  const direct = { 'come here':'come','come to me':'come','protect me':'protect','follow me':'follow' }
  if (Object.hasOwn(direct,simple)) return [direct[simple]]
  const match = simple.match(/^(bring me|collect|gather|get me|craft) (a|one|two|\d+) (logs?|wood|dirt|sand|stone)$/)
  if (match) {
    const amount = Number(match[2]) || (match[2]==='two'?2:1)
    if (amount<=64 && match[1]!=='craft') return [match[1].endsWith('me')?'bring':'collect',/log|wood/.test(match[3])?'log':match[3],amount]
  }
  const res = await fetch('http://127.0.0.1:11434/api/chat',{
    method:'POST', headers:{'Content-Type':'application/json'},
    signal:AbortSignal.any([signal,AbortSignal.timeout(30000)]),
    body:JSON.stringify({model:process.env.OLLAMA_MODEL || 'qwen3:4b',think:false,stream:false,format:'json',
      messages:[{role:'system',content:'Translate one Minecraft request to JSON {task,item,amount}. task is come, follow, protect, collect, bring, craft, stop or clarify. bring means deliver. item is a Minecraft snake_case name, generic wood is log. amount is integer 1-64 default 1. Unknown or ambiguous means clarify.'},{role:'user',content:text}]})
  })
  if (!res.ok) throw Error('Ollama HTTP '+res.status)
  const {task,item,amount=1} = JSON.parse((await res.json()).message.content)
  if (['come','follow','protect','stop'].includes(task)) return [task]
  if (!['collect','bring','craft'].includes(task) || !/^[a-z_]+$/.test(item || '') || !Number.isInteger(amount) || amount<1 || amount>64) throw Error('Can you specify one task and item?')
  return [task,item,amount]
}

function cancel() {
  controller?.abort()
  controller = null
  state.goal = 'Waiting'
  state.action = ''
  if (bot?.entity) {
    bot.pathfinder.setGoal(null)
    bot.clearControlStates()
    if (bot.targetDigBlock) bot.stopDigging()
  }
}

function request(text) {
  cancel()
  if (!text || /^(alex[, ]+)?(stop|cancel)[.!]?$/i.test(text)) return
  const client = bot
  controller = new AbortController()
  const {signal} = controller
  state.goal = text
  state.action = 'Planning'
  state.error = ''
  pending = pending.then(async () => {
    signal.throwIfAborted()
    const plan = state.auto ? ['auto'] : await interpret(text,signal)
    signal.throwIfAborted()
    if (plan[0]==='stop') return
    state.action = plan.join(' ')
    const result = await execute(client,owner,plan,signal,message=>{
      if (!signal.aborted) state.action = message
    })
    if (!signal.aborted) client.chat(result)
  }).catch(err=>{
    if (signal.aborted) return
    state.error = err.message
    console.error(err)
    if (state.connection==='Online') client.chat('Blocked. '+err.message.slice(0,150))
  }).finally(()=>{
    if (!signal.aborted) {
      state.goal = state.auto ? (state.error?'Progress blocked':'Stone pickaxe ready') : 'Waiting'
      state.action = ''
    }
  })
}

function connect(port, name) {
  if (bot || !Number.isInteger(port) || port<1 || port>65535 || !/^[a-zA-Z0-9_]{1,16}$/.test(name)) throw Error('Check owner and LAN port.')
  owner = name
  state.error = ''
  const client = mineflayer.createBot({host:'127.0.0.1',port,username:'Alex',version:'1.21.6',auth:'offline'})
  bot = client
  state.connection='Joining'
  setup(client)
  client.on('spawn',()=>{
    state.connection='Online'
    if (state.auto) request('Progress through Survival')
  })
  client.on('chat',(sender,text)=>{
    if (sender===owner && !state.auto && state.connection==='Online') request(text.trim())
  })
  client.on('death',()=>{cancel(); state.connection='Respawning'})
  client.on('error',err=>{ state.error='Connection error: '+err.message })
  client.on('kicked',reason=>{ state.error='Kicked: '+JSON.stringify(reason) })
  client.on('end',reason=>{
    cancel()
    if (state.connection!=='Stopping') state.error ||= 'Disconnected: '+reason
    state.connection='Offline'
    bot=null
  })
}

http.createServer(async (req,res)=>{
  try {
    if (req.url==='/') {
      res.setHeader('Content-Type','text/html; charset=utf-8')
      return res.end(fs.readFileSync(__dirname+'/index.html'))
    }
    if (req.method==='POST') {
      if (req.headers['content-type']!=='application/json' || req.headers.origin!=='http://127.0.0.1:3020') throw Error('Use the local dashboard.')
      let data=''
      for await (const chunk of req) data+=chunk
      const input=JSON.parse(data)
      if (req.url==='/join') connect(input.port,input.owner)
      if (req.url==='/stop' && bot) {
        cancel()
        state.connection='Stopping'
        bot.quit()
      }
      if (req.url==='/mode') {
        state.auto=input.auto===true
        request(state.auto && state.connection==='Online'?'Progress through Survival':'')
      }
    }
    res.setHeader('Cache-Control','no-store')
    res.end(JSON.stringify(state))
  } catch (err) { res.writeHead(400); res.end(err.message) }
}).listen(3020,'127.0.0.1',()=>console.log('Open http://127.0.0.1:3020'))
