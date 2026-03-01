// net.js — WebSocket client for multiplayer networking
export class NetClient {
    constructor() {
        this.ws = null;
        this.isConnected = false;
        this.isHost = false;
        this.playerIndex = -1;
        this.roomCode = '';

        // Callbacks
        this.onRoomCreated = null;
        this.onRoomJoined = null;
        this.onJoinError = null;
        this.onLobbyState = null;
        this.onGameStart = null;
        this.onRemoteInput = null;
        this.onStateUpdate = null;
        this.onGameEvent = null;
        this.onRestart = null;
        this.onRestartRequest = null;
        this.onRoomClosed = null;
        this.onDisconnect = null;

        // State sync throttle
        this.lastStateSend = 0;
        this.stateSendInterval = 1000 / 30; // 30Hz
    }

    connect() {
        return new Promise((resolve, reject) => {
            // Connect to same host the page was served from
            // Determine the WebSocket URL based on where the frontend is hosted
            let url = '';

            if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
                // If we are developing locally, connect to the local server
                url = 'ws://localhost:3000';
            } else {
                // Production: If we are on Vercel or anywhere else on the web, 
                // connect to the persistent Render backend
                url = 'wss://beneath.onrender.com';
            }

            try {
                this.ws = new WebSocket(url);
            } catch (e) {
                reject(e);
                return;
            }

            this.ws.onopen = () => {
                this.isConnected = true;
                resolve();
            };

            this.ws.onclose = () => {
                this.isConnected = false;
                if (this.onDisconnect) this.onDisconnect();
            };

            this.ws.onerror = (e) => {
                this.isConnected = false;
                reject(e);
            };

            this.ws.onmessage = (event) => {
                let msg;
                try {
                    msg = JSON.parse(event.data);
                } catch (e) {
                    return;
                }
                this.handleMessage(msg);
            };
        });
    }

    handleMessage(msg) {
        switch (msg.type) {
            case 'room_created':
                this.roomCode = msg.roomCode;
                this.playerIndex = msg.playerIndex;
                this.isHost = true;
                if (this.onRoomCreated) this.onRoomCreated(msg);
                break;

            case 'room_joined':
                this.roomCode = msg.roomCode;
                this.playerIndex = msg.playerIndex;
                this.isHost = false;
                if (this.onRoomJoined) this.onRoomJoined(msg);
                break;

            case 'join_error':
                if (this.onJoinError) this.onJoinError(msg.error);
                break;

            case 'lobby_state':
                if (this.onLobbyState) this.onLobbyState(msg);
                break;

            case 'game_start':
                if (this.onGameStart) this.onGameStart(msg);
                break;

            case 'remote_input':
                if (this.onRemoteInput) this.onRemoteInput(msg);
                break;

            case 'state_update':
                if (this.onStateUpdate) this.onStateUpdate(msg.state);
                break;

            case 'game_event':
                if (this.onGameEvent) this.onGameEvent(msg.event);
                break;

            case 'restart':
                if (this.onRestart) this.onRestart();
                break;

            case 'restart_request':
                if (this.onRestartRequest) this.onRestartRequest();
                break;

            case 'room_closed':
                if (this.onRoomClosed) this.onRoomClosed(msg.reason);
                break;
        }
    }

    send(msg) {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            this.ws.send(JSON.stringify(msg));
        }
    }

    createRoom(name) {
        this.send({ type: 'create_room', name });
    }

    joinRoom(code, name) {
        this.send({ type: 'join_room', roomCode: code, name });
    }

    startGame(weights) {
        this.send({ type: 'start_game', weights });
    }

    sendWeightsUpdate(weights) {
        this.send({ type: 'update_weights', weights });
    }

    // Send local player's input to host
    sendInput(input) {
        this.send({ type: 'player_input', input });
    }

    // Host broadcasts game state to all guests
    sendStateUpdate(state) {
        const now = performance.now();
        if (now - this.lastStateSend < this.stateSendInterval) return;
        this.lastStateSend = now;

        this.send({ type: 'state_update', state });
    }

    // Host broadcasts game events (death, victory, etc.)
    sendGameEvent(event) {
        this.send({ type: 'game_event', event });
    }

    sendRestart() {
        this.send({ type: 'restart' });
    }

    disconnect() {
        if (this.ws) {
            this.ws.close();
            this.ws = null;
        }
        this.isConnected = false;
    }
}
