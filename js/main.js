// main.js — Game loop with multiplayer networking integration
import { PhysicsWorld } from './physics/world.js';
import { Vector2D } from './physics/vector2d.js';
import { Input } from './input.js';
import { Trio } from './game/trio.js';
import { Level } from './game/level.js';
import { Renderer } from './render/renderer.js';
import { Camera } from './render/camera.js';
import { ParticleSystem } from './render/particles.js';
import { SelectionScreen } from './ui/selection.js';
import { AudioSystem } from './audio/audio.js';
import { NetClient } from './net/net.js';
import { spriteManager } from './render/sprites.js';

// Game states
const STATE = {
    LOBBY: 'lobby',
    SELECTION: 'selection',
    PLAYING: 'playing',
    DEAD: 'dead',
    VICTORY: 'victory',
};

class Game {
    constructor() {
        this.canvas = document.getElementById('gameCanvas');
        this.ctx = this.canvas.getContext('2d');

        this.resize();
        window.addEventListener('resize', () => this.resize());

        this.input = new Input();
        this.audio = new AudioSystem();
        this.renderer = new Renderer(this.canvas, this.ctx);
        this.camera = new Camera(this.canvas.width, this.canvas.height);
        this.particles = new ParticleSystem();
        this.selection = new SelectionScreen(this.canvas, this.ctx);
        this.net = new NetClient();

        // Mouse events
        this.canvas.addEventListener('click', (e) => this.handleClick(e));
        this.canvas.addEventListener('mousemove', (e) => this.handleMouseMove(e));

        // Keyboard events for lobby code input
        window.addEventListener('keydown', (e) => {
            if (this.state === STATE.LOBBY) {
                const result = this.selection.handleKeyDown(e.key);
                if (result) this.handleUIAction(result);
            }
        });

        // Game state
        this.state = STATE.LOBBY;
        this.world = null;
        this.trio = null;
        this.level = null;
        this.playerWeights = [40, 60, 80];

        // Death/victory animation
        this.deathAlpha = 0;
        this.victoryAlpha = 0;
        this.deathTimer = 0;
        this.imbalanceDeathTimer = 0;

        // Hint system
        this.hintText = '';
        this.hintAlpha = 0;
        this.hintTimer = 0;
        this.lastSection = -1;

        // Timing
        this.fixedDt = 1 / 60;
        this.accumulator = 0;
        this.lastTime = 0;
        this.frameCount = 0;

        // Audio triggers
        this.prevGrounded = {};
        this.ropeCreakCooldown = 0;

        // Networking state
        this.remoteInputs = {}; // playerIndex → input
        this.isMultiplayer = true;

        // Network throttle timers (reduce message flooding)
        this.lastInputSendTime = 0;
        this.lastStateBroadcastTime = 0;
        this.inputSendInterval = 50;    // ms — send input at ~20Hz
        this.stateBroadcastInterval = 66; // ms — broadcast state at ~15Hz

        // Load character sprites
        spriteManager.load();

        this.setupNetworkCallbacks();
    }

    resize() {
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
        if (this.camera) {
            this.camera.resize(this.canvas.width, this.canvas.height);
        }
    }

    // ========================
    // Network Callbacks
    // ========================

