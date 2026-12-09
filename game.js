import { CONFIG, THEME_NAME } from './config.js';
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

        // Статистика для бонусов
        this.yellowBlocksDestroyed = 0;
        this.livesLostThisLevel = false;
        this.ballsLostThisLevel = false;
        this.extraBallCount = 0;
        this.goldenBallPresent = false;
        this.blackBallPresent = false;
        this.highSpeedBalls = false;
        this.sourHomingActivated = false;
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

        this.levelTimerValue = 5;
        this.levelTimerRequest = null;
        this.scoreAnimations = new Map();

        this.loadLevel(this.level);
        this.initBall();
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
        this.showLevelStartAnimation();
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
            newBricks.push(new Brick(x, y, width, height, type, hits, color, shape));
        }

        this.bricks = newBricks;
        this.createScorePopup(this.canvas.width / 2, 100, 'УРОВЕНЬ ЗАГРУЖЕН');
        return true;
    }

    initBall() {
        const ball = new Ball(
            this.canvas.width / 2,
            this.canvas.height - 50,
            CONFIG.ball.speed * (Math.random() > 0.5 ? 1 : -1),
            -CONFIG.ball.speed,
            this
        );
        ball.active = true;
        if (this.giantBallTimer > 0) {
            ball.radius = 40;
        }
        this.balls = [ball];
    }

    resetBall() {
        this.initBall();
        this.paddle.resetPosition();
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

    showLevelStartAnimation() {
        const overlay = document.getElementById('levelStartOverlay');
        const themeSpan = document.getElementById('levelStartTheme');
        const levelSpan = document.getElementById('levelStartNumber');
        themeSpan.textContent = THEME_NAME;
        levelSpan.textContent = `Ур. ${this.level}`;
        overlay.style.display = 'flex';
        setTimeout(() => {
            overlay.style.display = 'none';
        }, 2800);
    }

    nextLevel() {
        this.level++;
        this.resetLevelState();
        this.loadLevel(this.level);
        this.initBall();
        this.resetLevelTimer();
        document.getElementById('levelCompleteOverlay').classList.add('hidden');
        this.showLevelStartAnimation();
    }

    /**
     * Сброс состояния уровня
     */
    resetLevelState() {
        this.levelComplete = false;
        this.paused = false;
        this.resetEffects();
        this.clearItems();
        this.particles = [];
        this.scorePopups = [];
        
        // Сброс статистики уровня
        this.yellowBlocksDestroyed = 0;
        this.livesLostThisLevel = false;
        this.ballsLostThisLevel = false;
        this.extraBallCount = 0;
        this.goldenBallPresent = false;
        this.blackBallPresent = false;
        this.highSpeedBalls = false;
        this.sourHomingActivated = false;
        this.localScore = 0;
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
        this.gameOver = true;
        this.paused = true;
        document.getElementById('finalScoreDisplay').textContent = this.globalScore + this.localScore;
        document.getElementById('gameOverOverlay').classList.remove('hidden');
        document.getElementById('restartButton').focus();
    }

    restart() {
        this.globalScore = 0;
        this.localScore = 0;
        this.level = 1;
        this.lives = 3;
        this.money = 0;
        this.resetLevelTimer();
        this.gameOver = false;
        this.paused = true;
        this.gameStarted = false;
        this.levelComplete = false;
        
        this.resetEffects();
        this.clearItems();
        this.particles = [];
        this.scorePopups = [];
        
        this.loadLevel(this.level);
        this.initBall();
        this.updateScore();
        document.getElementById('levelCompleteOverlay').classList.add('hidden');
        document.getElementById('pauseOverlay').classList.remove('hidden');
        document.getElementById('gameOverOverlay').classList.add('hidden');
        this.showLevelStartAnimation();
        
        // Сброс статистики уровня
        this.yellowBlocksDestroyed = 0;
        this.livesLostThisLevel = false;
        this.ballsLostThisLevel = false;
        this.extraBallCount = 0;
        this.goldenBallPresent = false;
        this.blackBallPresent = false;
        this.highSpeedBalls = false;
        this.sourHomingActivated = false;
    }

    startGame() {
        if (this.gameOver || this.levelComplete) return;
        if (!this.gameStarted) {
            this.gameStarted = true;
            this.paused = false;
            document.getElementById('pauseOverlay').classList.add('hidden');
            this.resetLevelTimer();
        } else if (this.paused) {
            this.paused = false;
            document.getElementById('pauseOverlay').classList.add('hidden');
        }
    }

    togglePause() {
        if (this.gameOver || this.levelComplete || !this.gameStarted) return;
        this.paused = !this.paused;
        if (this.paused) {
            document.getElementById('pauseOverlay').classList.remove('hidden');
        } else {
            document.getElementById('pauseOverlay').classList.add('hidden');
        }
    }

    addScore(points, isYellow = false) {
        this.localScore += points;
        this.renderScore(this.localScoreEl, this.localScore, 200);
        if (isYellow) {
            this.yellowBlocksDestroyed++;
        }
    }

    /**
     * Уменьшает количество жизней и устанавливает флаг потери жизни
     */
    loseLife() {
        this.lives = Math.max(0, this.lives - 1);
        this.livesLostThisLevel = true;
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

    /**
     * Проверка завершения уровня и отображение бонусов
     */
    checkLevelComplete() {
        if (this.bricks.every(b => !b.active) && !this.levelComplete && !this.gameOver) {
            this.levelComplete = true;
            this.paused = true;
            
            this.collectLevelStatistics();
            this.showLevelCompleteOverlay();
        }
    }

    /**
     * Сбор статистики уровня для расчета бонусов
     */
    collectLevelStatistics() {
        this.extraBallCount = Math.max(0, this.balls.length - 1);
        this.goldenBallPresent = this.balls.some(b => b.goldMode);
        this.blackBallPresent = this.balls.some(b => b.blackMode);
        this.highSpeedBalls = this.balls.some(b => Math.hypot(b.speedX, b.speedY) > 8);
    }

    /**
     * Отображение экрана завершения уровня
     */
    showLevelCompleteOverlay() {
        const bonuses = this.calculateBonuses();
        const totalBonusMoney = this.calculateTotalBonus(bonuses);
        this.money += totalBonusMoney;
        this.globalScore += this.localScore;
        
        this.setupLevelCompleteOverlay(bonuses, totalBonusMoney);
        this.startLevelCompleteTimer();
    }

    /**
     * Расчет бонусов за уровень
     * @returns {Array} Массив бонусов
     */
    calculateBonuses() {
        const bonuses = [];
        
        bonuses.push({ name: 'Прохождение уровня', value: CONFIG.bonuses.levelComplete });
        
        if (this.levelTimeSeconds < 30) {
            bonuses.push({ name: 'Меньше 30 секунд', value: CONFIG.bonuses.under30sec });
        } else if (this.levelTimeSeconds < 60) {
            bonuses.push({ name: 'Меньше минуты', value: CONFIG.bonuses.under60sec });
        }

        if (!this.sourHomingActivated) {
            bonuses.push({ name: 'Без кислого гоминга', value: CONFIG.bonuses.noSourHoming });
        }

        if (this.yellowBlocksDestroyed > 0) {
            const yellowBonus = this.yellowBlocksDestroyed * CONFIG.bonuses.perYellowBlock;
            bonuses.push({ name: `Жёлтые блоки (${this.yellowBlocksDestroyed})`, value: yellowBonus });
        }

        if (this.extraBallCount > 0) {
            const extraBonus = this.extraBallCount * CONFIG.bonuses.extraBall;
            bonuses.push({ name: `Лишние шары (${this.extraBallCount})`, value: extraBonus });
        }

        if (this.goldenBallPresent) {
            bonuses.push({ name: 'Золотой шар', value: CONFIG.bonuses.goldenBall });
        }

        if (!this.livesLostThisLevel) {
            bonuses.push({ name: 'Без потери жизни', value: CONFIG.bonuses.noLifeLost });
        }

        if (!this.ballsLostThisLevel) {
            bonuses.push({ name: 'Без потери шаров', value: CONFIG.bonuses.noBallLost });
        }

        if (this.blackBallPresent) {
            bonuses.push({ name: 'Чёрный шар', value: CONFIG.bonuses.blackBallPresent });
        }

        if (this.highSpeedBalls) {
            bonuses.push({ name: 'Высокая скорость шаров', value: CONFIG.bonuses.highSpeed });
        }

        const localScoreContribution = Math.floor(this.localScore * 0.1);
        if (localScoreContribution > 0) {
            bonuses.push({ name: '10% от очков уровня', value: localScoreContribution });
        }

        return bonuses;
    }

    /**
     * Расчет общей суммы бонусов
     * @param {Array} bonuses - Массив бонусов
     * @returns {number} Общая сумма бонусов
     */
    calculateTotalBonus(bonuses) {
        return bonuses.reduce((sum, bonus) => sum + bonus.value, 0);
    }

    /**
     * Настройка экрана завершения уровня
     * @param {Array} bonuses - Массив бонусов
     * @param {number} totalBonusMoney - Общая сумма бонусов
     */
    setupLevelCompleteOverlay(bonuses, totalBonusMoney) {
        const overlay = document.getElementById('levelCompleteOverlay');
        const textEl = document.getElementById('levelCompleteText');
        const bonusContainer = document.getElementById('bonusContainer');
        
        bonusContainer.innerHTML = '';
        textEl.textContent = '';
        
        // Анимация печатания текста "УРОВЕНЬ ПРОЙДЕН"
        const fullText = 'УРОВЕНЬ ПРОЙДЕН!';
        this.animateTextTyping(fullText, textEl, () => {
            this.animateBonuses(bonuses, bonusContainer, totalBonusMoney);
        });
        
        overlay.classList.remove('hidden');
    }

    /**
     * Анимация появления текста
     * @param {string} text - Текст для анимации
     * @param {HTMLElement} element - Элемент для отображения текста
     * @param {Function} onComplete - Функция, вызываемая после завершения анимации
     */
    animateTextTyping(text, element, onComplete) {
        let i = 0;
        const typingInterval = setInterval(() => {
            if (!this.levelComplete) {
                clearInterval(typingInterval);
                return;
            }
            element.textContent += text[i];
            i++;
            if (i >= text.length) {
                clearInterval(typingInterval);
                onComplete();
            }
        }, 100);
    }

    /**
     * Анимация появления бонусов
     * @param {Array} bonuses - Массив бонусов
     * @param {HTMLElement} container - Контейнер для бонусов
     * @param {number} totalBonusMoney - Общая сумма бонусов
     */
    animateBonuses(bonuses, container, totalBonusMoney) {
        let bonusIndex = 0;
        const showNextBonus = () => {
            if (!this.levelComplete) return;
            if (bonusIndex < bonuses.length) {
                const b = bonuses[bonusIndex];
                const div = document.createElement('div');
                div.className = 'bonus-item';
                div.innerHTML = `<span>${b.name}</span><span>+${b.value}$</span>`;
                container.appendChild(div);
                bonusIndex++;
                setTimeout(showNextBonus, 150);
            } else {
                this.showTotalBonus(totalBonusMoney, container);
            }
        };
        showNextBonus();
    }

    /**
     * Отображение итогового бонуса и запуск анимации
     * @param {number} totalBonusMoney - Общая сумма бонусов
     * @param {HTMLElement} container - Контейнер для бонусов
     */
    showTotalBonus(totalBonusMoney, container) {
        const totalDiv = document.createElement('div');
        totalDiv.className = 'bonus-total';
        totalDiv.innerHTML = `ИТОГО: +${totalBonusMoney}$`;
        container.appendChild(totalDiv);

        this.renderScore(this.moneyEl, this.money, 500);
        this.renderScore(this.globalScoreEl, this.globalScore, 500);
    }

    /**
     * Запуск таймера для перехода к следующему уровню
     */
    startLevelCompleteTimer() {
        this.levelTimerValue = 5;
        document.getElementById('levelTimer').textContent = this.levelTimerValue;

        const startTime = performance.now();
        const updateTimer = (now) => {
            const elapsed = (now - startTime) / 1000;
            const remaining = Math.max(0, 5 - elapsed);
            document.getElementById('levelTimer').textContent = Math.ceil(remaining);
            if (remaining > 0) {
                this.levelTimerRequest = requestAnimationFrame(updateTimer);
            } else {
                this.nextLevel();
            }
        };
        this.levelTimerRequest = requestAnimationFrame(updateTimer);
    }

    get isPlaying() {
        return this.gameStarted && !this.paused && !this.gameOver && !this.levelComplete;
    }

    gameLoop(now) {
        const elapsed = this.frameTime === null ? 0 : now - this.frameTime;
        this.frameTime = now;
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
        if (this.balls.some(ball => !ball.active)) this.balls = this.balls.filter(ball => ball.active);

        if (this.balls.length === 0) {
            this.ballsLostThisLevel = true;
            this.loseLife();
            if (this.gameOver) return;
            this.initBall();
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
            this.createScorePopup(brick.x + brick.width/2, brick.y, '💡 упала');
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
            s.y -= 1.5;
            s.life -= 0.015;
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

    createScorePopup(x, y, value) {
        this.scorePopups.push({ x, y, value, life: 1.0 });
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