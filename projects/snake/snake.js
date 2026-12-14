const gameCanvas = document.getElementById('gameCanvas');
const gameCtx = gameCanvas.getContext('2d');
const scoreElement = document.getElementById('score');
const startButton = document.getElementById('startButton');

const gridSize = 20;
const tileCount = gameCanvas.width / gridSize;

let snake = [{ x: 10, y: 10 }];
let food = { x: 15, y: 15 };
let dx = 0;
let dy = 0;
let score = 0;
let gameRunning = false;
let gameLoop;

// WASD controls
document.addEventListener('keydown', changeDirection);

function changeDirection(event) {
    const key = event.key.toLowerCase();

    if (!gameRunning) return;

    // W - Up
    if (key === 'w' && dy === 0) {
        dx = 0;
        dy = -1;
    }
    // S - Down
    if (key === 's' && dy === 0) {
        dx = 0;
        dy = 1;
    }
    // A - Left
    if (key === 'a' && dx === 0) {
        dx = -1;
        dy = 0;
    }
    // D - Right
    if (key === 'd' && dx === 0) {
        dx = 1;
        dy = 0;
    }
}

function drawGame() {
    // Clear canvas
    gameCtx.clearRect(0, 0, gameCanvas.width, gameCanvas.height);

    // Move snake
    if (dx !== 0 || dy !== 0) {
        const head = { x: snake[0].x + dx, y: snake[0].y + dy };

        // Check wall collision
        if (head.x < 0 || head.x >= tileCount || head.y < 0 || head.y >= tileCount) {
            gameOver();
            return;
        }

        // Check self collision
        for (let segment of snake) {
            if (head.x === segment.x && head.y === segment.y) {
                gameOver();
                return;
            }
        }

        snake.unshift(head);

        // Check food collision
        if (head.x === food.x && head.y === food.y) {
            score++;
            scoreElement.textContent = score;
            generateFood();
        } else {
            snake.pop();
        }
    }

    // Draw snake
    gameCtx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    for (let i = 0; i < snake.length; i++) {
        const segment = snake[i];
        gameCtx.fillRect(
            segment.x * gridSize + 1,
            segment.y * gridSize + 1,
            gridSize - 2,
            gridSize - 2
        );
    }

    // Draw food
    gameCtx.fillStyle = 'rgba(255, 100, 100, 0.9)';
    gameCtx.fillRect(
        food.x * gridSize + 1,
        food.y * gridSize + 1,
        gridSize - 2,
        gridSize - 2
    );
}

function generateFood() {
    food.x = Math.floor(Math.random() * tileCount);
    food.y = Math.floor(Math.random() * tileCount);

    // Make sure food doesn't spawn on snake
    for (let segment of snake) {
        if (food.x === segment.x && food.y === segment.y) {
            generateFood();
            return;
        }
    }
}

function gameOver() {
    gameRunning = false;
    clearInterval(gameLoop);
    gameCtx.fillStyle = 'rgba(0, 0, 0, 0.7)';
    gameCtx.fillRect(0, 0, gameCanvas.width, gameCanvas.height);
    gameCtx.fillStyle = 'white';
    gameCtx.font = '30px Arial';
    gameCtx.textAlign = 'center';
    gameCtx.fillText('Game Over!', gameCanvas.width / 2, gameCanvas.height / 2 - 20);
    gameCtx.font = '20px Arial';
    gameCtx.fillText(`Score: ${score}`, gameCanvas.width / 2, gameCanvas.height / 2 + 20);
    startButton.textContent = 'Restart Game';
}

function startGame() {
    snake = [{ x: 10, y: 10 }];
    dx = 0;
    dy = 0;
    score = 0;
    scoreElement.textContent = score;
    generateFood();
    gameRunning = true;
    startButton.textContent = 'Game Running...';

    clearInterval(gameLoop);
    gameLoop = setInterval(drawGame, 100);
}

startButton.addEventListener('click', startGame);

// Initial draw
drawGame();
