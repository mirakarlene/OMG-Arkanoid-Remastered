export class Items {
    constructor(game) {
        this.game = game;
    }

    update() {
        this.moveItems(this.game.hearts, 'heart');
        this.moveItems(this.game.penalties, 'penalty');
        if (!this.game.gameOver) this.moveItems(this.game.shields, 'shield');
    }

    moveItems(items, kind) {
        const { paddle, canvas } = this.game;
        for (let i = items.length - 1; i >= 0; i--) {
            const item = items[i];
            item.y += item.speed;
            const onPaddle = item.y + item.height > paddle.y && item.y < paddle.y + paddle.height &&
                item.x + item.width > paddle.x && item.x < paddle.x + paddle.effectiveWidth;
            if (onPaddle) {
                items.splice(i, 1);
                this.collect(item, kind);
                if (this.game.gameOver) return;
            } else if (item.y > canvas.height) {
                items.splice(i, 1);
            }
        }
    }

    collect(item, kind) {
        const { game } = this;
        const x = item.x + item.width / 2;
        if (kind === 'heart') {
            game.lives++;
            game.updateScore();
            game.createScorePopup(x, item.y, 'Дополнительная жизнь');
        } else if (kind === 'penalty') {
            game.loseLife();
            game.createScorePopup(x, item.y, 'Минус жизнь', 'penalty');
        } else {
            game.shieldCount++;
            game.createScorePopup(x, item.y, 'Заряды щита ' + game.shieldCount);
        }
    }
}
