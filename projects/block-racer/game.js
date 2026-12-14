// Game Canvas and Context
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// UI Elements
const startScreen = document.getElementById('startScreen');
const gameOverScreen = document.getElementById('gameOverScreen');
const scoreDisplay = document.getElementById('scoreDisplay');
const scoreText = document.getElementById('score');
const finalScoreText = document.getElementById('finalScore');
const startButton = document.getElementById('startButton');
const restartButton = document.getElementById('restartButton');

// Game State
let gameRunning = false;
let score = 0;
let speed = 2;
let speedIncrement = 0.0005;

// Player (Arrow)
const player = {
    x: 0,
    y: 0,
    width: 30,
    height: 40,
    color: 'rgba(255, 255, 255, 0.9)'
};

// Blocks Pool
const blocks = [];
const maxBlocks = 15;
const blockWidth = 60;
const blockHeight = 60;
const blockDepth = 60;
const spawnDistance = 1000;
const despawnDistance = -100;

// Input
const keys = {
    left: false,
    right: false
};

// 3D Projection Settings
const fov = 500;
const vanishingPointY = 0.7; // Match player Y position

// Initialize Canvas Size
function resizeCanvas() {
    canvas.width = canvas.clientWidth;
    canvas.height = canvas.clientHeight;
    player.x = canvas.width / 2;
    player.y = canvas.height * 0.7;
}

resizeCanvas();
window.addEventListener('resize', resizeCanvas);

// Input Handlers
document.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        keys.left = true;
        e.preventDefault();
    }
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        keys.right = true;
        e.preventDefault();
    }
});

document.addEventListener('keyup', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        keys.left = false;
    }
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        keys.right = false;
    }
});

// Button Handlers
startButton.addEventListener('click', startGame);
restartButton.addEventListener('click', restartGame);

// 3D Projection Function
function project3D(x, y, z) {
    const scale = fov / (fov + z);
    const projX = x * scale + canvas.width / 2;
    const projY = y * scale + canvas.height * vanishingPointY;
    return { x: projX, y: projY, scale: scale };
}

// Block Class
class Block {
    constructor() {
        this.reset();
    }

    reset() {
        // Spawn blocks across full width based on canvas size
        const spawnWidth = canvas.width * 1.5; // 1.5x canvas width for perspective
        this.x = (Math.random() - 0.5) * spawnWidth;
        this.y = 0; // Y=0 in 3D space (will project to player level)
        this.z = spawnDistance + Math.random() * 200;
        this.active = true;
    }

    update() {
        this.z -= speed;

        if (this.z < despawnDistance) {
            this.reset();
        }
    }

