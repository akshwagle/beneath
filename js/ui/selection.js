// selection.js — Lobby + character selection screen for multiplayer
import { STYLES } from '../game/character.js';
import { spriteManager } from '../render/sprites.js';

export class SelectionScreen {
    constructor(canvas, ctx) {
        this.canvas = canvas;
        this.ctx = ctx;

        // Lobby state
        this.lobbyMode = 'menu'; // menu | creating | joining | waiting | selecting
        this.roomCode = '';
        this.joinCodeInput = '';
        this.playerNameInput = '';
        this.joinError = '';
        this.playerCount = 0;
        this.players = [];
        this.isHost = false;
        this.playerIndex = -1;

        // Character selection (weights: 30kg - 80kg)
        this.slots = [
            { weight: 40, x: 0, y: 0 },
            { weight: 60, x: 0, y: 0 },
            { weight: 80, x: 0, y: 0 },
        ];
        this.hoveredSlot = -1;

        // Animation
        this.animTime = 0;
        this.transitioning = false;
        this.transitionAlpha = 0;

        // Button regions (computed during render)
        this.buttons = {};

        // Load underwater background image
        this.bgImage = new Image();
        this.bgImage.src = '/assets/underwater_bg.jpg';
        this.bgLoaded = false;
        this.bgImage.onload = () => { this.bgLoaded = true; };

        // Background bubbles
        this.bgBubbles = [];
        for (let i = 0; i < 50; i++) {
            this.bgBubbles.push({
                x: Math.random() * 2000,
                y: Math.random() * 800 - 200,
                size: 2 + Math.random() * 4,
                brightness: 0.3 + Math.random() * 0.5,
                speed: 0.1 + Math.random() * 0.3,
                wobbleSpeed: 1 + Math.random() * 2,
                wobbleSize: 20 + Math.random() * 30
            });
        }
    }

    isValid() {
        const weights = this.slots.map(s => s.weight);
        return new Set(weights).size === 3;
    }

    getWeights() {
        return this.slots.map(s => s.weight);
    }

    adjustWeight(index, delta) {
        if (!this.isHost) return;
        let w = this.slots[index].weight + delta * 5;
        if (w < 30) w = 30;
        if (w > 80) w = 80;
        this.slots[index].weight = w;
    }

    setLobbyState(data) {
        this.playerCount = data.playerCount;
        this.players = data.players;
        this.roomCode = data.roomCode;
        if (this.lobbyMode === 'creating' || this.lobbyMode === 'joining') {
            this.lobbyMode = 'waiting';
        }
    }

    goToSelection() {
        this.lobbyMode = 'selecting';
    }

    update(dt) {
        this.animTime += dt;
        if (this.transitioning) {
            this.transitionAlpha += dt * 1.5;
            if (this.transitionAlpha >= 1) return true;
        }
        return false;
    }

    startTransition() {
        this.transitioning = true;
        this.transitionAlpha = 0;
    }

