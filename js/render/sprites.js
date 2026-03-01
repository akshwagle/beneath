// sprites.js — Individual character sprite loader
// Loads 3 separate character images instead of a sprite sheet:
//   0: Boy in grey jacket (char1.png)
//   1: Boy in beige shirt (char2.png)
//   2: Girl in pink blouse (char3.png)

const CHARACTER_PATHS = [
    '/assets/char1.png',
    '/assets/char2.png',
    '/assets/char3.png',
];

class SpriteManager {
    constructor() {
        this.images = [null, null, null];
        this.loaded = [false, false, false];
        this.allLoaded = false;
        this.loadPromise = null;
    }

    load() {
        if (this.loadPromise) return this.loadPromise;

        const promises = CHARACTER_PATHS.map((path, index) => {
            return new Promise((resolve, reject) => {
                const img = new Image();
                img.onload = () => {
                    this.images[index] = img;
                    this.loaded[index] = true;
                    console.log(`[Sprites] Loaded character ${index}: ${img.width}×${img.height}`);
                    resolve(img);
                };
                img.onerror = (e) => {
                    console.error(`[Sprites] Failed to load character ${index}:`, e);
                    reject(e);
                };
                img.src = path;
            });
        });

        this.loadPromise = Promise.all(promises).then(() => {
            this.allLoaded = true;
            console.log('[Sprites] All characters loaded!');
        });

        return this.loadPromise;
    }

    /**
     * Draw a character sprite onto the canvas.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} characterIndex - 0, 1, or 2
     * @param {number} x - Center X position
     * @param {number} y - Center Y position
     * @param {number} width - Desired display width
     * @param {number} height - Desired display height
     * @param {object} [options] - Optional: { flipX, alpha, glowColor }
     */
    draw(ctx, characterIndex, x, y, width, height, options = {}) {
        const img = this.images[characterIndex];
        if (!img || !this.loaded[characterIndex]) return false;

        ctx.save();

        // Optional alpha
        if (options.alpha !== undefined) {
            ctx.globalAlpha = options.alpha;
        }

        // Optional glow
        if (options.glowColor) {
            ctx.shadowColor = options.glowColor;
            ctx.shadowBlur = 12;
        }

        // Optional horizontal flip (for facing direction)
        if (options.flipX) {
            ctx.translate(x, y);
            ctx.scale(-1, 1);
            ctx.drawImage(img, -width / 2, -height / 2, width, height);
        } else {
            ctx.drawImage(img, x - width / 2, y - height / 2, width, height);
        }

        ctx.restore();
        return true;
    }
}

// Singleton
export const spriteManager = new SpriteManager();