    setupNetworkCallbacks() {
        this.net.onRoomCreated = (msg) => {
            this.selection.isHost = true;
            this.selection.playerIndex = msg.playerIndex;
            this.selection.roomCode = msg.roomCode;
            this.selection.lobbyMode = 'waiting';
        };

        this.net.onRoomJoined = (msg) => {
            this.selection.isHost = false;
            this.selection.playerIndex = msg.playerIndex;
            this.selection.roomCode = msg.roomCode;
            this.selection.lobbyMode = 'waiting';
            this.selection.joinError = '';
        };

        this.net.onJoinError = (error) => {
            this.selection.joinError = error;
            this.selection.lobbyMode = 'joining';
        };

        this.net.onLobbyState = (data) => {
            this.selection.setLobbyState(data);
            if (data.weights) {
                for (let i = 0; i < 3; i++) {
                    this.selection.slots[i].weight = data.weights[i];
                }
            }
        };

        this.net.onGameStart = (msg) => {
            // Guest receives game start from host
            if (!this.net.isHost) {
                this.playerWeights = msg.weights;
                // Store names from server so initiateGame can use them
                if (msg.names) {
                    this.serverPlayerNames = msg.names;
                }
                this.initiateGame();
            }
        };

        this.net.onRemoteInput = (msg) => {
            // Host receives input from a guest
            // MERGE instead of replace: preserve one-shot flags (jump, swap)
            // that might arrive between physics ticks and get overwritten
            const existing = this.remoteInputs[msg.playerIndex];
            if (existing) {
                this.remoteInputs[msg.playerIndex] = {
                    horizontal: msg.input.horizontal,  // always use latest
                    jump: existing.jump || msg.input.jump,  // preserve true until consumed
                    swapLeft: existing.swapLeft || msg.input.swapLeft,
                    swapRight: existing.swapRight || msg.input.swapRight,
                };
            } else {
                this.remoteInputs[msg.playerIndex] = msg.input;
            }
        };

        this.net.onStateUpdate = (state) => {
            // Guest receives state from host
            if (!this.net.isHost && this.trio) {
                this.applyRemoteState(state);
            }
        };

        this.net.onGameEvent = (event) => {
            // Guest receives game event from host
            if (event.type === 'death') {
                this.state = STATE.DEAD;
                this.deathAlpha = 0;
                this.deathTimer = 0;
                this.audio.playDeath();
                this.camera.shake(8, 0.5);
            } else if (event.type === 'victory') {
                this.state = STATE.VICTORY;
                this.victoryAlpha = 0;
            } else if (event.type === 'checkpoint') {
                this.level.currentCheckpoint = event.checkpoint;
            }
        };

        this.net.onRestart = () => {
            this.restartFromCheckpoint();
        };

        this.net.onRestartRequest = () => {
            // Host received restart request from a guest
            if (this.state === STATE.DEAD) {
                this.restartFromCheckpoint();
                this.net.sendRestart();
            }
        };

        this.net.onRoomClosed = (reason) => {
            this.state = STATE.LOBBY;
            this.selection.lobbyMode = 'menu';
            this.selection.joinError = reason || 'Room closed';
        };

        this.net.onDisconnect = () => {
            if (this.state === STATE.PLAYING || this.state === STATE.DEAD) {
                // Try to keep playing — show disconnect notice
                this.showHint('Connection lost — playing offline', 5);
            }
        };
    }

    // ========================
    // UI Handling
    // ========================

    handleClick(e) {
        const rect = this.canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;

        this.audio.init();
        this.audio.resume();

        if (this.state === STATE.LOBBY || this.state === STATE.SELECTION) {
            const result = this.selection.handleClick(x, y);
            if (result) this.handleUIAction(result);
        }
    }

    handleMouseMove(e) {
        const rect = this.canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;

        if (this.state === STATE.LOBBY || this.state === STATE.SELECTION) {
            this.selection.handleMouseMove(x, y);
        }
    }

    async handleUIAction(result) {
        switch (result.action) {
            case 'create':
                try {
                    this.selection.lobbyMode = 'creating';
                    await this.net.connect();
                    this.net.createRoom(result.name);
                } catch (e) {
                    this.selection.joinError = 'Failed to connect to server';
                    this.selection.lobbyMode = 'menu';
                }
                break;

            case 'join':
                this.selection.lobbyMode = 'joining';
                this.selection.joinCodeInput = '';
                this.selection.joinError = '';
                break;

            case 'submitJoin':
                try {
                    if (!this.net.isConnected) {
                        await this.net.connect();
                    }
                    this.net.joinRoom(this.selection.joinCodeInput, result.name);
                } catch (e) {
                    this.selection.joinError = 'Failed to connect to server';
                }
                break;

            case 'back':
                this.selection.lobbyMode = 'menu';
                break;

            case 'startGame':
                // Host moves everyone to character selection
                this.selection.goToSelection();
                this.state = STATE.SELECTION;
                // Guests get lobby update which transitions them too
                this.net.send({ type: 'game_event', event: { type: 'go_to_selection' } });
                break;

            case 'beginDescent':
                if (this.selection.isValid()) {
                    this.playerWeights = this.selection.getWeights();
                    // Extract player names from lobby for both host and server broadcast
                    this.serverPlayerNames = [0, 1, 2].map(i => {
                        const player = this.selection.players.find(p => p.index === i);
                        return player ? player.name : `Player ${i + 1}`;
                    });
                    // Notify guests to start game
                    this.net.startGame(this.playerWeights);
                    this.initiateGame();
                }
                break;

            case 'weightUpdated':
                // Broadcast weight change to server (which updates lobby state)
                if (this.net.isHost) {
                    this.net.sendWeightsUpdate(this.selection.getWeights());
                }
                break;
        }
    }

