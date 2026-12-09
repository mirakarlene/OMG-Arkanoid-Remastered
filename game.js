import { CONFIG } from './config.js';
import { calculateLevelBonuses, createLevelStats } from './levelBonuses.js';
import { Paddle } from './paddle.js';
import { Ball } from './ball.js';
import { Brick } from './brick.js';
import { Input } from './input.js';
import { Renderer } from './renderer.js';
import { Items } from './items.js';
import { EffectManager } from './effectManager.js';
import { LevelManager } from './levelManager.js';
import { Collision } from './collision.js';

const simulationRate = 60;
const simulationStep = 1000 / simulationRate;
const maxFrameTime = 5 * simulationStep;

export class Game {
    constructor() {
        this.initializeCanvas();
        this.initializeState();
        this.initializeGameObjects();
        this.setupEventListeners();
        this.startGameLoop();
    }

    /**
     * Инициализация холста и DOM-элементов
     */
    initializeCanvas() {
        this.canvas = document.getElementById('gameCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.globalScoreEl = document.getElementById('globalScoreDisplay');
        this.localScoreEl = document.getElementById('localScoreDisplay');
        this.levelEl = document.getElementById('levelDisplay');
        this.livesEl = document.getElementById('livesDisplay');
        this.timeEl = document.getElementById('timeDisplay');
        this.moneyEl = document.getElementById('moneyDisplay');
    }

    /**
     * Инициализация состояния игры
     */
    initializeState() {
        this.globalScore = 0;
        this.localScore = 0;
        this.level = 1;
        this.lives = 3;
        this.gameOver = false;
        this.paused = true;
        this.gameStarted = false;
        this.levelComplete = false;
        this.awaitingLaunch = false;
        this.resultTimeRemaining = 0;

        this.money = 0;
        this.levelTimeSeconds = 0;
        this.levelTimeSteps = 0;
        this.frameTime = null;
        this.accumulatedTime = 0;

        this.silenceMode = false;
        this.silenceCounter = 0;
        this.giantBallTimer = 0;
        this.piercingBallTimer = 0;
        this.paddleEffect = null;
        this.paddleEffectTimer = 0;
        this.shieldCount = 0;

        this.lowBlockTimer = 0;
        this.lowBlockActive = false;
        this.lowBlockTriggered = false;

        this.levelStats = createLevelStats();
    }

    /**
     * Инициализация игровых объектов
     */
    initializeGameObjects() {
        this.balls = [];
        this.bricks = [];
        this.hearts = [];
        this.penalties = [];
        this.shields = [];
        this.particles = [];
        this.scorePopups = [];

        this.paddle = new Paddle(this);
        this.levelManager = new LevelManager(this);
        this.input = new Input(this);
        this.renderer = new Renderer(this);
        this.collision = new Collision(this);
        this.effectManager = new EffectManager(this);
        this.items = new Items(this);

        this.scoreAnimations = new Map();

        this.loadLevel(this.level);
        this.prepareLaunch();
    }

    /**
     * Настройка обработчиков событий
     */
    setupEventListeners() {
        this.input.setup();
        document.getElementById('restartButton').addEventListener('click', () => this.restart());
        this.setupImport();
    }

    /**
     * Запуск игрового цикла
     */
    startGameLoop() {
        this.updateScore();
        this.gameLoop = this.gameLoop.bind(this);
        requestAnimationFrame(this.gameLoop);
    }

    setupImport() {
        const showBtn = document.getElementById('showImportBtn');
        const importArea = document.getElementById('importArea');
        const importBtn = document.getElementById('importLevelBtn');
        const codeInput = document.getElementById('levelCodeInput');
        const pasteBtn = document.getElementById('pasteFromClipboardBtn');

        showBtn.addEventListener('click', () => {
            importArea.style.display = importArea.style.display === 'flex' ? 'none' : 'flex';
        });

        importBtn.addEventListener('click', () => {
            try {
                const json = codeInput.value.trim();
                if (!json) return;
                const blocks = JSON.parse(json);
                if (this.importLevel(blocks)) {
                    importArea.style.display = 'none';
                    codeInput.value = '';
                }
            } catch (e) {
                alert('Ошибка парсинга JSON: ' + e.message);
            }
        });

        pasteBtn.addEventListener('click', async () => {
            try {
                const text = await navigator.clipboard.readText();
                if (!text) {
                    alert('Буфер обмена пуст');
                    return;
                }
                const blocks = JSON.parse(text);
                if (this.importLevel(blocks)) {
                    importArea.style.display = 'none';
                }
            } catch (e) {
                if (e.name === 'NotAllowedError') {
                    alert('Нет разрешения на чтение буфера обмена. Вставьте вручную через кнопку "Ручной ввод".');
                } else if (e instanceof SyntaxError) {
                    alert('Содержимое буфера не является валидным JSON.');
                } else {
                    alert('Ошибка: ' + e.message);
                }
            }
        });
    }

    importLevel(blocksArray) {
        if (this.levelComplete || this.gameOver) {
            alert('Загружайте уровни до начала игры или во время партии.');
            return false;
        }
        if (!Array.isArray(blocksArray) || blocksArray.length === 0) {
            alert('Уровень должен содержать непустой массив блоков.');
            return false;
        }

        const newBricks = [];
        for (const [index, block] of blocksArray.entries()) {
            const { x, y, width, height, type, color } = block ?? {};
            const hits = block?.hits ?? 1;
            const shape = block?.shape ?? 'rect';
            const dimensions = [x, y, width, height];
            if (!dimensions.every(Number.isFinite) || width <= 0 || height <= 0 ||
                !Number.isSafeInteger(hits) || hits < 1 ||
                typeof type !== 'string' || !type.trim() ||
                typeof shape !== 'string' || !shape.trim() ||
                (color != null && typeof color !== 'string')) {
                alert("Некорректный блок №" + (index + 1) + ". Проверьте координаты, размеры, тип и свойства блока.");
                return false;
            }
            const brick = new Brick(x, y, width, height, type, hits, color, shape);
            if (type === 'chrono') {
                const bounds = brick.boundsAt();
                if (bounds.left < 0 || bounds.top < 0 || bounds.right > this.canvas.width || bounds.bottom > this.canvas.height) {
                    alert('Хроноблок №' + (index + 1) + ' должен целиком помещаться на поле.');
                    return false;
                }
            }
            newBricks.push(brick);
        }

        this.bricks = newBricks;
        this.createScorePopup(this.canvas.width / 2, 100, 'Уровень загружен');
        return true;
    }

    prepareLaunch() {
        this.paddle.resetPosition();
        this.input.clearMovement();
        const width = this.paddle.effectiveWidth;
        const center = this.paddle.x + width / 2;
        this.launchOffset = width * (this.level % 2 ? 0.18 : -0.18);
        const ball = new Ball(center + this.launchOffset, this.paddle.y, 0, 0, this);
        if (this.giantBallTimer > 0) ball.radius = 40;
        ball.y -= ball.radius;
        this.balls = [ball];
        this.awaitingLaunch = true;
        this.paused = true;
        this.accumulatedTime = 0;
        document.getElementById('levelStartTheme').textContent = this.levelManager.layout(this.level).title;
        document.getElementById('levelStartNumber').textContent = this.level;
        document.getElementById('pauseOverlay').classList.add('hidden');
        document.getElementById('levelStartOverlay').classList.remove('hidden');
        document.getElementById('startButton').focus({ preventScroll: true });
    }

    /**
     * Обновление UI счета
     */
    updateScore() {
        this.renderScore(this.globalScoreEl, this.globalScore);
        this.renderScore(this.localScoreEl, this.localScore);
        this.levelEl.textContent = this.level;
        this.livesEl.textContent = this.lives;
        this.renderScore(this.moneyEl, this.money);
    }

    resetLevelTimer() {
        this.levelTimeSteps = 0;
        this.levelTimeSeconds = 0;
        this.updateTimeDisplay();
    }

    updateTimeDisplay() {
        const mins = Math.floor(this.levelTimeSeconds / 60);
        const secs = this.levelTimeSeconds % 60;
        this.timeEl.textContent = `${mins.toString().padStart(2,'0')}:${secs.toString().padStart(2,'0')}`;
    }

    loadLevel(levelNum) {
        this.bricks = this.levelManager.loadLevel(levelNum);
    }

    nextLevel() {
        if (!this.levelComplete) return;
        this.level++;
        this.resetLevelState();
        this.loadLevel(this.level);
        this.prepareLaunch();
    }

    resetLevelState() {
        this.levelComplete = false;
        this.resultTimeRemaining = 0;
        this.localScore = 0;
        this.levelStats = createLevelStats();
        this.resetLevelTimer();
        this.resetEffects();
        this.clearItems();
        this.particles = [];
        this.scorePopups = [];
        document.getElementById('levelCompleteOverlay').classList.add('hidden');
        this.updateScore();
    }

    resetEffects() {
        this.silenceMode = false;
        this.silenceCounter = 0;
        this.giantBallTimer = 0;
        this.piercingBallTimer = 0;
        this.paddleEffect = null;
        this.paddleEffectTimer = 0;
        this.shieldCount = 0;
        this.lowBlockTimer = 0;
        this.lowBlockActive = false;
        this.lowBlockTriggered = false;
        this.paddle.resetSpeed();
        this.balls.forEach(b => b.clearEffects());
    }

    clearItems() {
        this.hearts = [];
        this.penalties = [];
        this.shields = [];
    }

    gameOverHandler() {
        const finalScore = this.globalScore + (this.levelComplete ? 0 : this.localScore);
        this.gameOver = true;
        this.paused = true;
        this.awaitingLaunch = false;
        this.resultTimeRemaining = 0;
        this.input.clearMovement();
        document.getElementById('levelCompleteOverlay').classList.add('hidden');
        document.getElementById('levelStartOverlay').classList.add('hidden');
        document.getElementById('pauseOverlay').classList.add('hidden');
        document.getElementById('finalScoreDisplay').textContent = finalScore;
        document.getElementById('gameOverOverlay').classList.remove('hidden');
        document.getElementById('restartButton').focus({ preventScroll: true });
    }

    restart() {
        this.globalScore = 0;
        this.level = 1;
        this.lives = 3;
        this.money = 0;
        this.gameOver = false;
        this.gameStarted = false;
        this.resetLevelState();
        this.loadLevel(this.level);
        document.getElementById('gameOverOverlay').classList.add('hidden');
        this.prepareLaunch();
    }

    startGame(aimX) {
        if (this.gameOver || this.levelComplete) return;
        if (this.awaitingLaunch) {
            const halfWidth = this.paddle.effectiveWidth / 2;
            const center = this.paddle.x + halfWidth;
            const maxOffset = halfWidth * 0.8;
            const offset = Number.isFinite(aimX)
                ? Math.max(-maxOffset, Math.min(maxOffset, aimX - center)) : this.launchOffset;
            const angle = offset / halfWidth * Math.PI / 3;
            const speed = CONFIG.ball.speed * Math.SQRT2;
            const ball = this.balls[0];
            ball.x = center + offset;
            ball.speedX = Math.sin(angle) * speed;
            ball.speedY = -Math.cos(angle) * speed;
            this.awaitingLaunch = false;
            this.gameStarted = true;
            this.accumulatedTime = 0;
            document.getElementById('levelStartOverlay').classList.add('hidden');
        }
        this.paused = false;
        document.getElementById('pauseOverlay').classList.add('hidden');
    }

    togglePause() {
        if (this.gameOver || this.levelComplete || this.awaitingLaunch || !this.gameStarted) return;
        this.paused = !this.paused;
        this.input.clearMovement();
        document.getElementById('pauseOverlay').classList.toggle('hidden', !this.paused);
        if (this.paused) document.getElementById('resumeButton').focus({ preventScroll: true });
    }

    addScore(points, isYellow = false) {
        this.localScore += points;
        this.renderScore(this.localScoreEl, this.localScore, 200);
        if (isYellow) {
            this.levelStats.yellowBlocks++;
        }
    }

    /**
     * Уменьшает количество жизней и устанавливает флаг потери жизни
     */
    loseLife() {
        this.lives = Math.max(0, this.lives - 1);
        this.levelStats.livesLost++;
        this.updateScore();
        if (this.lives === 0) this.gameOverHandler();
    }

    renderScore(element, value, duration = 0) {
        const previousFrame = this.scoreAnimations.get(element);
        if (previousFrame !== undefined) {
            cancelAnimationFrame(previousFrame);
            this.scoreAnimations.delete(element);
        }

        const start = Number(element.textContent);
        if (!duration || start === value) {
            element.textContent = value;
            return;
        }

        const startTime = performance.now();
        const animate = (now) => {
            const progress = Math.min(1, Math.max(0, (now - startTime) / duration));
            element.textContent = Math.floor(start + (value - start) * progress);
            if (progress === 1) {
                this.scoreAnimations.delete(element);
            } else {
                this.scoreAnimations.set(element, requestAnimationFrame(animate));
            }
        };
        this.scoreAnimations.set(element, requestAnimationFrame(animate));
    }

    checkLevelComplete() {
        if (!this.isPlaying || this.bricks.some(brick => brick.active)) return false;

        const bonuses = calculateLevelBonuses({
            seconds: this.levelTimeSteps / simulationRate,
            score: this.localScore,
            stats: this.levelStats,
            balls: this.balls,
        });
        const total = bonuses.reduce((sum, bonus) => sum + bonus.value, 0);
        this.levelComplete = true;
        this.paused = true;
        this.money += total;
        this.globalScore += this.localScore;
        this.resultTimeRemaining = 5000;

        const rows = bonuses.map(({ name, value }) => {
            const row = document.createElement('li');
            row.className = 'bonus-item';
            const label = document.createElement('span');
            label.textContent = name;
            const amount = document.createElement('strong');
            amount.textContent = '+' + value;
            row.append(label, amount);
            return row;
        });
        const container = document.getElementById('bonusContainer');
        container.replaceChildren(...rows);
        container.scrollTop = 0;
        document.getElementById('levelBonusTotal').textContent = '+' + total;
        document.getElementById('levelTimer').textContent = '5';
        document.getElementById('levelCompleteOverlay').classList.remove('hidden');
        this.renderScore(this.moneyEl, this.money, 500);
        this.renderScore(this.globalScoreEl, this.globalScore, 500);
        return true;
    }

    updateLevelResults(elapsed) {
        if (document.hidden) return;
        this.resultTimeRemaining = Math.max(0, this.resultTimeRemaining - Math.min(elapsed, 250));
        const timer = document.getElementById('levelTimer');
        const seconds = String(Math.ceil(this.resultTimeRemaining / 1000));
        if (timer.textContent !== seconds) timer.textContent = seconds;
        if (this.resultTimeRemaining === 0) this.nextLevel();
    }

    get isPlaying() {
        return this.gameStarted && !this.paused && !this.awaitingLaunch && !this.gameOver && !this.levelComplete;
    }

    gameLoop(now) {
        const elapsed = this.frameTime === null ? 0 : now - this.frameTime;
        this.frameTime = now;
        if (this.levelComplete && !this.gameOver) this.updateLevelResults(elapsed);
        if (this.isPlaying) {
            this.accumulatedTime = Math.min(maxFrameTime, this.accumulatedTime + elapsed);
            while (this.isPlaying && this.accumulatedTime + 1e-6 >= simulationStep) {
                this.accumulatedTime = Math.max(0, this.accumulatedTime - simulationStep);
                this.update();
            }
        } else {
            this.accumulatedTime = 0;
        }
        this.renderer.draw(now);
        requestAnimationFrame(this.gameLoop);
    }

    update() {
        if (++this.levelTimeSteps % simulationRate === 0) {
            this.levelTimeSeconds++;
            this.updateTimeDisplay();
        }

        this.paddle.move();
        const ballCount = this.balls.length;
        for (let i = 0; i < ballCount; i++) this.collision.advanceBall(this.balls[i]);
        if (this.balls.some(ball => !ball.active)) {
            const active = this.balls.filter(ball => ball.active);
            this.levelStats.ballsLost += this.balls.length - active.length;
            this.balls = active;
        }

        if (this.balls.length === 0) {
            this.loseLife();
            if (!this.gameOver && !this.checkLevelComplete()) this.prepareLaunch();
            return;
        }

        this.updateBricks();
        this.renderer.updateDecor();
        this.items.update();
        if (this.gameOver) return;
        this.effectManager.updateTimers();

        this.updateParticles();
        this.updateScorePopups();
        this.checkLevelComplete();
    }

    /**
     * Обновление состояния блоков
     */
    updateBricks() {
        for (let i = 0; i < this.bricks.length; i++) {
            const brick = this.bricks[i];
            if (!brick.active) continue;
            if (brick.movable && (brick.vx !== 0 || brick.vy !== 0)) {
                this.updateMovableBrick(i, brick);
            }
        }
    }

    /**
     * Обновление подвижного блока
     * @param {number} i - Индекс блока
     * @param {Brick} brick - Блок для обновления
     */
    updateMovableBrick(i, brick) {
        let oldX = brick.x;
        let oldY = brick.y;
        brick.x += brick.vx;
        brick.y += brick.vy;

        this.handleBrickBoundaries(brick);
        
        this.handleBrickCollisions(i, brick, oldX, oldY);
        
        this.updateBrickVelocity(brick);
    }

    /**
     * Обработка границ блока
     * @param {Brick} brick - Блок для обработки
     */
    handleBrickBoundaries(brick) {
        if (brick.x < 0) { 
            brick.x = 0; 
            brick.vx = -brick.vx * 0.5; 
        }
        if (brick.x + brick.width > this.canvas.width) { 
            brick.x = this.canvas.width - brick.width; 
            brick.vx = -brick.vx * 0.5; 
        }
        if (brick.y < 0) { 
            brick.y = 0; 
            brick.vy = -brick.vy * 0.5; 
        }
        if (brick.y + brick.height > this.canvas.height) {
            brick.active = false;
            this.createScorePopup(brick.x + brick.width/2, brick.y, 'Лампа упала');
            return;
        }
    }

    /**
     * Обработка коллизий блока с другими блоками
     * @param {number} i - Индекс блока
     * @param {Brick} brick - Блок для обработки
     * @param {number} oldX - Старая позиция X
     * @param {number} oldY - Старая позиция Y
     */
    handleBrickCollisions(i, brick, oldX, oldY) {
        for (let j = i + 1; j < this.bricks.length; j++) {
            const other = this.bricks[j];
            if (!other.active || !other.movable) continue;
            
            if (brick.x < other.x + other.width && brick.x + brick.width > other.x &&
                brick.y < other.y + other.height && brick.y + brick.height > other.y) {
                
                this.handleBrickBrickCollision(brick, other, oldX, oldY);
                break;
            }
        }
    }

    /**
     * Обработка коллизии двух блоков
     * @param {Brick} brick - Первый блок
     * @param {Brick} other - Второй блок
     * @param {number} oldX - Старая позиция X первого блока
     * @param {number} oldY - Старая позиция Y первого блока
     */
    handleBrickBrickCollision(brick, other, oldX, oldY) {
        let vx1 = brick.vx, vy1 = brick.vy;
        let vx2 = other.vx, vy2 = other.vy;
        brick.vx = vx2 * 0.9;
        brick.vy = vy2 * 0.9;
        other.vx = vx1 * 0.9;
        other.vy = vy1 * 0.9;
        
        let overlapX = (brick.x + brick.width/2) - (other.x + other.width/2);
        let overlapY = (brick.y + brick.height/2) - (other.y + other.height/2);
        
        if (Math.abs(overlapX) > Math.abs(overlapY)) {
            brick.x = oldX;
            brick.y = oldY;
        } else {
            brick.x = oldX;
            brick.y = oldY;
        }
    }

    /**
     * Обновление скорости блока
     * @param {Brick} brick - Блок для обработки
     */
    updateBrickVelocity(brick) {
        brick.vx *= 0.98;
        brick.vy *= 0.98;
        if (Math.abs(brick.vx) < 0.1) brick.vx = 0;
        if (Math.abs(brick.vy) < 0.1) brick.vy = 0;
    }

    /**
     * Обновление частиц
     */
    updateParticles() {
        this.particles = this.particles.filter(p => {
            p.x += p.vx;
            p.y += p.vy;
            p.vy += 0.15;
            p.life -= 0.015;
            p.size *= 0.98;
            return p.life > 0 && p.y < this.canvas.height + 50;
        });
    }

    /**
     * Обновление всплывающих подсказок со счетом
     */
    updateScorePopups() {
        this.scorePopups = this.scorePopups.filter(s => {
            s.y -= 0.7;
            s.life -= 0.014;
            return s.life > 0;
        });
    }

    createParticles(x, y, color, count = 8) {
        for (let i = 0; i < count; i++) {
            this.particles.push({
                x, y,
                vx: (Math.random() - 0.5) * 6,
                vy: (Math.random() - 0.5) * 6,
                size: Math.random() * 4 + 2,
                color: color,
                life: 0.7 + Math.random() * 0.3
            });
        }
    }

    createScorePopup(x, y, value, tone = typeof value === 'number' ? 'score' : 'effect') {
        this.scorePopups.push({ x, y, value, tone, life: 1 });
    }

    createHeart(x, y) {
        this.hearts.push({ x, y, width: 20, height: 20, speed: 2 });
    }

    createPenalty(x, y) {
        this.penalties.push({ x, y, width: 20, height: 20, speed: 2 });
    }

    createShield(x, y) {
        this.shields.push({ x, y, width: 20, height: 20, speed: 2 });
    }
}