    render() {
        const ctx = this.ctx;
        const w = this.canvas.width;
        const h = this.canvas.height;

        this.buttons = {};

        // Background
        if (this.bgLoaded) {
            // Stretch the vertical background to fit the screen
            ctx.drawImage(this.bgImage, 0, 0, w, h);

            // Subtle blue tint to blend UI better
            ctx.fillStyle = 'rgba(0, 40, 80, 0.4)';
            ctx.fillRect(0, 0, w, h);
        } else {
            const gradient = ctx.createLinearGradient(0, 0, 0, h);
            gradient.addColorStop(0, '#0288D1');
            gradient.addColorStop(0.5, '#0277BD');
            gradient.addColorStop(1, '#01579B');
            ctx.fillStyle = gradient;
            ctx.fillRect(0, 0, w, h);
        }

        // Ambient bubbles
        for (const star of this.bgBubbles) {
            const sx = star.x % w;
            star.y -= star.speed * 10;
            if (star.y < -100) star.y = h + 100;

            const wobble = Math.sin(this.animTime * star.wobbleSpeed) * star.wobbleSize;
            const finalX = sx + wobble;

            ctx.globalAlpha = star.brightness;
            ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
            ctx.lineWidth = 1;

            ctx.beginPath();
            ctx.arc(finalX, star.y, star.size, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
            ctx.beginPath();
            ctx.arc(finalX - star.size * 0.3, star.y - star.size * 0.3, star.size * 0.2, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;

        // Title
        const titlePulse = Math.sin(this.animTime * 1.5) * 0.1 + 0.9;
        ctx.fillStyle = `rgba(255, 213, 79, ${titlePulse})`;
        ctx.font = 'bold 54px Inter, sans-serif'; // Bolder and larger
        ctx.textAlign = 'center';

        ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
        ctx.shadowBlur = 8;
        ctx.shadowOffsetX = 2;
        ctx.shadowOffsetY = 2;

        ctx.fillText('Echoes from Below', w / 2, h * 0.12);

        ctx.fillStyle = 'rgba(255, 255, 255, 0.9)'; // Brighter subtitle
        ctx.font = '16px Inter, sans-serif';
        ctx.shadowBlur = 4;
        ctx.fillText('Three souls. One rope. Choose your burden.', w / 2, h * 0.18);

        // Reset shadows
        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;

        switch (this.lobbyMode) {
            case 'menu': this.renderMenu(ctx, w, h); break;
            case 'creating': this.renderWaiting(ctx, w, h, 'Creating room...'); break;
            case 'joining': this.renderJoinInput(ctx, w, h); break;
            case 'waiting': this.renderLobby(ctx, w, h); break;
            case 'selecting': this.renderSelection(ctx, w, h); break;
        }

        // Transition overlay
        if (this.transitioning) {
            ctx.fillStyle = `rgba(0, 0, 0, ${this.transitionAlpha})`;
            ctx.fillRect(0, 0, w, h);
        }
    }

    renderWaiting(ctx, w, h, message) {
        const centerY = h * 0.45;

        // Animated loading message
        const dots = '.'.repeat(1 + Math.floor(this.animTime * 2) % 3);
        ctx.fillStyle = 'rgba(255, 213, 79, 0.8)';
        ctx.font = '20px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(message + dots, w / 2, centerY);

        // Spinning ring
        const ringX = w / 2;
        const ringY = centerY + 50;
        const ringRadius = 18;
        ctx.strokeStyle = 'rgba(255, 213, 79, 0.3)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(ringX, ringY, ringRadius, 0, Math.PI * 2);
        ctx.stroke();

        const startAngle = this.animTime * 4;
        ctx.strokeStyle = 'rgba(255, 213, 79, 0.9)';
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(ringX, ringY, ringRadius, startAngle, startAngle + Math.PI * 0.8);
        ctx.stroke();
        ctx.lineCap = 'butt';
    }

    renderMenu(ctx, w, h) {
        const centerY = h * 0.45;

        // Player Name Input Display
        ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
        ctx.font = 'bold 18px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Enter Your Name', w / 2, centerY - 80);

        const nameW = 260;
        const nameH = 48;
        const nameX = w / 2 - nameW / 2;
        const nameY = centerY - 65;

        // Sea-glass background
        ctx.fillStyle = 'rgba(0, 80, 100, 0.6)';
        ctx.strokeStyle = 'rgba(77, 208, 225, 0.9)'; // Bright cyan, more opaque
        ctx.lineWidth = 3; // Thicker border
        ctx.beginPath();
        ctx.roundRect(nameX, nameY, nameW, nameH, 12);
        ctx.fill();
        ctx.stroke();

        // Algae / Seaweed draping over corners
        this.renderAlgaeGarland(ctx, nameX, nameY, nameW, nameH);

        ctx.fillStyle = '#FFFFFF';
        ctx.font = '18px Inter, sans-serif';
        ctx.textAlign = 'center';
        const displayName = this.playerNameInput + (Math.sin(this.animTime * 3) > 0 ? '│' : ' ');
        ctx.fillText(displayName || (Math.sin(this.animTime * 3) > 0 ? '│' : ''), w / 2, nameY + 30);

        // Create Room button
        const canSubmit = this.playerNameInput.trim().length > 0;
        this.renderButton(ctx, 'create', w / 2, centerY, 260, 54, 'Create Room', canSubmit);

        // Join Room button
        this.renderButton(ctx, 'join', w / 2, centerY + 80, 260, 54, 'Join Room', canSubmit);

        // Instructions
        ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
        ctx.font = '13px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Create a room and share the code with 2 other players', w / 2, centerY + 160);
        ctx.fillText('Each player controls the trio from their own computer', w / 2, centerY + 180);
    }

    renderJoinInput(ctx, w, h) {
        const centerY = h * 0.4;

        ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
        ctx.font = 'bold 20px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Enter Room Code', w / 2, centerY - 30);

        // Text input display
        const inputW = 260;
        const inputH = 56;
        const inputX = w / 2 - inputW / 2;
        const inputY = centerY;

        // Sea-glass background
        ctx.fillStyle = 'rgba(0, 80, 100, 0.6)';
        ctx.strokeStyle = 'rgba(77, 208, 225, 0.9)'; // Bright cyan, more opaque
        ctx.lineWidth = 3; // Thicker border
        ctx.beginPath();
        ctx.roundRect(inputX, inputY, inputW, inputH, 12);
        ctx.fill();
        ctx.stroke();

        // Algae / Seaweed draping over corners
        this.renderAlgaeGarland(ctx, inputX, inputY, inputW, inputH);

        // Code text
        ctx.fillStyle = '#FFD54F';
        ctx.font = 'bold 28px monospace';
        ctx.textAlign = 'center';
        const displayCode = this.joinCodeInput + (Math.sin(this.animTime * 3) > 0 ? '│' : ' ');
        ctx.fillText(displayCode, w / 2, inputY + 37);

        this.buttons['input'] = { x: inputX, y: inputY, w: inputW, h: inputH };

        // Join button
        this.renderButton(ctx, 'submitJoin', w / 2, inputY + inputH + 40, 200, 48, 'Join', this.joinCodeInput.length >= 4);

        // Back button
        this.renderButton(ctx, 'back', w / 2, inputY + inputH + 110, 120, 40, '← Back', true, true);

        // Error message
        if (this.joinError) {
            ctx.fillStyle = 'rgba(239, 83, 80, 0.8)';
            ctx.font = '13px Inter, sans-serif';
            ctx.fillText(this.joinError, w / 2, inputY + inputH + 170);
        }

        // Keyboard hint
        ctx.fillStyle = 'rgba(176, 190, 197, 0.35)';
        ctx.font = '11px Inter, sans-serif';
        ctx.fillText('Type the 6-character code shown on the host\'s screen', w / 2, h - 40);
    }

