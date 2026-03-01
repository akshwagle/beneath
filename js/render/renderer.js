// renderer.js — Canvas rendering: characters, ropes, platforms, background
import { STYLES } from '../game/character.js';
import { spriteManager } from './sprites.js';

export class Renderer {
    constructor(canvas, ctx) {
        this.canvas = canvas;
        this.ctx = ctx;
        this.time = 0;

        // Load underwater background image
        this.bgImage = new Image();
        this.bgImage.src = '/assets/underwater_bg.jpg';
        this.bgLoaded = false;
        this.bgImage.onload = () => { this.bgLoaded = true; };

        // Background layers for parallax (bubbles now instead of stars)
        this.bgStars = [];
        for (let i = 0; i < 80; i++) {
            this.bgStars.push({
                x: Math.random() * 10000 - 2000,
                y: Math.random() * 800 - 200,
                size: 2 + Math.random() * 4,
                brightness: 0.3 + Math.random() * 0.5,
                speed: 0.1 + Math.random() * 0.3,
                wobbleSpeed: 1 + Math.random() * 2,
                wobbleSize: 20 + Math.random() * 30
            });
        }
    }

    clear() {
        this.ctx.setTransform(1, 0, 0, 1, 0, 0);

        if (this.bgLoaded) {
            // Draw underwater background stretching to cover the canvas completely.
            // Since the image is vertical, we allow some non-uniform scaling 
            // to ensure the rich coral sides are visible instead of cropping them out.
            this.ctx.drawImage(this.bgImage, 0, 0, this.canvas.width, this.canvas.height);

            // Subtle blue tint to blend platforms better
            this.ctx.fillStyle = 'rgba(0, 40, 80, 0.3)';
            this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        } else {
            // Fallback underwater gradient
            const gradient = this.ctx.createLinearGradient(0, 0, 0, this.canvas.height);
            gradient.addColorStop(0, '#0288D1');
            gradient.addColorStop(0.5, '#0277BD');
            gradient.addColorStop(1, '#01579B');
            this.ctx.fillStyle = gradient;
            this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        }
    }

