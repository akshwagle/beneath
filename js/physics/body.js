// body.js — Physics body with mass, velocity, forces, AABB
import { Vector2D } from './vector2d.js';

export class Body {
    constructor(options = {}) {
        this.position = options.position ? options.position.clone() : Vector2D.zero();
        this.prevPosition = this.position.clone();
        this.velocity = options.velocity ? options.velocity.clone() : Vector2D.zero();
        this.acceleration = Vector2D.zero();
        this.forceAccumulator = Vector2D.zero();

        // Rotation
        this.rotation = options.rotation || 0; // In radians
        this.angularVelocity = options.angularVelocity || 0;
        this.torqueAccumulator = 0;

        this.mass = options.mass || 1;
        this.inverseMass = this.mass > 0 ? 1 / this.mass : 0;

        // AABB dimensions
        this.width = options.width || 30;
        this.height = options.height || 40;

        // Moment of Inertia for a rectangle: mass * (width^2 + height^2) / 12
        this.inertia = (this.mass * (this.width * this.width + this.height * this.height)) / 12;
        this.inverseInertia = this.inertia > 0 ? 1 / this.inertia : 0;

        this.isStatic = options.isStatic || false;
        if (this.isStatic) {
            this.inverseMass = 0;
            this.mass = Infinity;
            this.inertia = Infinity;
            this.inverseInertia = 0;
        }

        this.restitution = options.restitution !== undefined ? options.restitution : 0.05;
        this.friction = options.friction !== undefined ? options.friction : 0.88;
        this.linearDrag = options.linearDrag !== undefined ? options.linearDrag : 2.0;
        this.angularDrag = options.angularDrag !== undefined ? options.angularDrag : 3.0; // Slightly higher than linear to prevent infinite spinning

        // State
        this.grounded = false;
        this.groundedTimer = 0; // frames since last grounded
        this.lastGroundY = 0;

        // For character identification
        this.label = options.label || '';
        this.color = options.color || '#ffffff';
        this.archetype = options.archetype !== undefined ? options.archetype : null;
    }

    // Apply force exactly at the center of mass (no torque)
    applyForce(force) {
        if (this.isStatic) return;
        this.forceAccumulator = this.forceAccumulator.add(force);
    }

    // Apply force at an offset from the center of mass (creates linear force + torque)
    applyForceAtOffset(force, offset) {
        if (this.isStatic) return;
        this.forceAccumulator = this.forceAccumulator.add(force);
        // Torque = cross product of offset and force (offset.x * force.y - offset.y * force.x)
        const torque = offset.x * force.y - offset.y * force.x;
        this.torqueAccumulator += torque;
    }

    // Apply instant velocity change
    applyImpulse(impulse) {
        if (this.isStatic) return;
        this.velocity = this.velocity.add(impulse.scale(this.inverseMass));
    }

    integrate(dt) {
        if (this.isStatic) return;

        this.prevPosition = this.position.clone();

        // Linear Integration
        this.acceleration = this.forceAccumulator.scale(this.inverseMass);
        this.velocity = this.velocity.add(this.acceleration.scale(dt));

        // Angular Integration
        const angularAcceleration = this.torqueAccumulator * this.inverseInertia;
        this.angularVelocity += angularAcceleration * dt;

        // Apply Damping
        const linearDragFactor = Math.exp(-this.linearDrag * dt);
        this.velocity = new Vector2D(
            this.velocity.x * linearDragFactor,
            this.velocity.y
        );

        const angularDragFactor = Math.exp(-this.angularDrag * dt);
        this.angularVelocity *= angularDragFactor;

        // Clamp 
        const maxSpeed = 800;
        if (Math.abs(this.velocity.x) > maxSpeed) {
            this.velocity.x = Math.sign(this.velocity.x) * maxSpeed;
        }
        if (Math.abs(this.velocity.y) > maxSpeed * 1.5) {
            this.velocity.y = Math.sign(this.velocity.y) * maxSpeed * 1.5;
        }

        const maxAngularVelocity = 15; // rad/s
        if (Math.abs(this.angularVelocity) > maxAngularVelocity) {
            this.angularVelocity = Math.sign(this.angularVelocity) * maxAngularVelocity;
        }

        // Apply position and rotation
        this.position = this.position.add(this.velocity.scale(dt));
        this.rotation += this.angularVelocity * dt;

        // Clear forces and torque
        this.forceAccumulator = Vector2D.zero();
        this.torqueAccumulator = 0;

        // Update grounded timer
        if (this.grounded) {
            this.groundedTimer = 0;
        } else {
            this.groundedTimer++;
        }
    }

    // AABB bounds
    get left() { return this.position.x - this.width / 2; }
    get right() { return this.position.x + this.width / 2; }
    get top() { return this.position.y - this.height / 2; }
    get bottom() { return this.position.y + this.height / 2; }

    getBounds() {
        return {
            left: this.left,
            right: this.right,
            top: this.top,
            bottom: this.bottom,
            width: this.width,
            height: this.height
        };
    }

    overlaps(other) {
        return !(this.right < other.left ||
            this.left > other.right ||
            this.bottom < other.top ||
            this.top > other.bottom);
    }
}