    renderLobby(ctx, w, h) {
        const centerY = h * 0.32;

        // Room code display
        ctx.fillStyle = 'rgba(176, 190, 197, 0.6)';
        ctx.font = '14px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('ROOM CODE', w / 2, centerY);

        ctx.fillStyle = '#FFD54F';
        ctx.font = 'bold 48px monospace';
        ctx.fillText(this.roomCode, w / 2, centerY + 55);

        ctx.fillStyle = 'rgba(176, 190, 197, 0.4)';
        ctx.font = '12px Inter, sans-serif';
        ctx.fillText('Share this code with other players', w / 2, centerY + 80);

        // Player slots
        const slotY = centerY + 120;
        const slotWidth = 180;
        const spacing = 30;
        const totalW = slotWidth * 3 + spacing * 2;
        const startX = (w - totalW) / 2;

        for (let i = 0; i < 3; i++) {
            const x = startX + i * (slotWidth + spacing);
            const filled = i < this.playerCount;
            const isMe = i === this.playerIndex;

            // Slot card
            ctx.fillStyle = filled ? 'rgba(30, 50, 30, 0.6)' : 'rgba(30, 30, 50, 0.4)';
            ctx.strokeStyle = isMe ? 'rgba(255, 213, 79, 0.6)' :
                filled ? 'rgba(76, 175, 80, 0.4)' : 'rgba(100, 100, 140, 0.2)';
            ctx.lineWidth = isMe ? 2 : 1;
            ctx.beginPath();
            ctx.roundRect(x, slotY, slotWidth, 80, 10);
            ctx.fill();
            ctx.stroke();

            // Player label
            ctx.fillStyle = filled ? 'rgba(255, 255, 255, 0.9)' : 'rgba(100, 100, 140, 0.5)';
            ctx.font = filled ? 'bold 16px Inter, sans-serif' : '14px Inter, sans-serif';
            ctx.textAlign = 'center';

            if (filled) {
                const name = this.players[i]?.name || `Player ${i + 1}`;
                ctx.fillText(name, x + slotWidth / 2, slotY + 35);

                if (isMe) {
                    ctx.fillStyle = 'rgba(255, 213, 79, 0.7)';
                    ctx.font = '11px Inter, sans-serif';
                    ctx.fillText('(You)', x + slotWidth / 2, slotY + 55);
                }
                if (this.players[i]?.isHost) {
                    ctx.fillStyle = 'rgba(255, 213, 79, 0.5)';
                    ctx.font = '10px Inter, sans-serif';
                    ctx.fillText('★ Host', x + slotWidth / 2, slotY + 70);
                }
            } else {
                ctx.fillText('Waiting...', x + slotWidth / 2, slotY + 40);

                // Pulsing dots
                const dots = '.'.repeat(1 + Math.floor(this.animTime * 2) % 3);
                ctx.fillText(dots, x + slotWidth / 2, slotY + 58);
            }
        }

        // Status
        const statusY = slotY + 110;
        ctx.fillStyle = 'rgba(176, 190, 197, 0.6)';
        ctx.font = '14px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`${this.playerCount}/3 Players Connected`, w / 2, statusY);

        // Start button (host only, 2+ players)
        if (this.isHost && this.playerCount >= 2) {
            this.renderButton(ctx, 'startGame', w / 2, statusY + 50, 220, 52,
                this.playerCount === 3 ? 'Begin Descent' : `Start with ${this.playerCount} Players`, true);
        } else if (!this.isHost) {
            ctx.fillStyle = 'rgba(176, 190, 197, 0.4)';
            ctx.font = '13px Inter, sans-serif';
            ctx.fillText('Waiting for host to start...', w / 2, statusY + 60);
        } else {
            ctx.fillStyle = 'rgba(176, 190, 197, 0.3)';
            ctx.font = '13px Inter, sans-serif';
            ctx.fillText('Need at least 2 players to start', w / 2, statusY + 60);
        }
    }

