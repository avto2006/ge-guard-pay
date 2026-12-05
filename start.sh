#!/bin/bash
trap "kill 0" EXIT
pkill -f "mcp_server.py|firewall.py|main.py" 2>/dev/null
sleep 1
cd ~/Desktop/ge-guard-pay/backend && source .venv/bin/activate && python mcp_server.py & python firewall.py & python main.py &
sleep 2
cd ~/Desktop/ge-guard-pay/frontend && npx vite --bypass-lock
