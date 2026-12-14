# Blockmates Lite

Windows prototype for a private Minecraft Java 1.21.6 LAN world accepting offline bot connections. Install Node 22 and run Play.cmd. Open http://127.0.0.1:3020 and enter your exact player name and current LAN port. Stop disconnects Alex. Close the terminal to end the dashboard.

Helper mode listens to the owner's public chat. Try "follow me", "stop", "protect me", "collect two logs" or "bring me one log". For other phrasing start Ollama and run `ollama pull qwen3:4b` once. Set OLLAMA_MODEL to select another local model. Requests replace the previous task. Protection follows the owner and attempts melee defense against nearby hostile mobs.

Autonomous mode ignores chat and attempts a wooden then stone pickaxe using nearby oak and accessible stone. Switch off to cancel. If blocked, move Alex near resources and toggle back on. Delivery reports a drop, recipient pickup needs a live check. The first release has no full game completion, automatic exploration or general task resumption yet.

Run `npm test` for local checks. The current tests simulate bot calls. Live validation should check pickup, interruption, disconnect diagnostics and progress in a fresh world.

## Two-client trial with AltoClef

Run `.\Setup-Alex.ps1 -Owner lol` from PowerShell once, substituting your player name. The script verifies the pinned release ZIP and prepares an ignored Alex-1.18.2 game directory. Existing mod files and owner list are preserved.

1. Start your player in vanilla Java 1.18.2. Create a fresh Survival world, open to LAN and read the port in chat. Keep newer saves in their original version.
2. Start a separate authorized player in Fabric 1.18.2 with the printed game directory. Use Java 17. Connect to 127.0.0.1 with the LAN port. Run only one Alex client.
3. Type `@help` in the bot window to check the mod loaded. From the host try `/msg Alex follow` and walk away, then `/msg Alex stop`. Substitute the second player's actual username if different.
4. Run `@gamer` in the bot window for autonomous progression and `@stop` to interrupt. Check for real inventory progress and responsive cancellation.

This trial uses AltoClef's own commands. The dashboard currently controls the separate Mineflayer implementation. Upstream [release](https://github.com/gaucho-matrero/altoclef/releases/tag/v0.4.1) and [commands](https://github.com/gaucho-matrero/altoclef/blob/main/usage.md).