    renderSelection(ctx, w, h) {
        const slotWidth = 180;
        const slotHeight = 280;
        const spacing = 40;
        const totalWidth = slotWidth * 3 + spacing * 2;
        const startX = (w - totalWidth) / 2;
        const slotY = h * 0.28;

        const labels = ['Front', 'Middle', 'Back'];

        // If host, show instruction
        if (this.isHost) {
            ctx.fillStyle = 'rgba(176, 190, 197, 0.6)';
            ctx.font = '14px Inter, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('Arrange the characters — click cards to change roles', w / 2, slotY - 20);
        } else {
            ctx.fillStyle = 'rgba(176, 190, 197, 0.5)';
            ctx.font = '14px Inter, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('Host is arranging characters...', w / 2, slotY - 20);
        }

        for (let i = 0; i < 3; i++) {
            const x = startX + i * (slotWidth + spacing);
            const y = slotY;
            this.slots[i].x = x;
            this.slots[i].y = y;

            const style = STYLES[i];

            // Slot background
            ctx.fillStyle = 'rgba(30, 30, 50, 0.6)';
            ctx.strokeStyle = 'rgba(100, 100, 140, 0.4)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.roundRect(x, y, slotWidth, slotHeight, 12);
            ctx.fill();
            ctx.stroke();

            // Player assignment indicator
            if (i < this.playerCount) {
                const isMe = i === this.playerIndex;
                ctx.fillStyle = isMe ? 'rgba(255, 213, 79, 0.7)' : 'rgba(76, 175, 80, 0.5)';
                ctx.font = '11px Inter, sans-serif';
                ctx.textAlign = 'center';
                ctx.fillText(isMe ? '★ You' : `Player ${i + 1}`, x + slotWidth / 2, y + 20);
            }

            // Position label
            ctx.fillStyle = 'rgba(176, 190, 197, 0.7)';
            ctx.font = '12px Inter, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(labels[i], x + slotWidth / 2, y + 38);

            // Character preview
            const previewX = x + slotWidth / 2;
            const previewY = y + 100;
            const previewSize = 60;

            // Glow
            const glowPulse = Math.sin(this.animTime * 3 + i * 2) * 5;
            const glowGrad = ctx.createRadialGradient(previewX, previewY, 0, previewX, previewY, previewSize + 15 + glowPulse);
            glowGrad.addColorStop(0, style.glowColor + '30');
            glowGrad.addColorStop(1, style.glowColor + '00');
            ctx.fillStyle = glowGrad;
            ctx.beginPath();
            ctx.arc(previewX, previewY, previewSize + 15 + glowPulse, 0, Math.PI * 2);
            ctx.fill();

            // Draw sprite preview or fallback to colored block
            const spriteW = previewSize * 1.8;
            const spriteH = previewSize * 2.2;
            const drawn = spriteManager.draw(ctx, i, previewX, previewY, spriteW, spriteH);

            if (!drawn) {
                // Fallback colored block
                const bodyGrad = ctx.createLinearGradient(
                    previewX - previewSize / 2, previewY - previewSize / 2,
                    previewX + previewSize / 2, previewY + previewSize / 2
                );
                bodyGrad.addColorStop(0, style.color);
                bodyGrad.addColorStop(1, style.accentColor);
                ctx.fillStyle = bodyGrad;
                ctx.beginPath();
                ctx.roundRect(previewX - previewSize / 2, previewY - previewSize * 0.6,
                    previewSize, previewSize * 1.2, 10);
                ctx.fill();

                ctx.fillStyle = style.glowColor;
                ctx.font = '24px monospace';
                ctx.textAlign = 'center';
                ctx.fillText(style.icon, previewX, previewY + 5);
            }

            // Weight Display
            ctx.fillStyle = style.color;
            ctx.font = 'bold 24px Inter, sans-serif';
            ctx.fillText(`${this.slots[i].weight} kg`, x + slotWidth / 2, y + 175);

            // Physics Stats feedback
            const t = (this.slots[i].weight - 30) / 50;
            const speedBar = 100 - (t * 100);
            const jumpBar = t * 100;

            ctx.fillStyle = 'rgba(176, 190, 197, 0.5)';
            ctx.font = '10px Inter, sans-serif';
            ctx.textAlign = 'left';
            ctx.fillText('Accel:', x + 25, y + 205);
            ctx.fillText('Jump:', x + 25, y + 220);

            // Bars
            ctx.fillStyle = style.color;
            ctx.fillRect(x + 65, y + 198, speedBar * 0.9, 6);
            ctx.fillRect(x + 65, y + 213, jumpBar * 0.9, 6);

            // Adjust Buttons (Host only)
            if (this.isHost) {
                this.renderButton(ctx, `minus_${i}`, x + 40, y + 250, 30, 30, '-', this.slots[i].weight > 30, true);
                this.renderButton(ctx, `plus_${i}`, x + 140, y + 250, 30, 30, '+', this.slots[i].weight < 80, true);
            } else {
                ctx.fillStyle = 'rgba(176, 190, 197, 0.3)';
                ctx.font = '11px Inter, sans-serif';
                ctx.textAlign = 'center';
                ctx.fillText('Host adjusting weight...', x + slotWidth / 2, y + 255);
            }
        }

        // Rope visualization between slots
        ctx.strokeStyle = 'rgba(176, 190, 197, 0.3)';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        for (let i = 0; i < 2; i++) {
            const x1 = startX + (i + 1) * slotWidth + i * spacing;
            const x2 = x1 + spacing;
            const y = slotY + slotHeight / 2;
            ctx.beginPath();
            ctx.moveTo(x1, y);
            ctx.lineTo(x2, y);
            ctx.stroke();
        }
        ctx.setLineDash([]);

        // Begin button (host only)
        const valid = this.isValid();
        const btnY = slotY + slotHeight + 40;

        if (!valid) {
            ctx.fillStyle = 'rgba(239, 83, 80, 0.7)';
            ctx.font = '13px Inter, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('⚠ Each weight must be unique', w / 2, btnY);
        } else if (this.isHost) {
            this.renderButton(ctx, 'beginDescent', w / 2, btnY - 5, 220, 52, 'Begin Descent', true);
        } else {
            ctx.fillStyle = 'rgba(176, 190, 197, 0.5)';
            ctx.font = '13px Inter, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('Waiting for host to start...', w / 2, btnY + 20);
        }

        // Controls hint
        ctx.fillStyle = 'rgba(176, 190, 197, 0.35)';
        ctx.font = '11px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('← → Move  •  SPACE Jump  •  Q/E Swap Positions', w / 2, h - 30);
    }

