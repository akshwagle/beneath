// world.js — Anti-Gravity physics world: integration, constraints, collisions
import { Vector2D } from './vector2d.js';
import { CollisionSystem } from './collision.js';

export class PhysicsWorld {
    constructor() {
        this.gravity = new Vector2D(0, 980); // pixels/s² downward
        this.bodies = [];
        this.constraints = [];
        this.collisionSystem = new CollisionSystem();
        this.constraintIterations = 4; // reduced from 8 for softer rope
        this.timeScale = 1.0;
    }

    addBody(body) {
        this.bodies.push(body);
        return body;
    }

    addConstraint(constraint) {
        this.constraints.push(constraint);
        return constraint;
    }

    removeBody(body) {
        const idx = this.bodies.indexOf(body);
        if (idx !== -1) this.bodies.splice(idx, 1);
    }

    setPlatforms(platforms) {
        this.collisionSystem.setPlatforms(platforms);
    }

    step(dt) {
        const scaledDt = dt * this.timeScale;

        // 1. Apply gravity to all dynamic bodies
        for (const body of this.bodies) {
            if (!body.isStatic) {
                body.applyForce(this.gravity.scale(body.mass));
            }
        }

        // 2. Integrate positions
        for (const body of this.bodies) {
            body.integrate(scaledDt);
        }

        // 3. Solve constraints (iterative for stability)
        for (let i = 0; i < this.constraintIterations; i++) {
            for (const constraint of this.constraints) {
                constraint.solve();
            }
        }

        // 4. Resolve collisions
        for (const body of this.bodies) {
            if (!body.isStatic) {
                this.collisionSystem.resolveBodyVsPlatforms(body);
            }
        }

        // 5. Post-collision constraint pass (stabilize after collision resolution)
        for (let i = 0; i < 2; i++) {
            for (const constraint of this.constraints) {
                constraint.solve();
            }
        }
    }

    // Calculate center of mass for a set of bodies
    calculateCenterOfMass(bodies) {
        let totalMass = 0;
        let weightedPos = Vector2D.zero();

        for (const body of bodies) {
            if (body.isStatic) continue;
            totalMass += body.mass;
            weightedPos = weightedPos.add(body.position.scale(body.mass));
        }

        if (totalMass < 1e-6) return Vector2D.zero();
        return weightedPos.scale(1 / totalMass);
    }

    // Calculate rotation angle of the trio (how tilted the line is)
    calculateRotationAngle(bodyA, bodyC) {
        const delta = bodyC.position.sub(bodyA.position);
        return Math.atan2(delta.y, delta.x);
    }

    // Calculate imbalance metric (0 = perfectly balanced, 1 = critical)
    calculateImbalance(bodies) {
        if (bodies.length < 2) return 0;

        const first = bodies[0];
        const last = bodies[bodies.length - 1];
        const delta = last.position.sub(first.position);
        const angle = Math.atan2(delta.y, delta.x);

        // Normalize: 0 = horizontal (good), π/2 = vertical (bad)
        const imbalance = Math.abs(Math.sin(angle));
        return Math.min(imbalance * 1.5, 1.0);
    }

    setSlowMotion(scale, duration) {
        this.timeScale = scale;
        if (duration > 0) {
            setTimeout(() => {
                this.timeScale = 1.0;
            }, duration * 1000);
        }
    }
}
