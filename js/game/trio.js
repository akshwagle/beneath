// trio.js — Composite trio body: 3 characters + 2 rope constraints
import { Vector2D } from '../physics/vector2d.js';
import { Constraint } from '../physics/constraint.js';
import { createVariableWeightBody, STYLES, calculatePhysicsStats } from './character.js';

export class Trio {
    constructor(world, weights, names, spawnPosition) {
        this.world = world;
        this.ropeLength = 80;  // Increased from 50 for more slack
        this.swapCooldown = 0;
        this.swapCooldownMax = 18; // frames (~0.3s)

        // Store identities (mapping style index to weight) so we can rotate them
        this.identities = weights.map((w, i) => ({ weight: w, styleIndex: i, originalSlot: i, name: names && names[i] ? names[i] : `Player ${i + 1}` }));

        // Create characters in order: front, middle, back
        this.characters = [];

        for (let i = 0; i < 3; i++) {
            const offsetX = (i - 1) * this.ropeLength;
            const pos = new Vector2D(spawnPosition.x + offsetX, spawnPosition.y);
            const id = this.identities[i];
            const body = createVariableWeightBody(id.styleIndex, id.weight, pos);
            body.originalSlot = id.originalSlot;
            body.label = id.name; // Use the actual player name, not the default
            this.characters.push(body);
            world.addBody(body);
        }

        // Create rope constraints: [0]--rope--[1]--rope--[2]
        this.ropes = [
            new Constraint(this.characters[0], this.characters[1], {
                restLength: this.ropeLength,
                stiffness: 0.55,   // Reduced from 0.95 — softer rope, less yanking
                damping: 0.92,
            }),
            new Constraint(this.characters[1], this.characters[2], {
                restLength: this.ropeLength,
                stiffness: 0.55,
                damping: 0.92,
            }),
        ];

        for (const rope of this.ropes) {
            world.addConstraint(rope);
        }

        // Movement tuning
        this.moveForce = 2800;
        this.jumpForce = 520;
        this.airControlMultiplier = 0.4;
    }

    get totalMass() {
        return this.characters.reduce((sum, c) => sum + c.mass, 0);
    }

    get centerOfMass() {
        return this.world.calculateCenterOfMass(this.characters);
    }

    // Dynamic COM for the Trio
    calculateCenterOfMass() {
        let totalMass = 0;
        let weightedX = 0;
        let weightedY = 0;

        for (const char of this.characters) {
            totalMass += char.mass;
            weightedX += char.position.x * char.mass;
            weightedY += char.position.y * char.mass;
        }

        return new Vector2D(weightedX / totalMass, weightedY / totalMass);
    }

    get isGrounded() {
        return this.characters.some(c => c.grounded);
    }

    get allGrounded() {
        return this.characters.every(c => c.grounded);
    }

    get rotationAngle() {
        return this.world.calculateRotationAngle(this.characters[0], this.characters[2]);
    }

    get imbalance() {
        return this.world.calculateImbalance(this.characters);
    }

    get maxTension() {
        return Math.max(this.ropes[0].tensionSmoothed, this.ropes[1].tensionSmoothed);
    }

