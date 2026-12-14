const {pathfinder, Movements, goals} = require('mineflayer-pathfinder')
const {Vec3} = require('vec3')
const {setTimeout: delay} = require('node:timers/promises')

function nextGoal(count) {
  if (count('stone_pickaxe')) return null
  if (!count('wooden_pickaxe') && count('cobblestone') < 3) {
    if (count('oak_planks') < 9 && !count('oak_log')) return ['collect','oak_log',3]
    if (count('oak_planks') < 9) return ['craft','oak_planks',1]
    if (!count('crafting_table')) return ['craft','crafting_table',1]
    if (count('stick') < 2) return ['craft','stick',1]
    return ['craft','wooden_pickaxe',1]
  }
  if (count('cobblestone') < 3) return ['collect','stone',3-count('cobblestone')]
  if (count('stick') < 2) {
    if (count('oak_planks') >= 2) return ['craft','stick',1]
    return count('oak_log') ? ['craft','oak_planks',1] : ['collect','oak_log',1]
  }
  return ['craft','stone_pickaxe',1]
}

function matches(name,item) {
  return item === 'log' ? name.endsWith('_log') : name === item
}

function setup(bot) {
  bot.loadPlugin(pathfinder)
  bot.once('spawn', () => {
    const moves = new Movements(bot)
    moves.canDig = false
    moves.allow1by1towers = false
    bot.pathfinder.setMovements(moves)
  })
}

async function execute(bot, owner, [task,item,amount], signal, status) {
  const check = () => signal.throwIfAborted()
  const sleep = ms => delay(ms, undefined, {signal})
  const items = name => bot.inventory.items().filter(i => matches(i.name,name))
  const count = name => items(name).reduce((n,i)=>n+i.count,0)
  const player = () => {
    const p = bot.players[owner]?.entity
    if (!p) throw Error('Come closer so I can see you.')
    return p
  }
  async function walk(position, range) {
    check()
    const {x,y,z} = position
    const timer = setTimeout(()=>bot.pathfinder.setGoal(null),15000)
    try { await bot.pathfinder.goto(new goals.GoalNear(x,y,z,range)) }
    finally { clearTimeout(timer) }
    check()
  }
  async function gather(block, number) {
    const drop = {stone:'cobblestone',iron_ore:'raw_iron',coal_ore:'coal',grass_block:'dirt'}[block] || block
    const target = count(drop) + number
    const skipped = new Set()
    while (count(drop)<target) {
      check()
      const pos = bot.findBlocks({matching:b=>matches(b.name,block),maxDistance:32,count:64})
        .find(p=>!skipped.has(p.toString()) && Math.abs(p.y-bot.entity.position.y)<5)
      if (!pos || skipped.size >= 6) throw Error('No reachable '+block+' with usable drops nearby.')
      skipped.add(pos.toString())
      status('Gathering '+block+' · '+(target-count(drop))+' left')
      try {
        await walk(pos, 2)
        const b = bot.blockAt(pos)
        if (!b || !matches(b.name,block) || !bot.canDigBlock(b) || !bot.canSeeBlock(b) || bot.entity.isInWater) continue
        const tool = bot.pathfinder.bestHarvestTool(b)
        if (tool) await bot.equip(tool,'hand')
        check()
        if (!b.canHarvest(bot.heldItem?.type ?? null)) continue
        const before = count(drop)
        await bot.dig(b)
        await sleep(400)
        if (count(drop)===before) await walk(pos,1)
        await sleep(500)
      } catch (error) {
        check()
        status(error.message)
      }
    }
  }
  if (task==='auto') {
    while (true) {
      check()
      const goal = nextGoal(count)
      if (!goal) return 'Stone pickaxe ready. Current progression complete.'
      status(goal.join(' '))
      await execute(bot,owner,goal,signal,status)
      await sleep(250)
    }
  }
  if (task==='follow' || task==='protect') {
    while (true) {
      check()
      const p = player()
      const enemy = task==='protect' && bot.nearestEntity(e=>e.kind==='Hostile mobs' && e.position.distanceTo(p.position)<7)
      const target = enemy || p
      if (bot.entity.position.distanceTo(target.position)>3) await walk(target.position,2)
      if (enemy && enemy.isValid && enemy.position.distanceTo(bot.entity.position)<3.2) {
        await bot.lookAt(enemy.position.offset(0,1,0))
        check()
        bot.attack(enemy)
      }
      await sleep(600)
    }
  }
  if (task==='come') {
    await walk(player().position,2)
    return 'I am here.'
  }
  if (task==='craft') {
    const id = bot.registry.itemsByName[item]?.id
    if (!id) throw Error('Unknown item '+item)
    let table = null
    let recipe = bot.recipesFor(id,null,1,null)[0]
    if (!recipe) {
      table = bot.findBlock({matching:bot.registry.blocksByName.crafting_table.id,maxDistance:32})
      if (!table && count('crafting_table')) {
        const base = bot.entity.position.floored().offset(0,-1,0)
        const ground = [base.offset(1,0,0),base.offset(-1,0,0),base.offset(0,0,1),base.offset(0,0,-1)]
          .find(p=>bot.blockAt(p)?.boundingBox==='block' && bot.blockAt(p.offset(0,1,0))?.name==='air')
        if (!ground) throw Error('Need level ground for a crafting table.')
        await bot.equip(items('crafting_table')[0],'hand')
        check()
        await bot.placeBlock(bot.blockAt(ground),new Vec3(0,1,0))
        table = bot.blockAt(ground.offset(0,1,0))
      }
      if (!table) throw Error('Need a crafting table or more materials.')
      await walk(table.position,2)
      recipe = bot.recipesFor(id,null,1,table)[0]
    }
    if (!recipe) throw Error('Missing materials for '+item)
    const before = count(item)
    await bot.craft(recipe,Math.ceil(amount/recipe.result.count),table)
    if (count(item)<=before) throw Error('Crafting produced no '+item)
    return 'Crafted '+item
  }
  if (task==='collect') {
    await gather(item,amount)
    return 'Collected '+amount+' '+item
  }
  if (task==='bring') {
    if (count(item)<amount) await gather(item,amount-count(item))
    await walk(player().position,1)
    if (bot.entity.position.distanceTo(player().position)>2.5) throw Error('Please come closer for delivery.')
    await bot.lookAt(player().position.offset(0,1,0))
    let left = amount
    for (const stack of items(item)) {
      check()
      const n = Math.min(stack.count,left)
      await bot.toss(stack.type,null,n)
      left -= n
      if (!left) return 'Dropped '+amount+' '+item+' beside you.'
    }
    throw Error('Delivery incomplete.')
  }
  throw Error('Please clarify the task.')
}
module.exports = {setup,execute,nextGoal,matches}