    renderBackground(camera) {
        const ctx = this.ctx;

        // Parallax floating bubbles
        for (const star of this.bgStars) {
            const parallax = star.speed;
            const sx = (star.x - camera.position.x * parallax) % (this.canvas.width + 200) + this.canvas.width / 2;

            // Bubbles rise over time
            star.y -= star.speed * 10;
            if (star.y < -100) star.y = this.canvas.height + 100;

            // Wobble
            const wobble = Math.sin(this.time * star.wobbleSpeed) * star.wobbleSize;
            const finalX = sx + wobble;

            ctx.globalAlpha = star.brightness;
            ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
            ctx.lineWidth = 1;

            ctx.beginPath();
            ctx.arc(finalX, star.y, star.size, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            // Bubble highlight
            ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
            ctx.beginPath();
            ctx.arc(finalX - star.size * 0.3, star.y - star.size * 0.3, star.size * 0.2, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;
    }

    renderPlatform(platform) {
        const ctx = this.ctx;
        const b = platform.getBounds();

        if (platform.isTilting) {
            this.renderTiltPlatform(platform);
            return;
        }

        // Coral / Limestone Rock Body
        const gradient = ctx.createLinearGradient(b.left, b.top, b.left, b.bottom);
        gradient.addColorStop(0, platform.edgeColor || '#3E92CC'); // Bright coral edge
        gradient.addColorStop(1, platform.color || '#1A4D7A');     // Deep rock blue
        ctx.fillStyle = gradient;

        // Bubbly rocky corners
        const r = 8;
        ctx.beginPath();
        ctx.roundRect(b.left, b.top, b.width, b.height, r);
        ctx.fill();

        // Algae / Moss on top edge
        ctx.strokeStyle = '#66BB6A';
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(b.left + r, b.top - 1);

        // Wavy top edge
        for (let x = b.left + r; x < b.right - r; x += 15) {
            ctx.quadraticCurveTo(x + 7.5, b.top - 4, x + 15, b.top - 1);
        }
        ctx.stroke();

        // Moss hanging down
        ctx.fillStyle = '#4CAF50';
        ctx.beginPath();
        for (let x = b.left + r + 5; x < b.right - r; x += 35) {
            ctx.moveTo(x, b.top);
            ctx.quadraticCurveTo(x + 5, b.top + 10, x + 10, b.top);
        }
        ctx.fill();

        // Surface texture (pockmarks for coral/rock)
        ctx.fillStyle = 'rgba(0, 0, 0, 0.15)';
        for (let i = 0; i < platform.width / 40; i++) {
            const px = b.left + 15 + i * 35;
            const py = b.top + 15 + ((i * 17) % (platform.height - 30));
            ctx.beginPath();
            ctx.arc(px, py, 3 + (i % 4), 0, Math.PI * 2);
            ctx.fill();
        }
    }

    renderTiltPlatform(platform) {
        const ctx = this.ctx;
        ctx.save();
        ctx.translate(platform.pivotX, platform.pivotY);
        ctx.rotate(platform.angle);

        const hw = platform.width / 2;
        const hh = platform.height / 2;

        // Platform body
        const gradient = ctx.createLinearGradient(0, -hh, 0, hh);
        gradient.addColorStop(0, platform.edgeColor);
        gradient.addColorStop(1, platform.color);
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.roundRect(-hw, -hh, platform.width, platform.height, 3);
        ctx.fill();

        // Edge highlight
        ctx.strokeStyle = platform.edgeColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-hw + 3, -hh);
        ctx.lineTo(hw - 3, -hh);
        ctx.stroke();

        // Pivot indicator
        ctx.fillStyle = '#FFAB40';
        ctx.beginPath();
        ctx.arc(0, 0, 4, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
    }

    renderPendulum(pendulum) {
        const ctx = this.ctx;

        // Draw arm
        const platCenterX = pendulum.x + pendulum.platWidth / 2;
        const platCenterY = pendulum.y + pendulum.platHeight / 2;

        ctx.strokeStyle = '#5D4037';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(pendulum.anchorX, pendulum.anchorY);
        ctx.lineTo(platCenterX, platCenterY);
        ctx.stroke();

        // Draw anchor point
        ctx.fillStyle = '#795548';
        ctx.beginPath();
        ctx.arc(pendulum.anchorX, pendulum.anchorY, 6, 0, Math.PI * 2);
        ctx.fill();

        // Draw platform
        const gradient = ctx.createLinearGradient(pendulum.x, pendulum.y, pendulum.x, pendulum.y + pendulum.platHeight);
        gradient.addColorStop(0, pendulum.edgeColor);
        gradient.addColorStop(1, pendulum.color);
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.roundRect(pendulum.x, pendulum.y, pendulum.platWidth, pendulum.platHeight, 3);
        ctx.fill();
    }

    renderWindZone(wind) {
        const ctx = this.ctx;
        const dir = wind.force.x > 0 ? 1 : -1;
        const pulse = 0.15 + Math.sin(this.time * 4) * 0.05;

        // Zone highlight
        ctx.fillStyle = `rgba(100, 181, 246, ${pulse})`;
        ctx.fillRect(wind.x, wind.y, wind.width, wind.height);

        // Wind direction arrows
        ctx.strokeStyle = `rgba(144, 202, 249, ${pulse * 2})`;
        ctx.lineWidth = 2;
        const spacing = 60;
        for (let x = wind.x + 20; x < wind.x + wind.width; x += spacing) {
            for (let y = wind.y + 30; y < wind.y + wind.height; y += 50) {
                const offset = Math.sin(this.time * 5 + x * 0.01 + y * 0.02) * 10;
                ctx.beginPath();
                ctx.moveTo(x + offset, y);
                ctx.lineTo(x + offset + dir * 20, y);
                ctx.lineTo(x + offset + dir * 15, y - 5);
                ctx.moveTo(x + offset + dir * 20, y);
                ctx.lineTo(x + offset + dir * 15, y + 5);
                ctx.stroke();
            }
        }
    }

    renderCharacter(body) {
        const ctx = this.ctx;
        const style = STYLES[body.archetype];
        if (!style) return;

        const x = body.position.x;
        const y = body.position.y;
        const hw = body.width / 2;
        const hh = body.height / 2;

        // Apply rotation for Anti-Gravity physics
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(body.rotation);

        // Draw sprite character
        const spriteIndex = body.archetype;
        const flipX = body.velocity.x < -5; // Face left if moving left
        const spriteW = body.width * 2.2;   // Scale sprite to be bigger than hitbox
        const spriteH = body.height * 2.2;

        const drawn = spriteManager.draw(ctx, spriteIndex, 0, 0, spriteW, spriteH, {
            flipX,
        });

        // Fallback to colored rectangle if sprite not loaded
        if (!drawn) {
            const bodyGradient = ctx.createLinearGradient(-hw, -hh, hw, hh);
            bodyGradient.addColorStop(0, style.color);
            bodyGradient.addColorStop(1, style.accentColor);
            ctx.fillStyle = bodyGradient;
            ctx.beginPath();
            ctx.roundRect(-hw, -hh, body.width, body.height, 8);
            ctx.fill();

            ctx.strokeStyle = style.glowColor + '80';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.roundRect(-hw, -hh, body.width, body.height, 8);
            ctx.stroke();

            ctx.fillStyle = style.glowColor + 'CC';
            ctx.font = '14px monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(style.icon, 0, hh * 0.35);
        }

        ctx.restore();

        // Player name label above character
        if (body.label) {
            ctx.fillStyle = style.glowColor + 'DD';
            ctx.font = 'bold 11px Inter, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'bottom';
            ctx.fillText(body.label, x, y - spriteH / 2 - 4);
        }
    }

    renderRope(bodyA, bodyB, constraint) {
        const ctx = this.ctx;
        const tension = Math.min(constraint.tensionSmoothed / 15, 1);

        // Rope color shifts with tension (calm grey → strained orange)
        const r = Math.floor(120 + tension * 135);
        const g = Math.floor(120 + tension * 50);
        const b = Math.floor(120 - tension * 80);

        ctx.strokeStyle = `rgb(${r}, ${g}, ${b})`;
        ctx.lineWidth = 2 + tension * 2;

        // Draw rope with slight sag
        const midX = (bodyA.position.x + bodyB.position.x) / 2;
        const midY = (bodyA.position.y + bodyB.position.y) / 2 + (1 - tension) * 8;

        ctx.beginPath();
        ctx.moveTo(bodyA.position.x, bodyA.position.y);
        ctx.quadraticCurveTo(midX, midY, bodyB.position.x, bodyB.position.y);
        ctx.stroke();

        // Tension glow
        if (tension > 0.5) {
            ctx.strokeStyle = `rgba(255, 171, 64, ${(tension - 0.5) * 0.6})`;
            ctx.lineWidth = 4 + tension * 3;
            ctx.beginPath();
            ctx.moveTo(bodyA.position.x, bodyA.position.y);
            ctx.quadraticCurveTo(midX, midY, bodyB.position.x, bodyB.position.y);
            ctx.stroke();
        }
    }

    renderCheckpoint(position, reached) {
        const ctx = this.ctx;
        const pulse = 0.5 + Math.sin(this.time * 3) * 0.3;

        ctx.fillStyle = reached ? `rgba(76, 175, 80, ${pulse})` : `rgba(255, 235, 59, ${pulse * 0.5})`;
        ctx.beginPath();
        ctx.moveTo(position.x, position.y - 20);
        ctx.lineTo(position.x + 8, position.y);
        ctx.lineTo(position.x - 8, position.y);
        ctx.closePath();
        ctx.fill();

        // Pillar
        ctx.fillStyle = reached ? '#4CAF50' : '#FFC107';
        ctx.fillRect(position.x - 2, position.y, 4, 30);
    }

    renderImbalanceWarning(imbalance) {
        if (imbalance < 0.5) return;

        const ctx = this.ctx;
        const alpha = (imbalance - 0.5) * 2;
        const pulse = Math.sin(this.time * 8) * 0.5 + 0.5;

        // Screen edge vignette warning
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        const gradient = ctx.createRadialGradient(
            this.canvas.width / 2, this.canvas.height / 2, this.canvas.width * 0.3,
            this.canvas.width / 2, this.canvas.height / 2, this.canvas.width * 0.7
        );
        gradient.addColorStop(0, 'transparent');
        gradient.addColorStop(1, `rgba(198, 40, 40, ${alpha * pulse * 0.3})`);
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    }

    renderDeathOverlay(alpha) {
        const ctx = this.ctx;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.fillStyle = `rgba(0, 0, 0, ${alpha})`;
        ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

        if (alpha > 0.5) {
            ctx.fillStyle = `rgba(239, 83, 80, ${(alpha - 0.5) * 2})`;
            ctx.font = '24px Inter, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('Lost in the depths...', this.canvas.width / 2, this.canvas.height / 2 - 20);

            ctx.fillStyle = `rgba(176, 190, 197, ${(alpha - 0.5) * 2})`;
            ctx.font = '14px Inter, sans-serif';
            ctx.fillText('Press SPACE to try again', this.canvas.width / 2, this.canvas.height / 2 + 20);
        }
    }

    renderVictoryOverlay(alpha) {
        const ctx = this.ctx;
        ctx.setTransform(1, 0, 0, 1, 0, 0);

        const gradient = ctx.createRadialGradient(
            this.canvas.width / 2, this.canvas.height / 2, 0,
            this.canvas.width / 2, this.canvas.height / 2, this.canvas.width * 0.6
        );
        gradient.addColorStop(0, `rgba(255, 213, 79, ${alpha * 0.3})`);
        gradient.addColorStop(1, `rgba(0, 0, 0, ${alpha * 0.5})`);
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

        if (alpha > 0.3) {
            const textAlpha = Math.min(1, (alpha - 0.3) / 0.7);
            ctx.fillStyle = `rgba(255, 213, 79, ${textAlpha})`;
            ctx.font = '32px Inter, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('Ascended', this.canvas.width / 2, this.canvas.height / 2 - 20);

            ctx.fillStyle = `rgba(176, 190, 197, ${textAlpha * 0.8})`;
            ctx.font = '14px Inter, sans-serif';
            ctx.fillText('The burden was shared. The rope held.', this.canvas.width / 2, this.canvas.height / 2 + 25);
        }
    }

    renderHintText(text, alpha) {
        const ctx = this.ctx;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.fillStyle = `rgba(176, 190, 197, ${alpha * 0.6})`;
        ctx.font = '13px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(text, this.canvas.width / 2, this.canvas.height - 40);
    }

    updateTime(dt) {
        this.time += dt;
    }
}
