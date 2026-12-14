const test = require('node:test')
const assert = require('node:assert/strict')
const {execute,nextGoal} = require('./skills')

test('deliver an existing log and report the drop',async()=>{
  const position={x:0,y:64,z:0,distanceTo:()=>1,offset:()=>position}
  const drops=[]
  const bot={inventory:{items:()=>[{name:'birch_log',type:3,count:2}]},
    players:{lol:{entity:{position}}},entity:{position},pathfinder:{goto:async()=>{}},
    lookAt:async()=>{},toss:async(...args)=>drops.push(args)}
  await execute(bot,'lol',['bring','log',1],new AbortController().signal,()=>{})
  assert.deepEqual(drops,[[3,null,1]])
})

test('missing logs fail cleanly',async()=>{
  const bot={inventory:{items:()=>[]},findBlocks:()=>[]}
  await assert.rejects(execute(bot,'lol',['collect','log',1],new AbortController().signal,()=>{}),/No reachable/)
})

test('progression ends at stone pickaxe',()=>{
  assert.equal(nextGoal(item=>Number(item==='stone_pickaxe')),null)
})
