// collision.js — AABB collision detection & resolution for bodies vs platforms
import { Vector2D } from './vector2d.js';

export class CollisionSystem {
    constructor() {
        this.platforms = [];
    }

    addPlatform(platform) {
        this.platforms.push(platform);
    }

    setPlatforms(platforms) {
        this.platforms = platforms;
    }

    resolveBodyVsPlatforms(body) {
        body.grounded = false;

        for (const platform of this.platforms) {
            if (!platform.active) continue;

            const bounds = platform.getBounds();

            // Get transformed bounds for tilting platforms
            if (platform.isTilting) {
                this.resolveBodyVsTiltPlatform(body, platform);
                continue;
            }

            // Standard AABB collision
            const overlapX = Math.min(body.right - bounds.left, bounds.right - body.left);
            const overlapY = Math.min(body.bottom - bounds.top, bounds.bottom - body.top);

            if (overlapX <= 0 || overlapY <= 0) continue;

            // One-way platform: only collide from above
            if (platform.oneWay) {
                if (body.prevPosition.y + body.height / 2 > bounds.top + 5) continue;
                if (body.velocity.y < 0) continue;
            }

            // Resolve smallest overlap axis
            if (overlapY < overlapX) {
                // Vertical resolution
                if (body.position.y < bounds.top) {
                    // Landing on top
                    body.position.y = bounds.top - body.height / 2;
                    if (body.velocity.y > 0) {
                        body.velocity.y *= -body.restitution;
                        if (Math.abs(body.velocity.y) < 20) body.velocity.y = 0;
                    }
                    body.grounded = true;
                    body.lastGroundY = body.position.y;
                } else if (!platform.oneWay) {
                    // Hitting from below
                    body.position.y = bounds.bottom + body.height / 2;
                    if (body.velocity.y < 0) {
                        body.velocity.y *= -body.restitution;
                    }
                }
            } else if (!platform.oneWay) {
                // Horizontal resolution
                if (body.position.x < bounds.left) {
                    body.position.x = bounds.left - body.width / 2;
                } else {
                    body.position.x = bounds.right + body.width / 2;
                }
                body.velocity.x *= -body.restitution;
            }
        }
    }

    resolveBodyVsTiltPlatform(body, platform) {
        // Get the four corners of the tilted platform
        const corners = platform.getCorners();
        if (!corners) return;

        // Use SAT-lite: project body onto platform's local space
        const cos = Math.cos(-platform.angle);
        const sin = Math.sin(-platform.angle);
        const cx = platform.pivotX;
        const cy = platform.pivotY;

        // Transform body position to platform local space
        const dx = body.position.x - cx;
        const dy = body.position.y - cy;
        const localX = dx * cos - dy * sin;
        const localY = dx * sin + dy * cos;

        const halfW = platform.width / 2;
        const halfH = platform.height / 2;

        // Check if body is within platform bounds in local space
        const bHalfW = body.width / 2;
        const bHalfH = body.height / 2;

        const overlapX = Math.min(localX + bHalfW - (-halfW), halfW - (localX - bHalfW));
        const overlapY = Math.min(localY + bHalfH - (-halfH), halfH - (localY - bHalfH));

        if (overlapX <= 0 || overlapY <= 0) return;

        // Only resolve top collision (landing on tilted surface)
        if (localY < 0 && overlapY < overlapX) {
            // Push body up in local space, then transform back
            const newLocalY = -halfH - bHalfH;
            const newDx = localX * Math.cos(platform.angle) - newLocalY * Math.sin(platform.angle);
            const newDy = localX * Math.sin(platform.angle) + newLocalY * Math.cos(platform.angle);

            body.position.x = cx + newDx;
            body.position.y = cy + newDy;

            if (body.velocity.y > 0) {
                body.velocity.y *= -body.restitution;
                if (Math.abs(body.velocity.y) < 20) body.velocity.y = 0;
            }
            body.grounded = true;
            body.lastGroundY = body.position.y;
        }
    }

    checkDeathPlane(body, deathY) {
        return body.position.y > deathY;
    }

    isInZone(body, zone) {
        return (body.position.x > zone.x &&
            body.position.x < zone.x + zone.width &&
            body.position.y > zone.y &&
            body.position.y < zone.y + zone.height);
    }
}
