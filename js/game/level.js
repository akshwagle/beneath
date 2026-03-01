// level.js — Single polished level with 4 sections
import { Platform, TiltPlatform, WindZone, PendulumPlatform } from './obstacles.js';
import { Vector2D } from '../physics/vector2d.js';

export class Level {
    constructor() {
        this.platforms = [];
        this.tiltPlatforms = [];
        this.windZones = [];
        this.pendulums = [];
        this.deathY = 1200;
        this.spawnPosition = new Vector2D(200, 300);
        this.checkpoints = [];
        this.currentCheckpoint = 0;
        this.levelEnd = 8000;

        this.build();
    }

    build() {
        this.platforms = [];
        this.tiltPlatforms = [];
        this.windZones = [];
        this.pendulums = [];

        // ==========================================
        // SECTION 1: Safe Introduction
        // ==========================================

        // Starting ground
        this.addPlatform(0, 500, 500, 40);

        // Gentle step up
        this.addPlatform(420, 460, 200, 40);

        // Flat continuation
        this.addPlatform(560, 500, 300, 40);

        // First tilt platform (gentle intro)
        this.addTiltPlatform(920, 480, 250, 20, { maxAngle: Math.PI / 10, springStiffness: 5.0 });

        // Landing after tilt
        this.addPlatform(1220, 500, 250, 40);

        // Checkpoint 1
        this.checkpoints.push(new Vector2D(1300, 460));

        // ==========================================
        // SECTION 2: Controlled Challenge
        // ==========================================

        // Gap jump sequence - three platforms with gaps
        this.addPlatform(1550, 500, 150, 40);
        this.addPlatform(1800, 480, 120, 40);
        this.addPlatform(2020, 460, 150, 40);

        // Wind zone section
        this.addPlatform(2250, 480, 400, 40);
        this.addWindZone(2250, 200, 400, 280, { force: new Vector2D(350, 0), gustiness: 0.4 });

        // Post-wind landing
        this.addPlatform(2730, 480, 200, 40);

        // Narrow platforms requiring precision
        this.addPlatform(3000, 480, 80, 40);
        this.addPlatform(3150, 460, 80, 40);
        this.addPlatform(3300, 440, 120, 40);

        // Checkpoint 2
        this.checkpoints.push(new Vector2D(3350, 400));

        // ==========================================
        // SECTION 3: Chaos Test
        // ==========================================

        // Tilt platform over a gap
        this.addPlatform(3500, 460, 200, 40);
        this.addTiltPlatform(3780, 440, 300, 20, { maxAngle: Math.PI / 5, springStiffness: 2.5 });
        this.addPlatform(4150, 460, 150, 40);

        // Pendulum section - two swinging platforms
        this.addPendulum(4500, 150, 250, 120, 20, { period: 2.8, amplitude: Math.PI / 5 });
        this.addPendulum(4800, 150, 250, 120, 20, { period: 3.2, amplitude: Math.PI / 4, startTime: 1.5 });

        // Landing platform after pendulums
        this.addPlatform(5050, 460, 200, 40);

        // Strong wind + narrow platforms
        this.addWindZone(5300, 100, 500, 400, { force: new Vector2D(-500, 0), gustiness: 0.6 });
        this.addPlatform(5300, 450, 100, 40);
        this.addPlatform(5500, 430, 100, 40);
        this.addPlatform(5700, 450, 100, 40);

        // Recovery platform
        this.addPlatform(5900, 460, 250, 40);

        // Checkpoint 3
        this.checkpoints.push(new Vector2D(5980, 420));

        // ==========================================
        // SECTION 4: Trust Finale
        // ==========================================

        // Approach
        this.addPlatform(6200, 460, 200, 40);

        // THE TRUST BRIDGE — long tilting platform that requires perfect balance
        this.addTiltPlatform(6500, 440, 500, 18, {
            maxAngle: Math.PI / 4,
            springStiffness: 1.8,
            springDamping: 0.9
        });

        // Final platform — the end
        this.addPlatform(7100, 450, 300, 40, { color: '#FFD54F', edgeColor: '#FFC107' });

        // Finish marker position
        this.levelEnd = 7250;
    }

    addPlatform(x, y, width, height, options = {}) {
        const p = new Platform(x, y, width, height, options);
        this.platforms.push(p);
        return p;
    }

    addTiltPlatform(x, y, width, height, options = {}) {
        const t = new TiltPlatform(x, y, width, height, options);
        this.tiltPlatforms.push(t);
        this.platforms.push(t); // also add to platforms for collision
        return t;
    }

    addWindZone(x, y, width, height, options = {}) {
        const w = new WindZone(x, y, width, height, options);
        this.windZones.push(w);
        return w;
    }

    addPendulum(anchorX, anchorY, armLength, platWidth, platHeight, options = {}) {
        const p = new PendulumPlatform(anchorX, anchorY, armLength, platWidth, platHeight, options);
        this.pendulums.push(p);
        return p;
    }

    update(dt, bodies) {
        // Update tilting platforms
        for (const tilt of this.tiltPlatforms) {
            tilt.update(dt, bodies);
        }

        // Update wind zones
        for (const wind of this.windZones) {
            wind.update(dt);
        }

        // Update pendulums
        for (const pend of this.pendulums) {
            pend.update(dt);
        }
    }

    getAllCollisionPlatforms() {
        // Combine static platforms and pendulum platforms
        const all = [...this.platforms];
        for (const pend of this.pendulums) {
            all.push(pend); // pendulums implement getBounds()
        }
        return all;
    }

    getActiveCheckpoint() {
        if (this.currentCheckpoint === 0) return this.spawnPosition;
        return this.checkpoints[Math.min(this.currentCheckpoint - 1, this.checkpoints.length - 1)];
    }

    updateCheckpoint(playerX) {
        for (let i = this.checkpoints.length - 1; i >= 0; i--) {
            if (playerX > this.checkpoints[i].x - 50 && i >= this.currentCheckpoint) {
                this.currentCheckpoint = i + 1;
                break;
            }
        }
    }

    isLevelComplete(playerX) {
        return playerX > this.levelEnd;
    }
}
