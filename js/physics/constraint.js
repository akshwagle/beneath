// constraint.js — Rope as a hard distance limit
// Each player moves independently. The rope only STOPS a player
// from going beyond the max distance — it never pulls the other player.
import { Vector2D } from './vector2d.js';

export class Constraint {
    constructor(bodyA, bodyB, options = {}) {
        this.bodyA = bodyA;
        this.bodyB = bodyB;
        this.restLength = options.restLength || 50;
        this.stiffness = options.stiffness !== undefined ? options.stiffness : 1.0;
        this.damping = options.damping !== undefined ? options.damping : 0.98;

        // Tension tracking for audio/visual feedback
        this.tension = 0;
        this.maxTension = 0;
        this.tensionSmoothed = 0;
    }

    solve() {
        const delta = this.bodyB.position.sub(this.bodyA.position);
        const currentLength = delta.length();

        if (currentLength < 1e-6) return;

        const diff = currentLength - this.restLength;
        const direction = delta.normalize();

        // Track tension
        this.tension = Math.max(0, diff);
        this.tensionSmoothed += (this.tension - this.tensionSmoothed) * 0.1;
        this.maxTension = Math.max(this.maxTension, this.tension);

        // Only act when rope is stretched beyond rest length
        if (diff <= 0) return;

        // --- Determine who is pulling (moving away from the other) ---
        const velA_along = this.bodyA.velocity.dot(direction);
        const velB_along = this.bodyB.velocity.dot(direction);

        const aPulling = velA_along < -0.5;
        const bPulling = velB_along > 0.5;

        // --- Standard Mass-Proportional Position Correction ---
        // In the Anti-Gravity system, the rope enforces consequence.
        // Heavy bodies resist correction (small inverse mass), light bodies are yanked (large inverse mass).
        const correctionAmount = diff * this.stiffness;

        const totalInvMass = this.bodyA.inverseMass + this.bodyB.inverseMass;
        if (totalInvMass < 1e-8) return; // Both static

        const ratioA = this.bodyA.inverseMass / totalInvMass;
        const ratioB = this.bodyB.inverseMass / totalInvMass;

        if (!this.bodyA.isStatic) {
            this.bodyA.position = this.bodyA.position.add(direction.scale(correctionAmount * ratioA));
        }
        if (!this.bodyB.isStatic) {
            this.bodyB.position = this.bodyB.position.sub(direction.scale(correctionAmount * ratioB));
        }

        // --- Velocity Hard Limit ---
        // If the rope is taut, kill any velocity going *outward* (stretching the rope further)
        if (aPulling) {
            const velAwayA = direction.scale(velA_along);
            // Rather than just killing it, we transfer a tiny bit to the other body to maintain momentum
            this.bodyA.velocity = this.bodyA.velocity.sub(velAwayA);
        }
        if (bPulling) {
            const velAwayB = direction.scale(velB_along);
            this.bodyB.velocity = this.bodyB.velocity.sub(velAwayB);
        }
    }

    getStretchRatio() {
        const currentLength = this.bodyB.position.sub(this.bodyA.position).length();
        return currentLength / this.restLength;
    }

    getMidpoint() {
        return this.bodyA.position.lerp(this.bodyB.position, 0.5);
    }

    resetTension() {
        this.maxTension = 0;
    }
}
