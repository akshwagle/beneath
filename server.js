// server.js — WebSocket relay server with room management
const { WebSocketServer } = require('ws');
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;

// Simple static file server
const MIME_TYPES = {
    '.html': 'text/html',
    '.css': 'text/css',
    '.js': 'application/javascript',
    '.json': 'application/json',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
};

const server = http.createServer((req, res) => {
    let filePath = req.url === '/' ? '/index.html' : req.url;
    filePath = path.join(__dirname, filePath);

    const ext = path.extname(filePath);
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';

    fs.readFile(filePath, (err, data) => {
        if (err) {
            res.writeHead(404);
            res.end('Not found');
            return;
        }
        res.writeHead(200, { 'Content-Type': contentType });
        res.end(data);
    });
});

const wss = new WebSocketServer({ server });

// ========================
// Room Management
// ========================

const rooms = new Map(); // roomCode → Room

function generateRoomCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // No I/O/0/1 for clarity
    let code = '';
    for (let i = 0; i < 6; i++) {
        code += chars[Math.floor(Math.random() * chars.length)];
    }
    return code;
}

class Room {
    constructor(code, host, hostName) {
        this.code = code;
        this.host = host;       // WebSocket of host
        this.players = [host];  // All player WebSockets
        this.playerRoles = new Map(); // ws → { playerIndex }
        this.state = 'lobby';   // lobby | selecting | playing
        this.weights = [40, 60, 80];
        this.playerNames = new Map(); // ws → name

        // Host is player 0
        this.playerRoles.set(host, { playerIndex: 0 });
        this.playerNames.set(host, hostName || 'Player 1');
    }

    addPlayer(ws) {
        if (this.players.length >= 3) return false;
        const index = this.players.length;
        this.players.push(ws);
        this.playerRoles.set(ws, { playerIndex: index });
        this.playerNames.set(ws, `Player ${index + 1}`);
        return true;
    }

    removePlayer(ws) {
        const index = this.players.indexOf(ws);
        if (index === -1) return;

        this.players.splice(index, 1);
        this.playerRoles.delete(ws);
        this.playerNames.delete(ws);

        // If host left, destroy room
        if (ws === this.host) {
            this.broadcast({ type: 'room_closed', reason: 'Host disconnected' });
            rooms.delete(this.code);
            return;
        }

        // Re-index remaining players
        this.players.forEach((p, i) => {
            const role = this.playerRoles.get(p);
            if (role) role.playerIndex = i;
        });

        // Notify remaining players
        this.broadcastLobbyState();
    }

    broadcast(msg, exclude = null) {
        const data = JSON.stringify(msg);
        for (const player of this.players) {
            if (player !== exclude && player.readyState === 1) {
                player.send(data);
            }
        }
    }

    broadcastLobbyState() {
        const players = this.players.map((p, i) => ({
            index: i,
            name: this.playerNames.get(p) || `Player ${i + 1}`,
            isHost: p === this.host,
        }));

        this.broadcast({
            type: 'lobby_state',
            players,
            playerCount: this.players.length,
            roomCode: this.code,
            state: this.state,
            weights: this.weights,
        });
    }
}

// ========================
// WebSocket Handling
// ========================