    draw() {
        if (this.z <= 0) return;

        // Calculate corner positions in 3D space
        const hw = blockWidth / 2;
        const hh = blockHeight / 2;
        const hd = blockDepth / 2;

        // Front face corners
        const frontTL = project3D(this.x - hw, this.y - hh, this.z - hd);
        const frontTR = project3D(this.x + hw, this.y - hh, this.z - hd);
        const frontBL = project3D(this.x - hw, this.y + hh, this.z - hd);
        const frontBR = project3D(this.x + hw, this.y + hh, this.z - hd);

        // Back face corners
        const backTL = project3D(this.x - hw, this.y - hh, this.z + hd);
        const backTR = project3D(this.x + hw, this.y - hh, this.z + hd);
        const backBL = project3D(this.x - hw, this.y + hh, this.z + hd);
        const backBR = project3D(this.x + hw, this.y + hh, this.z + hd);

        // Calculate brightness based on distance
        const brightness = Math.max(0.3, 1 - this.z / spawnDistance);
        const alpha = Math.max(0.4, 1 - this.z / spawnDistance);

        // Draw back face (darker)
        ctx.fillStyle = `rgba(100, 100, 150, ${alpha * 0.6})`;
        ctx.beginPath();
        ctx.moveTo(backTL.x, backTL.y);
        ctx.lineTo(backTR.x, backTR.y);
        ctx.lineTo(backBR.x, backBR.y);
        ctx.lineTo(backBL.x, backBL.y);
        ctx.closePath();
        ctx.fill();

        // Draw top face
        ctx.fillStyle = `rgba(${brightness * 150}, ${brightness * 150}, ${brightness * 200}, ${alpha * 0.7})`;
        ctx.beginPath();
        ctx.moveTo(backTL.x, backTL.y);
        ctx.lineTo(backTR.x, backTR.y);
        ctx.lineTo(frontTR.x, frontTR.y);
        ctx.lineTo(frontTL.x, frontTL.y);
        ctx.closePath();
        ctx.fill();

        // Draw left face
        ctx.fillStyle = `rgba(${brightness * 120}, ${brightness * 120}, ${brightness * 180}, ${alpha * 0.8})`;
        ctx.beginPath();
        ctx.moveTo(backTL.x, backTL.y);
        ctx.lineTo(frontTL.x, frontTL.y);
        ctx.lineTo(frontBL.x, frontBL.y);
        ctx.lineTo(backBL.x, backBL.y);
        ctx.closePath();
        ctx.fill();

        // Draw right face
        ctx.fillStyle = `rgba(${brightness * 120}, ${brightness * 120}, ${brightness * 180}, ${alpha * 0.8})`;
        ctx.beginPath();
        ctx.moveTo(backTR.x, backTR.y);
        ctx.lineTo(frontTR.x, frontTR.y);
        ctx.lineTo(frontBR.x, frontBR.y);
        ctx.lineTo(backBR.x, backBR.y);
        ctx.closePath();
        ctx.fill();

        // Draw front face (brightest)
        ctx.fillStyle = `rgba(${brightness * 180}, ${brightness * 180}, ${brightness * 255}, ${alpha})`;
        ctx.strokeStyle = `rgba(255, 255, 255, ${alpha * 0.8})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(frontTL.x, frontTL.y);
        ctx.lineTo(frontTR.x, frontTR.y);
        ctx.lineTo(frontBR.x, frontBR.y);
        ctx.lineTo(frontBL.x, frontBL.y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
    }

    // 2D collision detection (simplified for performance)
    checkCollision(playerX, playerY, playerWidth, playerHeight) {
        if (this.z > 50 || this.z < -50) return false;

        const projected = project3D(this.x, this.y, this.z);
        const blockScreenWidth = blockWidth * projected.scale;
        const blockScreenHeight = blockHeight * projected.scale;

        const blockLeft = projected.x - blockScreenWidth / 2;
        const blockRight = projected.x + blockScreenWidth / 2;
        const blockTop = projected.y - blockScreenHeight / 2;
        const blockBottom = projected.y + blockScreenHeight / 2;

        const playerLeft = playerX - playerWidth / 2;
        const playerRight = playerX + playerWidth / 2;
        const playerTop = playerY - playerHeight / 2;
        const playerBottom = playerY + playerHeight / 2;

        return !(blockRight < playerLeft ||
                 blockLeft > playerRight ||
                 blockBottom < playerTop ||
                 blockTop > playerBottom);
    }
}

// Initialize Blocks
function initBlocks() {
    blocks.length = 0;
    for (let i = 0; i < maxBlocks; i++) {
        const block = new Block();
        block.z = spawnDistance * 0.6 + (i * (spawnDistance * 0.4 / maxBlocks));
        blocks.push(block);
    }
}

// Draw Player Arrow (Navigation Style)
function drawPlayer() {
    ctx.save();
    ctx.translate(player.x, player.y);

    // Draw arrow shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.beginPath();
    ctx.moveTo(0, -player.height / 2 + 3);
    ctx.lineTo(-player.width / 2 + 3, player.height / 2 + 3);
    ctx.lineTo(0, player.height / 4 + 3);
    ctx.lineTo(player.width / 2 + 3, player.height / 2 + 3);
    ctx.closePath();
    ctx.fill();

    // Draw arrow outline
    ctx.strokeStyle = 'rgba(255, 255, 255, 1)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -player.height / 2);
    ctx.lineTo(-player.width / 2, player.height / 2);
    ctx.lineTo(0, player.height / 4);
    ctx.lineTo(player.width / 2, player.height / 2);
    ctx.closePath();
    ctx.stroke();

    // Draw arrow fill
    ctx.fillStyle = player.color;
    ctx.fill();

    ctx.restore();
}

// Draw Road Lines for Visual Feedback
function drawRoad() {
    const lineCount = 10;
    const lineWidth = 4;
    const lineSpacing = spawnDistance / lineCount;
    const roadWidth = canvas.width * 0.6; // Dynamic road width

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = lineWidth;

    for (let i = 0; i < lineCount; i++) {
        const z = (i * lineSpacing - (score * speed * 0.5) % lineSpacing) + 100;
        if (z <= 0) continue;

        const leftStart = project3D(-roadWidth, 0, z);
        const leftEnd = project3D(-roadWidth, 0, z - lineSpacing * 0.5);

        const rightStart = project3D(roadWidth, 0, z);
        const rightEnd = project3D(roadWidth, 0, z - lineSpacing * 0.5);

        ctx.beginPath();
        ctx.moveTo(leftStart.x, leftStart.y);
        ctx.lineTo(leftEnd.x, leftEnd.y);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(rightStart.x, rightStart.y);
        ctx.lineTo(rightEnd.x, rightEnd.y);
        ctx.stroke();
    }
}

// Update Game
function update() {
    if (!gameRunning) return;

    // Player movement
    const moveSpeed = 5;
    if (keys.left) {
        player.x -= moveSpeed;
    }
    if (keys.right) {
        player.x += moveSpeed;
    }

    // Keep player in bounds
    const maxX = canvas.width - player.width;
    player.x = Math.max(player.width, Math.min(maxX, player.x));

    // Update blocks
    blocks.forEach(block => block.update());

    // Check collisions
    for (let block of blocks) {
        if (block.checkCollision(player.x, player.y, player.width, player.height)) {
            gameOver();
            return;
        }
    }

    // Update score and speed
    score += 1;
    speed += speedIncrement;
    scoreText.textContent = Math.floor(score);
}

// Render Game
function render() {
    // Clear canvas with gradient background
    const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
    gradient.addColorStop(0, '#2a1a4a');
    gradient.addColorStop(1, '#483d8b');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw road lines
    drawRoad();

    // Sort blocks by Z depth (far to near)
    blocks.sort((a, b) => b.z - a.z);

    // Draw blocks
    blocks.forEach(block => block.draw());

    // Draw player
    drawPlayer();
}

// Game Loop
function gameLoop() {
    update();
    render();
    requestAnimationFrame(gameLoop);
}

// Start Game
function startGame() {
    score = 0;
    speed = 2;
    player.x = canvas.width / 2;
    gameRunning = true;

    initBlocks();

    startScreen.classList.add('hidden');
    gameOverScreen.classList.add('hidden');
    scoreDisplay.style.display = 'block';

    scoreText.textContent = '0';
}

// Game Over
function gameOver() {
    gameRunning = false;
    finalScoreText.textContent = Math.floor(score);
    gameOverScreen.classList.remove('hidden');
    scoreDisplay.style.display = 'none';
}

// Restart Game
function restartGame() {
    startGame();
}

// Initialize
initBlocks();
gameLoop();