    // Unified Anti-Gravity Physics Input Processing
    processInputs(inputs) {
        if (this.swapCooldown > 0) this.swapCooldown--;

        const grounded = this.isGrounded;
        const airControl = grounded ? 1.0 : this.airControlMultiplier;
        const totalMass = this.totalMass;

        let jumpTriggered = false;
        let swapDir = 0;

        // 1. Unified Shared Input
        // If ANY player presses a direction or jump, it applies to the whole system
        let systemDir = 0;
        let systemJump = false;
        let systemSwapLeft = false;
        let systemSwapRight = false;

        for (let i = 0; i < 3; i++) {
            const id = this.identities[i];
            const input = inputs[id.originalSlot];
            if (!input) continue;

            if (input.horizontal !== 0) systemDir = input.horizontal;
            if (input.jump) systemJump = true;
            if (input.swapLeft) systemSwapLeft = true;
            if (input.swapRight) systemSwapRight = true;
        }

        // 2. Horizontal Movement (Global System Force)
        if (systemDir !== 0) {
            // Base move force mapped against total mass (heavier trio = slower accel)
            const baseMoveForce = 150000;
            const acceleration = (baseMoveForce / totalMass) * airControl;

            // Distribute force evenly so the system moves as one unit
            for (const char of this.characters) {
                // Apply force at the center of each body (no torque from horizontal movement directly)
                char.applyForce(new Vector2D(systemDir * acceleration * char.mass, 0));
            }
        }

        // 3. Mass-Sequenced Jumping
        // Triggered for the whole system, but applied differently per character
        // Lighter characters get impulse instantly, heavy characters get it slightly delayed (simulated via smaller initial impulse but longer duration in a full engine, here we use proportional scaling to tilt the setup)
        if (systemJump && (grounded || this.characters.some(c => c.groundedTimer < 5))) {
            const baseJumpForce = 25000;
            const systemJumpImpulse = baseJumpForce * (150 / totalMass); // Reference mass 150

            for (const char of this.characters) {
                // Lighter characters get slightly more upward velocity relative to their mass to initiate an upward arc/tilt
                const weightRatio = char.mass / totalMass;
                // A lighter character (small ratio) gets a slight boost to pull the heavier ones
                const agilityBoost = 1.0 + (0.33 - weightRatio);

                const jumpVelocity = -(systemJumpImpulse * agilityBoost) * char.inverseMass;

                if (char.velocity.y > jumpVelocity * 0.5) {
                    char.velocity.y = jumpVelocity;
                }
                char.grounded = false;
            }
            jumpTriggered = true;
        }

        // 4. Swap (requires all to coordinate or host to trigger)
        // Swap shifts the center of mass instantly
        if (systemSwapLeft && this.allGrounded && this.swapCooldown <= 0) {
            if (this.swapPositions(-1)) swapDir = -1;
        }
        if (systemSwapRight && this.allGrounded && this.swapCooldown <= 0) {
            if (this.swapPositions(1)) swapDir = 1;
        }

        return { jumpTriggered, swapDir };
    }

    swapPositions(direction) {
        // direction: -1 = rotate left, 1 = rotate right
        if (this.swapCooldown > 0) return false;
        if (!this.allGrounded) return false;

        // Rotate the identities
        if (direction === -1) {
            // Front goes to back
            this.identities.push(this.identities.shift());
        } else {
            // Back goes to front
            this.identities.unshift(this.identities.pop());
        }

        // Apply new identities to bodies
        for (let i = 0; i < 3; i++) {
            const id = this.identities[i];
            const body = this.characters[i];

            body.mass = id.weight;
            body.inverseMass = 1 / id.weight;

            const style = STYLES[id.styleIndex];
            body.color = style.color;
            body.label = id.name;
            body.archetype = id.styleIndex; // Used for identifying player input index later
            body.originalSlot = id.originalSlot;
        }

        this.swapCooldown = this.swapCooldownMax;
        return true;
    }

    applyWindForce(windForce, affectedBodies) {
        for (let i = 0; i < 3; i++) {
            const char = this.characters[i];
            if (affectedBodies && !affectedBodies.includes(char)) continue;

            const id = this.identities[i];
            // lighter = more affected by wind
            const windMultiplier = 1.0 + ((70 - id.weight) / 40);
            char.applyForce(windForce.scale(windMultiplier));
        }
    }

    checkDeath(deathY) {
        return this.characters.some(c => c.position.y > deathY);
    }

    reset(spawnPosition, weights, names) {
        this.identities = weights.map((w, i) => ({ weight: w, styleIndex: i, originalSlot: i, name: names && names[i] ? names[i] : `Player ${i + 1}` }));
        for (let i = 0; i < 3; i++) {
            const offsetX = (i - 1) * this.ropeLength;
            const id = this.identities[i];
            const body = this.characters[i];
            body.position = new Vector2D(spawnPosition.x + offsetX, spawnPosition.y);
            body.prevPosition = body.position.clone();
            body.velocity = Vector2D.zero();
            body.mass = id.weight;
            body.inverseMass = 1 / id.weight;

            const style = STYLES[id.styleIndex];
            body.color = style.color;
            body.label = id.name;
            body.archetype = id.styleIndex;
            body.originalSlot = id.originalSlot;
            body.grounded = false;
        }
        this.swapCooldown = 0;
    }
}