    // ========================
    // Game Lifecycle
    // ========================

    initiateGame() {
        this.world = new PhysicsWorld();
        this.level = new Level();

        const spawn = this.level.spawnPosition;

        // Extract names — prefer server-provided names, fall back to lobby data
        let names;
        if (this.serverPlayerNames && this.serverPlayerNames.length >= 2) {
            names = this.serverPlayerNames;
        } else {
            names = [0, 1, 2].map(i => {
                const player = this.selection.players.find(p => p.index === i);
                return player ? player.name : `Player ${i + 1}`;
            });
        }

        this.trio = new Trio(this.world, this.playerWeights, names, spawn);
        this.world.setPlatforms(this.level.getAllCollisionPlatforms());

        this.audio.startAmbient();

        this.deathAlpha = 0;
        this.victoryAlpha = 0;
        this.deathTimer = 0;
        this.imbalanceDeathTimer = 0;
        this.particles.clear();
        this.prevGrounded = {};
        this.remoteInputs = {};
        this.camera.position = spawn.clone();

        this.state = STATE.PLAYING;
        this.selection.startTransition();
        this.showHint('← → Move  •  SPACE Jump  •  Q/E Swap Positions', 5);
    }

    showHint(text, duration) {
        this.hintText = text;
        this.hintAlpha = 1;
        this.hintTimer = duration;
    }

    restartFromCheckpoint() {
        const spawn = this.level.getActiveCheckpoint();
        const names = [0, 1, 2].map(i => {
            const player = this.selection.players.find(p => p.index === i);
            return player ? player.name : `Player ${i + 1}`;
        });
        this.trio.reset(spawn, this.playerWeights, names);
        this.deathAlpha = 0;
        this.deathTimer = 0;
        this.imbalanceDeathTimer = 0;
        this.particles.clear();
        this.state = STATE.PLAYING;
        this.camera.position = spawn.clone();
    }

    // ========================
    // State Sync
    // ========================

    // Host: pack current state → send to guests
    broadcastState() {
        if (!this.net.isHost || !this.trio) return;

        const state = {
            chars: this.trio.characters.map(c => ({
                px: Math.round(c.position.x * 10) / 10,
                py: Math.round(c.position.y * 10) / 10,
                vx: Math.round(c.velocity.x * 10) / 10,
                vy: Math.round(c.velocity.y * 10) / 10,
                g: c.grounded ? 1 : 0,
            })),
            tensions: [
                Math.round(this.trio.ropes[0].tensionSmoothed * 10) / 10,
                Math.round(this.trio.ropes[1].tensionSmoothed * 10) / 10,
            ],
            gameState: this.state,
            checkpoint: this.level.currentCheckpoint,
        };

        this.net.sendStateUpdate(state);
    }

    // Guest: apply received state from host
    applyRemoteState(state) {
        if (!this.trio || !state.chars) return;

        for (let i = 0; i < 3 && i < state.chars.length; i++) {
            const c = this.trio.characters[i];
            const s = state.chars[i];

            // Interpolate toward received position
            c.position.x += (s.px - c.position.x) * 0.3;
            c.position.y += (s.py - c.position.y) * 0.3;
            c.velocity.x = s.vx;
            c.velocity.y = s.vy;
            c.grounded = s.g === 1;
        }

        if (state.tensions) {
            this.trio.ropes[0].tensionSmoothed = state.tensions[0];
            this.trio.ropes[1].tensionSmoothed = state.tensions[1];
        }

        if (state.checkpoint !== undefined) {
            this.level.currentCheckpoint = state.checkpoint;
        }
    }

