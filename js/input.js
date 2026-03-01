// input.js — Unified keyboard input handler
export class Input {
    constructor() {
        this.keys = {};
        this.justPressed = {};
        this.justReleased = {};

        this._onKeyDown = (e) => {
            if (!this.keys[e.code]) {
                this.justPressed[e.code] = true;
            }
            this.keys[e.code] = true;
            // Prevent default for game keys
            if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space',
                'KeyA', 'KeyD', 'KeyW', 'KeyS', 'Digit1', 'Digit2', 'Digit3',
                'KeyQ', 'KeyE'].includes(e.code)) {
                e.preventDefault();
            }
        };

        this._onKeyUp = (e) => {
            this.keys[e.code] = false;
            this.justReleased[e.code] = true;
        };

        window.addEventListener('keydown', this._onKeyDown);
        window.addEventListener('keyup', this._onKeyUp);
    }

    isDown(code) {
        return !!this.keys[code];
    }

    wasPressed(code) {
        return !!this.justPressed[code];
    }

    wasReleased(code) {
        return !!this.justReleased[code];
    }

    // Call at end of each frame
    flush() {
        this.justPressed = {};
        this.justReleased = {};
    }

    // Movement helpers
    getHorizontal() {
        let h = 0;
        if (this.isDown('ArrowLeft') || this.isDown('KeyA')) h -= 1;
        if (this.isDown('ArrowRight') || this.isDown('KeyD')) h += 1;
        return h;
    }

    wantsJump() {
        return this.wasPressed('Space') || this.wasPressed('ArrowUp') || this.wasPressed('KeyW');
    }

    wantsSwapLeft() {
        return this.wasPressed('KeyQ') || this.wasPressed('Digit1');
    }

    wantsSwapRight() {
        return this.wasPressed('KeyE') || this.wasPressed('Digit3');
    }

    destroy() {
        window.removeEventListener('keydown', this._onKeyDown);
        window.removeEventListener('keyup', this._onKeyUp);
    }
}