wss.on('connection', (ws) => {
    let currentRoom = null;

    ws.on('message', (rawData) => {
        let msg;
        try {
            msg = JSON.parse(rawData);
        } catch (e) {
            return;
        }

        switch (msg.type) {
            // ---- Lobby ----
            case 'create_room': {
                let code;
                do {
                    code = generateRoomCode();
                } while (rooms.has(code));

                const room = new Room(code, ws, msg.name);
                rooms.set(code, room);
                currentRoom = room;

                ws.send(JSON.stringify({
                    type: 'room_created',
                    roomCode: code,
                    playerIndex: 0,
                }));

                room.broadcastLobbyState();
                console.log(`Room ${code} created`);
                break;
            }

            case 'join_room': {
                const code = (msg.roomCode || '').toUpperCase().trim();
                const room = rooms.get(code);

                if (!room) {
                    ws.send(JSON.stringify({ type: 'join_error', error: 'Room not found' }));
                    return;
                }
                if (room.players.length >= 3) {
                    ws.send(JSON.stringify({ type: 'join_error', error: 'Room is full (3/3)' }));
                    return;
                }
                if (room.state !== 'lobby') {
                    ws.send(JSON.stringify({ type: 'join_error', error: 'Game already in progress' }));
                    return;
                }

                room.addPlayer(ws);
                if (msg.name) {
                    room.playerNames.set(ws, msg.name);
                }
                currentRoom = room;

                const role = room.playerRoles.get(ws);
                ws.send(JSON.stringify({
                    type: 'room_joined',
                    roomCode: code,
                    playerIndex: role.playerIndex,
                }));

                room.broadcastLobbyState();
                console.log(`Player joined room ${code} (${room.players.length}/3)`);
                break;
            }

            // ---- Game Start ----
            case 'start_game': {
                if (!currentRoom || ws !== currentRoom.host) return;
                if (currentRoom.players.length < 2) return; // allow 2-3 players

                currentRoom.state = 'playing';
                currentRoom.weights = msg.weights || [40, 60, 80];

                // Collect player names to send with game start
                const playerNames = currentRoom.players.map((p, i) =>
                    currentRoom.playerNames.get(p) || `Player ${i + 1}`
                );

                currentRoom.broadcast({
                    type: 'game_start',
                    weights: currentRoom.weights,
                    names: playerNames,
                });

                console.log(`Room ${currentRoom.code} started game`);
                break;
            }

            // ---- Lobby Weight Sync ----
            case 'update_weights': {
                if (!currentRoom || ws !== currentRoom.host) return;
                currentRoom.weights = msg.weights || [40, 60, 80];
                currentRoom.broadcastLobbyState(); // Send updated weights to guests
                break;
            }

            // ---- Input (Guest → Host) ----
            case 'player_input': {
                if (!currentRoom) return;
                // Forward input to host
                if (currentRoom.host.readyState === 1) {
                    currentRoom.host.send(JSON.stringify({
                        type: 'remote_input',
                        playerIndex: currentRoom.playerRoles.get(ws)?.playerIndex,
                        input: msg.input,
                    }));
                }
                break;
            }

            // ---- State Sync (Host → Guests) ----
            case 'state_update': {
                if (!currentRoom || ws !== currentRoom.host) return;
                // Broadcast state to all guests
                currentRoom.broadcast({
                    type: 'state_update',
                    state: msg.state,
                }, ws); // exclude host
                break;
            }

            // ---- Game Events (Host → Guests) ----
            case 'game_event': {
                if (!currentRoom || ws !== currentRoom.host) return;
                currentRoom.broadcast({
                    type: 'game_event',
                    event: msg.event,
                }, ws);
                break;
            }

            // ---- Restart ----
            case 'restart': {
                if (!currentRoom) return;
                if (ws === currentRoom.host) {
                    currentRoom.broadcast({ type: 'restart' });
                } else {
                    // Guest requesting restart — forward to host
                    if (currentRoom.host.readyState === 1) {
                        currentRoom.host.send(JSON.stringify({ type: 'restart_request' }));
                    }
                }
                break;
            }
        }
    });

    ws.on('close', () => {
        if (currentRoom) {
            console.log(`Player disconnected from room ${currentRoom.code}`);
            currentRoom.removePlayer(ws);
            if (currentRoom.players.length === 0) {
                rooms.delete(currentRoom.code);
                console.log(`Room ${currentRoom.code} destroyed (empty)`);
            }
        }
    });

    ws.on('error', () => { });
});

// Cleanup stale rooms every 5 minutes
setInterval(() => {
    for (const [code, room] of rooms) {
        if (room.players.length === 0) {
            rooms.delete(code);
        }
    }
}, 300000);

const os = require('os');

function getLocalIp() {
    const interfaces = os.networkInterfaces();
    for (const name of Object.keys(interfaces)) {
        for (const iface of interfaces[name]) {
            if (iface.family === 'IPv4' && !iface.internal) {
                return iface.address;
            }
        }
    }
    return 'localhost';
}

server.listen(PORT, () => {
    const localIp = getLocalIp();
    console.log(`\n  🎮 Beneath the Surface`);
    console.log(`  Server running on http://localhost:${PORT}`);
    console.log(`  Join other players on the same network at: http://${localIp}:${PORT}`);
    console.log(`  (Note: All players must be on the same Wi-Fi/Network)\n`);
});