    renderButton(ctx, id, centerX, y, w, h, text, enabled, small = false) {
        const x = centerX - w / 2;
        const pulse = enabled ? Math.sin(this.animTime * 3) * 0.1 + 0.9 : 0.4;

        // Underwater sea-glass button style
        ctx.fillStyle = enabled ? `rgba(0, 150, 150, ${0.4 * pulse})` : 'rgba(0, 50, 80, 0.3)';
        ctx.strokeStyle = enabled ? `rgba(100, 255, 230, ${0.6 * pulse})` : 'rgba(50, 100, 120, 0.3)';
        ctx.lineWidth = small ? 1.5 : 2;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, h / 3);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = enabled ? `rgba(200, 255, 240, ${pulse})` : 'rgba(100, 150, 160, 0.5)';
        ctx.font = `${small ? '14' : '16'}px Inter, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(text, centerX, y + h / 2 + (small ? 4 : 5));

        this.buttons[id] = { x, y, w, h, enabled };
    }

    handleClick(mouseX, mouseY) {
        // Check button clicks
        for (const [id, btn] of Object.entries(this.buttons)) {
            if (!btn.enabled) continue;
            if (mouseX >= btn.x && mouseX <= btn.x + btn.w &&
                mouseY >= btn.y && mouseY <= btn.y + btn.h) {

                // Intercept weight adjustments locally
                if (id.startsWith('minus_')) {
                    const idx = parseInt(id.split('_')[1]);
                    this.adjustWeight(idx, -1);
                    return { action: 'weightUpdated' };
                }
                if (id.startsWith('plus_')) {
                    const idx = parseInt(id.split('_')[1]);
                    this.adjustWeight(idx, 1);
                    return { action: 'weightUpdated' };
                }

                if (id === 'create' || id === 'join') {
                    if (this.playerNameInput.trim().length === 0) return null;
                    return { action: id, name: this.playerNameInput.trim() };
                }

                return { action: id };
            }
        }

        return null;
    }

    handleMouseMove(mouseX, mouseY) {
        this.hoveredSlot = -1;
        if (this.lobbyMode === 'selecting') {
            for (let i = 0; i < 3; i++) {
                const slot = this.slots[i];
                if (mouseX >= slot.x && mouseX <= slot.x + 180 &&
                    mouseY >= slot.y && mouseY <= slot.y + 280) {
                    this.hoveredSlot = i;
                    break;
                }
            }
        }
    }

    handleKeyDown(key) {
        if (this.lobbyMode === 'joining') {
            if (key === 'Backspace') {
                this.joinCodeInput = this.joinCodeInput.slice(0, -1);
                this.joinError = '';
            } else if (key === 'Enter') {
                if (this.joinCodeInput.length >= 4) {
                    return { action: 'submitJoin', name: this.playerNameInput.trim() };
                }
            } else if (key.length === 1 && this.joinCodeInput.length < 6) {
                const char = key.toUpperCase();
                if (/[A-Z0-9]/.test(char)) {
                    this.joinCodeInput += char;
                    this.joinError = '';
                }
            }
        } else if (this.lobbyMode === 'menu') {
            if (key === 'Backspace') {
                this.playerNameInput = this.playerNameInput.slice(0, -1);
            } else if (key.length === 1 && this.playerNameInput.length < 12) {
                if (/[a-zA-Z0-9 ]/.test(key)) {
                    this.playerNameInput += key;
                }
            }
        }
        return null;
    }

    renderAlgaeGarland(ctx, x, y, w, h) {
        // Aesthetic flowing seagrass wrapping the input box border
        ctx.save();
        const time = this.animTime * 1.5;

        // Custom flowing kelp blade tool
        const drawKelp = (startX, startY, dirX, dirY, length, width, seed) => {
            const sway = Math.sin(time * 0.8 + seed) * (length * 0.3);

            ctx.beginPath();
            ctx.moveTo(startX, startY);

            // Base to middle
            const midX = startX + (dirX * length * 0.4) + sway * 0.5;
            const midY = startY + (dirY * length * 0.5);

            // Middle to tip
            const tipX = startX + (dirX * length * 0.8) + sway;
            const tipY = startY + (dirY * length);

            ctx.bezierCurveTo(startX, startY, midX - width, midY, tipX, tipY);
            ctx.bezierCurveTo(midX + width, midY, startX + width * 2, startY, startX, startY);

            ctx.fill();
        };

        // Left corner kelp cluster
        ctx.fillStyle = 'rgba(76, 175, 80, 0.6)'; // Translucent light green
        drawKelp(x + 10, y + h, -0.3, -1, 45, 6, 1.1);
        ctx.fillStyle = 'rgba(56, 142, 60, 0.7)'; // Translucent mid green
        drawKelp(x + 5, y + h + 2, 0.6, -1, 55, 8, 2.2);
        ctx.fillStyle = 'rgba(46, 125, 50, 0.85)'; // Dark green
        drawKelp(x + 20, y + h + 4, 0.2, -1, 35, 5, 3.3);

        // Right corner kelp cluster
        ctx.fillStyle = 'rgba(76, 175, 80, 0.6)';
        drawKelp(x + w - 10, y + h, 0.3, -1, 45, 6, 4.4);
        ctx.fillStyle = 'rgba(56, 142, 60, 0.7)';
        drawKelp(x + w - 5, y + h + 2, -0.6, -1, 55, 8, 5.5);
        ctx.fillStyle = 'rgba(46, 125, 50, 0.85)';
        drawKelp(x + w - 20, y + h + 4, -0.2, -1, 35, 5, 6.6);

        // A few fine floating kelp vines from top corners
        ctx.fillStyle = 'rgba(129, 199, 132, 0.5)';
        drawKelp(x + 15, y, 0.4, 1, 30, 3, 7.7);
        drawKelp(x + w - 15, y, -0.4, 1, 30, 3, 8.8);

        ctx.restore();
    }
}
