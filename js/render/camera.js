// camera.js — Follow-cam with smoothing, shake, and dynamic zoom
import { Vector2D } from '../physics/vector2d.js';

export class Camera {
    constructor(canvasWidth, canvasHeight) {
        this.position = Vector2D.zero();
        this.target = Vector2D.zero();
        this.canvasWidth = canvasWidth;
        this.canvasHeight = canvasHeight;

        // Smoothing
        this.smoothing = 0.08;

        // Zoom
        this.zoom = 1.0;
        this.targetZoom = 1.0;
        this.zoomSmoothing = 0.05;
        this.minZoom = 0.6;
        this.maxZoom = 1.2;

        // Shake
        this.shakeIntensity = 0;
        this.shakeDuration = 0;
        this.shakeTimer = 0;
        this.shakeOffset = Vector2D.zero();

        // Bounds
        this.minX = -100;
        this.minY = -200;
    }

    follow(target, trioSpread) {
        this.target = target.clone();

        // Dynamic zoom: pull back when trio is spread out
        const spreadZoom = Math.max(this.minZoom, 1.0 - trioSpread * 0.003);
        this.targetZoom = Math.min(this.maxZoom, spreadZoom);
    }

    shake(intensity, duration) {
        this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
        this.shakeDuration = Math.max(this.shakeDuration, duration);
        this.shakeTimer = 0;
    }

    update(dt) {
        // Smooth follow
        this.position = this.position.lerp(this.target, this.smoothing);

        // Smooth zoom
        this.zoom += (this.targetZoom - this.zoom) * this.zoomSmoothing;

        // Update shake
        if (this.shakeDuration > 0) {
            this.shakeTimer += dt;
            const progress = this.shakeTimer / this.shakeDuration;

            if (progress >= 1) {
                this.shakeDuration = 0;
                this.shakeIntensity = 0;
                this.shakeOffset = Vector2D.zero();
            } else {
                const decay = 1 - progress;
                this.shakeOffset = new Vector2D(
                    (Math.random() - 0.5) * 2 * this.shakeIntensity * decay,
                    (Math.random() - 0.5) * 2 * this.shakeIntensity * decay
                );
            }
        }
    }

    applyTransform(ctx) {
        const offsetX = this.canvasWidth / 2 - this.position.x * this.zoom + this.shakeOffset.x;
        const offsetY = this.canvasHeight / 2 - this.position.y * this.zoom + this.shakeOffset.y;

        ctx.setTransform(this.zoom, 0, 0, this.zoom, offsetX, offsetY);
    }

    resetTransform(ctx) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
    }

    // Screen to world coordinates
    screenToWorld(screenX, screenY) {
        const offsetX = this.canvasWidth / 2 - this.position.x * this.zoom;
        const offsetY = this.canvasHeight / 2 - this.position.y * this.zoom;
        return new Vector2D(
            (screenX - offsetX) / this.zoom,
            (screenY - offsetY) / this.zoom
        );
    }

    resize(width, height) {
        this.canvasWidth = width;
        this.canvasHeight = height;
    }
}
