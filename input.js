export class Input {
    constructor(game) {
        this.game = game;
        this.rightPressed = false;
        this.leftPressed = false;
        this.mobileLeft = false;
        this.mobileRight = false;
        this.mouseX = null;
    }

    clearMovement() {
        this.rightPressed = false;
        this.leftPressed = false;
        this.mobileLeft = false;
        this.mobileRight = false;
        this.mouseX = null;
    }

    setup() {
        document.addEventListener('keydown', (event) => {
            const { key, code, target, repeat } = event;
            if (target.closest?.('input, textarea, select, [contenteditable]')) return;

            if (key === 'ArrowRight' || key === 'ArrowLeft') {
                event.preventDefault();
                if (!this.game.isPlaying) return;
                this.mouseX = null;
                if (key === 'ArrowRight') this.rightPressed = true;
                else this.leftPressed = true;
            } else if (key === ' ' && !target.closest?.('button')) {
                event.preventDefault();
                if (repeat) return;
                if (this.game.gameOver) this.game.restart();
                else this.game.startGame();
            } else if (!repeat && (code === 'KeyP' || key.toLowerCase() === 'p')) {
                this.game.togglePause();
            }
        });
        document.addEventListener('keyup', (e) => {
            if (e.key === 'ArrowRight') this.rightPressed = false;
            else if (e.key === 'ArrowLeft') this.leftPressed = false;
        });

        window.addEventListener('blur', () => this.clearMovement());

        this.game.canvas.addEventListener('mousemove', (event) => {
            const { game } = this;
            if (!game.isPlaying || game.silenceMode) return;
            const { left, top, width, height } = game.canvas.getBoundingClientRect();
            const x = event.clientX - left;
            const y = event.clientY - top;
            this.mouseX = width > 0 && x >= 0 && x <= width && y >= 0 && y <= height
                ? x * game.canvas.width / width : null;
        });

        this.game.canvas.addEventListener('mouseleave', () => {
            this.mouseX = null;
        });

        document.getElementById('levelStartOverlay').addEventListener('click', (event) => {
            const { game } = this;
            const { left, width } = game.canvas.getBoundingClientRect();
            const aimX = event.target.closest('button') || !width
                ? undefined : (event.clientX - left) * game.canvas.width / width;
            game.startGame(aimX);
        });
        document.getElementById('resumeButton').addEventListener('click', () => this.game.startGame());

        this.bindMobileButton('.left-btn', 'mobileLeft');
        this.bindMobileButton('.right-btn', 'mobileRight');
    }

    bindMobileButton(selector, direction) {
        const button = document.querySelector(selector);
        const release = () => { this[direction] = false; };
        button.addEventListener('pointerdown', (event) => {
            const { game } = this;
            if (event.button !== 0 || !game.isPlaying || game.silenceMode) return;
            this.mouseX = null;
            this[direction] = true;
        });
        button.addEventListener('pointerup', release);
        button.addEventListener('pointercancel', release);
        button.addEventListener('pointerleave', release);
    }
}