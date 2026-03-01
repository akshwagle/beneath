// obstacles.js — Physics-first obstacle types
import { Vector2D } from '../physics/vector2d.js';

// Base platform class
export class Platform {
    constructor(x, y, width, height, options = {}) {
        this.x = x;
        this.y = y;
        this.width = width;
        this.height = height;
        this.oneWay = options.oneWay || false;
        this.active = true;
        this.isTilting = false;
        this.color = options.color || '#455A64';
        this.edgeColor = options.edgeColor || '#607D8B';
    }

    getBounds() {
        return {
            left: this.x,
            right: this.x + this.width,
            top: this.y,
            bottom: this.y + this.height,
            width: this.width,
            height: this.height
        };
    }
}

// Tilting platform: rotates based on weight distribution
export class TiltPlatform extends Platform {
    constructor(x, y, width, height, options = {}) {
        super(x, y, width, height, options);
        this.isTilting = true;
        this.pivotX = x + width / 2;
        this.pivotY = y + height / 2;
        this.angle = 0;
        this.targetAngle = 0;
        this.angularVelocity = 0;
        this.maxAngle = options.maxAngle || Math.PI / 6; // 30 degrees max tilt
        this.springStiffness = options.springStiffness || 3.0;
        this.springDamping = options.springDamping || 0.85;
        this.color = options.color || '#5D4037';
        this.edgeColor = options.edgeColor || '#795548';
    }

    update(dt, bodies) {
        // Calculate torque from bodies standing on this platform
        let totalTorque = 0;

        for (const body of bodies) {
            // Check if body is close to the platform surface
            const relX = body.position.x - this.pivotX;
            const relY = body.position.y - (this.pivotY - this.height / 2);

            if (Math.abs(relX) <= this.width / 2 + body.width / 2 &&
                relY < 0 && relY > -body.height - 20) {
                // Torque = force × distance from pivot
                totalTorque += body.mass * relX * 0.02;
            }
        }

        // Spring back to center
        totalTorque -= this.angle * this.springStiffness;

        // Apply torque
        this.angularVelocity += totalTorque * dt;
        this.angularVelocity *= this.springDamping;
        this.angle += this.angularVelocity * dt;

        // Clamp angle
        this.angle = Math.max(-this.maxAngle, Math.min(this.maxAngle, this.angle));
    }

    getCorners() {
        const hw = this.width / 2;
        const hh = this.height / 2;
        const cos = Math.cos(this.angle);
        const sin = Math.sin(this.angle);

        return [
            { x: this.pivotX + (-hw * cos - (-hh) * sin), y: this.pivotY + (-hw * sin + (-hh) * cos) },
            { x: this.pivotX + (hw * cos - (-hh) * sin), y: this.pivotY + (hw * sin + (-hh) * cos) },
            { x: this.pivotX + (hw * cos - hh * sin), y: this.pivotY + (hw * sin + hh * cos) },
            { x: this.pivotX + (-hw * cos - hh * sin), y: this.pivotY + (-hw * sin + hh * cos) },
        ];
    }
}

// Wind zone: applies horizontal force based on mass
export class WindZone {
    constructor(x, y, width, height, options = {}) {
        this.x = x;
        this.y = y;
        this.width = width;
        this.height = height;
        this.force = options.force || new Vector2D(400, 0);
        this.active = true;
        this.time = 0;
        this.gustiness = options.gustiness || 0.3; // 0 = steady, 1 = very gusty
        this.particles = [];
    }

    update(dt) {
        this.time += dt;
    }

    getForceAtTime() {
        const gust = 1 + Math.sin(this.time * 3) * this.gustiness +
            Math.sin(this.time * 7.3) * this.gustiness * 0.5;
        return this.force.scale(gust);
    }

    getBounds() {
        return { left: this.x, right: this.x + this.width, top: this.y, bottom: this.y + this.height };
    }
}

// Pendulum platform: swings on an arm
export class PendulumPlatform {
    constructor(anchorX, anchorY, armLength, platWidth, platHeight, options = {}) {
        this.anchorX = anchorX;
        this.anchorY = anchorY;
        this.armLength = armLength;
        this.platWidth = platWidth;
        this.platHeight = platHeight;
        this.angle = options.startAngle || 0;
        this.angularVelocity = options.angularVelocity || 0;
        this.period = options.period || 3.0; // seconds for full swing
        this.amplitude = options.amplitude || Math.PI / 4;
        this.time = options.startTime || 0;
        this.active = true;
        this.isTilting = false;
        this.color = options.color || '#4E342E';
        this.edgeColor = options.edgeColor || '#6D4C41';

        // Derived platform position
        this.x = 0;
        this.y = 0;
        this.update(0);
    }

    update(dt) {
        this.time += dt;
        this.angle = Math.sin(this.time * Math.PI * 2 / this.period) * this.amplitude;

        // Calculate platform position
        this.x = this.anchorX + Math.sin(this.angle) * this.armLength - this.platWidth / 2;
        this.y = this.anchorY + Math.cos(this.angle) * this.armLength - this.platHeight / 2;
    }

    getBounds() {
        return {
            left: this.x,
            right: this.x + this.platWidth,
            top: this.y,
            bottom: this.y + this.platHeight,
            width: this.platWidth,
            height: this.platHeight
        };
    }
}