    // ========================
    // Input Collection
    // ========================

    getIndependentInputs() {
        const local = {
            horizontal: this.input.getHorizontal(),
            jump: this.input.wantsJump(),
            swapLeft: this.input.wantsSwapLeft(),
            swapRight: this.input.wantsSwapRight(),
        };

        const inputs = [null, null, null];
        const isOnline = this.net.isConnected;

        // Map local input to our assigned index
        const myIndex = isOnline ? this.selection.playerIndex : 0;
        inputs[myIndex] = local;

        // If host, gather remote inputs
        if (this.net.isHost || !isOnline) {
            if (this.net.isHost) {
                for (const [idxStr, remoteInput] of Object.entries(this.remoteInputs)) {
                    if (remoteInput) inputs[parseInt(idxStr)] = { ...remoteInput };
                }

                // Clear one-shot inputs after reading
                for (const idx of Object.keys(this.remoteInputs)) {
                    if (this.remoteInputs[idx]) {
                        this.remoteInputs[idx].jump = false;
                        this.remoteInputs[idx].swapLeft = false;
                        this.remoteInputs[idx].swapRight = false;
                    }
                }
            }
            return inputs;
        }

        // If guest, send input to host (throttled, except for one-shot actions)
        if (!this.net.isHost && isOnline) {
            const now = performance.now();
            const hasOneShot = local.jump || local.swapLeft || local.swapRight;
            if (hasOneShot || (now - this.lastInputSendTime) >= this.inputSendInterval) {
                this.net.sendInput(local);
                this.lastInputSendTime = now;
            }
        }

        return inputs;
    }

    // ========================
    // Update Loop
    // ========================

