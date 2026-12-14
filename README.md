# Blockmates Lite

Windows prototype for a private Minecraft Java 1.21.6 LAN world accepting offline bot connections. Install Node 22 and run Play.cmd. Open http://127.0.0.1:3020 and enter your exact player name and current LAN port. Stop disconnects Alex. Close the terminal to end the dashboard.

Helper mode listens to the owner's public chat. Try "follow me", "stop", "protect me", "collect two logs" or "bring me one log". For other phrasing start Ollama and run `ollama pull qwen3:4b` once. Set OLLAMA_MODEL to select another local model. Requests replace the previous task. Protection follows the owner and attempts melee defense against nearby hostile mobs.

Autonomous mode ignores chat and attempts a wooden then stone pickaxe using nearby oak and accessible stone. Switch off to cancel. If blocked, move Alex near resources and toggle back on. Delivery reports a drop, recipient pickup needs a live check. The first release has no full game completion, automatic exploration or general task resumption yet.

Run `npm test` for local checks. The current tests simulate bot calls. Live validation should check pickup, interruption, disconnect diagnostics and progress in a fresh world.
