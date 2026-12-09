export class Input {
    constructor(game) {
        this.game = game;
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

        window.addEventListener('blur', () => {
            this.rightPressed = false;
            this.leftPressed = false;
            this.mobileLeft = false;
            this.mobileRight = false;
            this.mouseX = null;
        });

        this.game.canvas.addEventListener('mousemove', (e) => {
            if (this.game.paused || !this.game.gameStarted || this.game.gameOver || this.game.levelComplete || this.game.silenceMode) return;
            const rect = this.game.canvas.getBoundingClientRect();
            const canvasAspect = this.game.canvas.width / this.game.canvas.height;
            const containerWidth = rect.width;
            const containerHeight = rect.height;
            let displayedWidth, displayedHeight, offsetX, offsetY;

            if (containerWidth / containerHeight > canvasAspect) {
                displayedHeight = containerHeight;
                displayedWidth = containerHeight * canvasAspect;
                offsetX = (containerWidth - displayedWidth) / 2;
                offsetY = 0;
            } else {
                displayedWidth = containerWidth;
                displayedHeight = containerWidth / canvasAspect;
                offsetX = 0;
                offsetY = (containerHeight - displayedHeight) / 2;
            }

            const mouseX = e.clientX - rect.left - offsetX;
            const mouseY = e.clientY - rect.top - offsetY;

            if (mouseX >= 0 && mouseX <= displayedWidth && mouseY >= 0 && mouseY <= displayedHeight) {
                this.mouseX = (mouseX / displayedWidth) * this.game.canvas.width;
            } else {
                this.mouseX = null;
            }
        });

        this.game.canvas.addEventListener('mouseleave', () => {
            this.mouseX = null;
        });

        this.game.canvas.addEventListener('click', () => {
            if (this.game.gameOver) this.game.restart();
            else if (this.game.paused || !this.game.gameStarted) this.game.startGame();
        });

        this.bindMobileButton('.left-btn', 'mobileLeft');
        this.bindMobileButton('.right-btn', 'mobileRight');

        document.getElementById('startButton').addEventListener('click', () => this.game.startGame());
    }

    bindMobileButton(selector, direction) {
        const button = document.querySelector(selector);
        const release = () => { this[direction] = false; };
        button.addEventListener('pointerdown', (event) => {
            const { game } = this;
            if (event.button !== 0 || game.paused || game.silenceMode) return;
            this.mouseX = null;
            this[direction] = true;
        });
        button.addEventListener('pointerup', release);
        button.addEventListener('pointercancel', release);
        button.addEventListener('pointerleave', release);
    }
}