    update(dt) {
        this.frameCount++;

        if (this.state === STATE.LOBBY) {
            this.selection.update(dt);

            // Check if a game_event moved us to selection
            // (handled via onGameEvent callback)
            return;
        }

        if (this.state === STATE.SELECTION) {
            const done = this.selection.update(dt);
            // Transition handled by initiateGame
            return;
        }

        if (this.state === STATE.DEAD) {
            this.deathAlpha = Math.min(1, this.deathAlpha + dt * 2);
            this.deathTimer += dt;
            if (this.deathTimer > 1 && this.input.wantsJump()) {
                if (this.net.isHost) {
                    this.restartFromCheckpoint();
                    this.net.sendRestart();
                } else {
                    this.net.sendRestart();
                }
            }
            return;
        }

        if (this.state === STATE.VICTORY) {
            this.victoryAlpha = Math.min(1, this.victoryAlpha + dt * 0.5);
            return;
        }

        // === PLAYING STATE ===

        const isHost = this.net.isHost || !this.net.isConnected;
        const inputs = this.getIndependentInputs();

        // Physics runs on host (or in single player)
        if (isHost) {
            // Apply independent per-player inputs
            const actions = this.trio.processInputs(inputs);

            if (actions.jumpTriggered) {
                this.audio.playJump(this.trio.totalMass);
                this.particles.emitJumpBurst(this.trio.centerOfMass.x, this.trio.centerOfMass.y + 20);
                this.net.sendGameEvent({ type: 'jump' });
            }

            if (actions.swapDir !== 0) {
                this.audio.playSwap();
                this.net.sendGameEvent({ type: 'swap', dir: actions.swapDir });
            }

            // Update level
            this.level.update(dt, this.trio.characters);

            // Wind forces
            for (const wind of this.level.windZones) {
                for (const char of this.trio.characters) {
                    if (this.world.collisionSystem.isInZone(char, wind)) {
                        const force = wind.getForceAtTime();
                        const windMultiplier = 1.0 + ((70 - char.mass) / 40); // Lighter = more wind
                        char.applyForce(force.scale(windMultiplier));
                    }
                }
                this.particles.emitWindStreaks(wind);
            }

            // Update collision platforms
            this.world.setPlatforms(this.level.getAllCollisionPlatforms());

            // Physics step
            this.world.step(this.fixedDt);

            // Death check
            if (this.trio.checkDeath(this.level.deathY)) {
                this.state = STATE.DEAD;
                this.audio.playDeath();
                this.camera.shake(8, 0.5);
                this.net.sendGameEvent({ type: 'death' });
                return;
            }

            // Imbalance death
            const imbalance = this.trio.imbalance;
            if (imbalance > 0.95 && this.trio.allGrounded) {
                this.imbalanceDeathTimer += dt;
                if (this.imbalanceDeathTimer > 3.0) {
                    this.state = STATE.DEAD;
                    this.audio.playDeath();
                    this.camera.shake(10, 0.5);
                    this.net.sendGameEvent({ type: 'death' });
                    return;
                }
            } else {
                this.imbalanceDeathTimer = 0;
            }

            // Checkpoint
            const com = this.trio.centerOfMass;
            const prevCheckpoint = this.level.currentCheckpoint;
            this.level.updateCheckpoint(com.x);
            if (this.level.currentCheckpoint !== prevCheckpoint) {
                this.net.sendGameEvent({ type: 'checkpoint', checkpoint: this.level.currentCheckpoint });
            }

            // Victory check
            if (this.level.isLevelComplete(com.x)) {
                this.state = STATE.VICTORY;
                this.net.sendGameEvent({ type: 'victory' });
            }

            // Broadcast state to guests (throttled to ~15Hz)
            const now = performance.now();
            if ((now - this.lastStateBroadcastTime) >= this.stateBroadcastInterval) {
                this.broadcastState();
                this.lastStateBroadcastTime = now;
            }

        } else {
            // Guest: limited local updates (level visuals, wind particles)
            this.level.update(dt, this.trio.characters);

            for (const wind of this.level.windZones) {
                this.particles.emitWindStreaks(wind);
            }

            // Guest run physics lightly for interpolation smoothness
            this.world.setPlatforms(this.level.getAllCollisionPlatforms());
        }

        // === Shared audio/visual feedback (both host and guest) ===

        // Landing detection
        for (const char of this.trio.characters) {
            const wasGrounded = this.prevGrounded[char.label];
            if (char.grounded && !wasGrounded) {
                const impactSpeed = Math.abs(char.prevPosition.y - char.position.y) / dt;
                this.audio.playImpact(char.mass, impactSpeed);
                this.particles.emitLandingDust(char.position.x, char.position.y + char.height / 2, impactSpeed / 200);
            }
            this.prevGrounded[char.label] = char.grounded;
        }

        // Rope tension audio
        this.ropeCreakCooldown = Math.max(0, this.ropeCreakCooldown - dt);
        if (this.trio.maxTension > 8 && this.ropeCreakCooldown <= 0) {
            this.audio.playRopeCreak(this.trio.maxTension);
            this.ropeCreakCooldown = 0.3;

            for (const rope of this.trio.ropes) {
                if (rope.tensionSmoothed > 10) {
                    const mid = rope.getMidpoint();
                    this.particles.emitRopeStrain(mid.x, mid.y);
                }
            }
        }

        // Imbalance feedback
        const imbalance = this.trio.imbalance;
        if (imbalance > 0.6) {
            this.camera.shake(imbalance * 3, 0.1);
        }
        if (imbalance > 0.8) {
            this.world.setSlowMotion(0.7, 0.3);
        }

        // Camera
        const com = this.trio.centerOfMass;
        const spread = this.trio.characters[0].position.distance(this.trio.characters[2].position);
        this.camera.follow(com, spread);
        this.camera.update(dt);

        // Section hints
        const section = this.level.currentCheckpoint;
        if (section !== this.lastSection) {
            this.lastSection = section;
            if (section === 1) this.showHint('Weight shifts the center of mass. Use Q/E to swap positions.', 4);
            if (section === 2) this.showHint('The rope binds all. One falls, all fall.', 3);
            if (section === 3) this.showHint('Trust the weight. Trust each other.', 3);
        }

        // Hint fade
        if (this.hintTimer > 0) {
            this.hintTimer -= dt;
            if (this.hintTimer <= 1) {
                this.hintAlpha = Math.max(0, this.hintTimer);
            }
        }

        // Particles
        this.particles.emitAmbient(com.x, com.y, this.canvas.width, this.canvas.height);
        this.particles.update(dt);
    }

    // ========================
    // Render
    // ========================

