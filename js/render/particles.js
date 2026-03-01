// particles.js — Dust, impact, ambient particle effects
import { Vector2D } from '../physics/vector2d.js';

class Particle {
    constructor(x, y, vx, vy, life, size, color, options = {}) {
        this.x = x;
        this.y = y;
        this.vx = vx;
        this.vy = vy;
        this.life = life;
        this.maxLife = life;
        this.size = size;
        this.color = color;
        this.gravity = options.gravity || 0;
        this.fadeOut = options.fadeOut !== undefined ? options.fadeOut : true;
        this.shrink = options.shrink !== undefined ? options.shrink : true;
    }

    update(dt) {
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        this.vy += this.gravity * dt;
        this.life -= dt;
    }

    get alpha() {
        if (!this.fadeOut) return 1;
        return Math.max(0, this.life / this.maxLife);
    }

    get currentSize() {
        if (!this.shrink) return this.size;
        return this.size * Math.max(0.1, this.life / this.maxLife);
    }

    get isDead() {
        return this.life <= 0;
    }
}

export class ParticleSystem {
    constructor() {
        this.particles = [];
        this.maxParticles = 300;
    }

    // Dust puff on landing
    emitLandingDust(x, y, intensity) {
        const count = Math.min(12, Math.floor(intensity * 8));
        for (let i = 0; i < count; i++) {
            const angle = Math.PI + (Math.random() - 0.5) * Math.PI;
            const speed = 30 + Math.random() * intensity * 50;
            this.particles.push(new Particle(
                x + (Math.random() - 0.5) * 20,
                y,
                Math.cos(angle) * speed,
                Math.sin(angle) * speed - 20,
                0.4 + Math.random() * 0.4,
                2 + Math.random() * 3,
                '#8D6E63',
                { gravity: 100 }
            ));
        }
    }

    // Jump burst
    emitJumpBurst(x, y) {
        for (let i = 0; i < 6; i++) {
            const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 0.8;
            const speed = 40 + Math.random() * 60;
            this.particles.push(new Particle(
                x + (Math.random() - 0.5) * 30,
                y + 5,
                Math.cos(angle) * speed,
                Math.sin(angle) * speed,
                0.3 + Math.random() * 0.2,
                2 + Math.random() * 2,
                '#90A4AE',
                { gravity: 200 }
            ));
        }
    }

    // Wind streaks
    emitWindStreaks(zone) {
        if (Math.random() > 0.3) return;
        const x = zone.x + Math.random() * zone.width;
        const y = zone.y + Math.random() * zone.height;
        const dir = zone.force.x > 0 ? 1 : -1;
        this.particles.push(new Particle(
            x, y,
            dir * (100 + Math.random() * 200), (Math.random() - 0.5) * 20,
            0.5 + Math.random() * 0.5,
            1 + Math.random(),
            'rgba(200, 230, 255, 0.4)',
            { fadeOut: true, shrink: false }
        ));
    }

    // Ambient floating embers
    emitAmbient(cameraX, cameraY, canvasW, canvasH) {
        if (this.particles.length > this.maxParticles * 0.8) return;
        if (Math.random() > 0.05) return;

        const x = cameraX + (Math.random() - 0.5) * canvasW * 1.5;
        const y = cameraY + (Math.random() - 0.5) * canvasH * 1.5;

        const colors = ['#FF8A65', '#FFB74D', '#CE93D8', '#80CBC4'];
        this.particles.push(new Particle(
            x, y,
            (Math.random() - 0.5) * 15,
            -5 - Math.random() * 10,
            3 + Math.random() * 4,
            1 + Math.random() * 2,
            colors[Math.floor(Math.random() * colors.length)],
            { fadeOut: true, shrink: false }
        ));
    }

    // Rope strain sparks
    emitRopeStrain(x, y) {
        for (let i = 0; i < 3; i++) {
            this.particles.push(new Particle(
                x + (Math.random() - 0.5) * 10,
                y + (Math.random() - 0.5) * 10,
                (Math.random() - 0.5) * 80,
                (Math.random() - 0.5) * 80,
                0.2 + Math.random() * 0.2,
                1 + Math.random(),
                '#FFAB40',
                { gravity: 0 }
            ));
        }
    }

    update(dt) {
        for (let i = this.particles.length - 1; i >= 0; i--) {
            this.particles[i].update(dt);
            if (this.particles[i].isDead) {
                this.particles.splice(i, 1);
            }
        }

        // Hard cap
        if (this.particles.length > this.maxParticles) {
            this.particles.splice(0, this.particles.length - this.maxParticles);
        }
    }

    render(ctx) {
        for (const p of this.particles) {
            ctx.globalAlpha = p.alpha;
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.currentSize, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;
    }

    clear() {
        this.particles = [];
    }
}