    render() {
        const ctx = this.ctx;

        if (this.state === STATE.LOBBY || this.state === STATE.SELECTION) {
            this.selection.render();
            return;
        }

        this.renderer.clear();
        this.renderer.renderBackground(this.camera);
        this.camera.applyTransform(ctx);

        // Wind zones
        for (const wind of this.level.windZones) {
            this.renderer.renderWindZone(wind);
        }

        // Platforms
        for (const platform of this.level.platforms) {
            this.renderer.renderPlatform(platform);
        }

        // Pendulums
        for (const pend of this.level.pendulums) {
            this.renderer.renderPendulum(pend);
        }

        // Checkpoints
        for (let i = 0; i < this.level.checkpoints.length; i++) {
            this.renderer.renderCheckpoint(this.level.checkpoints[i], i < this.level.currentCheckpoint);
        }

        // Particles
        this.particles.render(ctx);

        // Ropes
        this.renderer.renderRope(this.trio.characters[0], this.trio.characters[1], this.trio.ropes[0]);
        this.renderer.renderRope(this.trio.characters[1], this.trio.characters[2], this.trio.ropes[1]);

        // Characters
        for (const char of this.trio.characters) {
            this.renderer.renderCharacter(char);
        }

        // UI overlays
        this.camera.resetTransform(ctx);

        this.renderer.renderImbalanceWarning(this.trio.imbalance);

        if (this.hintAlpha > 0) {
            this.renderer.renderHintText(this.hintText, this.hintAlpha);
        }

        // Room code HUD (during gameplay)
        if (this.net.isConnected && this.net.roomCode) {
            ctx.fillStyle = 'rgba(176, 190, 197, 0.25)';
            ctx.font = '11px monospace';
            ctx.textAlign = 'left';
            ctx.fillText(`Room: ${this.net.roomCode}`, 15, 25);

            ctx.fillStyle = 'rgba(176, 190, 197, 0.2)';
            ctx.font = '10px Inter, sans-serif';
            ctx.fillText(this.net.isHost ? 'Host' : `Player ${this.net.playerIndex + 1}`, 15, 40);
        }

        if (this.state === STATE.DEAD) {
            this.renderer.renderDeathOverlay(this.deathAlpha);
        }

        if (this.state === STATE.VICTORY) {
            this.renderer.renderVictoryOverlay(this.victoryAlpha);
        }
    }

    // ========================
    // Game Loop
    // ========================

    loop(timestamp) {
        if (this.lastTime === 0) this.lastTime = timestamp;
        const dt = Math.min((timestamp - this.lastTime) / 1000, 0.05);
        this.lastTime = timestamp;

        this.renderer.updateTime(dt);

        this.accumulator += dt;
        while (this.accumulator >= this.fixedDt) {
            this.update(this.fixedDt);
            this.accumulator -= this.fixedDt;
        }

        this.render();
        this.input.flush();

        requestAnimationFrame((t) => this.loop(t));
    }

    start() {
        // Also handle game_event for selection sync (guest side)
        this.net.onGameEvent = (event) => {
            if (event.type === 'death') {
                this.state = STATE.DEAD;
                this.deathAlpha = 0;
                this.deathTimer = 0;
                this.audio.playDeath();
                this.camera.shake(8, 0.5);
            } else if (event.type === 'victory') {
                this.state = STATE.VICTORY;
                this.victoryAlpha = 0;
            } else if (event.type === 'checkpoint') {
                if (this.level) this.level.currentCheckpoint = event.checkpoint;
            } else if (event.type === 'go_to_selection') {
                this.selection.goToSelection();
                this.state = STATE.SELECTION;
            } else if (event.type === 'jump') {
                if (!this.net.isHost && this.trio) {
                    this.audio.playJump(this.trio.totalMass);
                    this.particles.emitJumpBurst(this.trio.centerOfMass.x, this.trio.centerOfMass.y + 20);
                }
            } else if (event.type === 'swap') {
                if (!this.net.isHost && this.trio) {
                    this.trio.swapPositions(event.dir);
                    this.audio.playSwap();
                }
            }
        };

        requestAnimationFrame((t) => this.loop(t));
    }
}

// Boot
window.addEventListener('DOMContentLoaded', () => {
    const game = new Game();
    game.start();
});
