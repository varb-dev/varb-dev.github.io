// Game Canvas and Context
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// UI Elements
const startScreen = document.getElementById('startScreen');
const gameOverScreen = document.getElementById('gameOverScreen');
const scoreDisplay = document.getElementById('scoreDisplay');
const scoreText = document.getElementById('score');
const speedText = document.getElementById('speed');
const finalScoreText = document.getElementById('finalScore');
const startButton = document.getElementById('startButton');
const restartButton = document.getElementById('restartButton');

// Game State
let gameRunning = false;
let score = 0;
let distanceTravelled = 0;
let previousDistanceTravelled = 0;
let previousPlayerX = 0;
let showFog = true;

const simulationStep = 1000 / 60;
const maxFrameDelta = 250;
let previousFrameTime = null;
let accumulator = 0;

const baseForwardSpeed = 8;
const speedGrowthScore = 175;

// The arrow and blocks use the same world coordinates. Y is height above the road.
const player = {
    x: 0,
    width: 30,
    depth: 50,
    height: 8
};
const arrowFootprint = [
    { x: 0, z: player.depth / 2 },
    { x: -player.width / 2, z: -player.depth / 2 },
    { x: 0, z: -player.depth / 4 },
    { x: player.width / 2, z: -player.depth / 2 }
];

// Block Stream
const blocks = [];
let nextBlockZ;
const blockWidth = 60;
const blockHeight = 60;
const blockDepth = 60;
const passDistance = (player.depth + blockDepth) / 2;
const spawnDistance = 5000;
const firstBlockDistance = 480;
const minBlockSpacing = blockDepth + 30;
const maxBlockSpacing = blockDepth + 90;
const despawnDistance = -100;
const fogNear = spawnDistance - 600;
const fogFar = spawnDistance - 300;

// Input
const keys = {
    left: false,
    right: false
};

const cameraPitch = 22 * Math.PI / 180;
const pitchSin = Math.sin(cameraPitch);
const pitchCos = Math.cos(cameraPitch);
const cameraZoom = 1.45;
let camera;
let viewX = 0;

// Initialize Canvas Size
function resizeCanvas() {
    canvas.width = Math.max(1, canvas.clientWidth);
    canvas.height = Math.max(1, canvas.clientHeight);

    const scaleAtPlayer = Math.min(1, canvas.width / 430, canvas.height / 500);
    const focalLength = canvas.height * 0.85;
    const cameraScale = scaleAtPlayer * cameraZoom;
    const playfieldHalfWidth = canvas.width / (2 * scaleAtPlayer);
    camera = {
        focalLength,
        depth: focalLength / cameraScale,
        // Put the ground below the arrow 81% of the way down the canvas.
        verticalOffset: canvas.height * 0.31 / cameraScale,
        horizonY: canvas.height / 2 - focalLength * pitchSin / pitchCos,
        playfieldHalfWidth,
        spawnAreaHalfWidth: playfieldHalfWidth * 1.5 + blockWidth / 2
    };
    keepPlayerInBounds();
    previousPlayerX = player.x;
}

function keepPlayerInBounds() {
    const limit = Math.max(0, camera.playfieldHalfWidth - player.width);
    player.x = Math.max(-limit, Math.min(limit, player.x));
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

document.addEventListener('visibilitychange', () => {
    previousFrameTime = null;
    if (document.hidden) {
        keys.left = false;
        keys.right = false;
    }
});

// Button Handlers
startButton.addEventListener('click', startGame);
restartButton.addEventListener('click', restartGame);
scoreDisplay.addEventListener('click', () => {
    showFog = !showFog;
    scoreDisplay.setAttribute('aria-pressed', String(showFog));
});

function project3D(x, y, z) {
    const depth = camera.depth + z * pitchCos - y * pitchSin;
    const vertical = camera.verticalOffset - z * pitchSin - y * pitchCos;
    const scale = camera.focalLength / depth;

    return {
        x: canvas.width / 2 + (x - viewX) * scale,
        y: canvas.height / 2 + vertical * scale
    };
}

function drawPolygon(points, fill, stroke) {
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (const point of points.slice(1)) {
        ctx.lineTo(point.x, point.y);
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();

    if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.stroke();
    }
}

// Block Class
class Block {
    constructor(trackZ) {
        const spawnHalfWidth = camera.spawnAreaHalfWidth - blockWidth / 2;
        this.x = (Math.random() * 2 - 1) * spawnHalfWidth;
        this.trackZ = trackZ;
    }

    draw(z) {
        if (z < despawnDistance || z > spawnDistance || (showFog && z >= fogFar)) return;

        ctx.save();
        if (showFog) {
            const visibility = Math.min(1, (fogFar - z) / (fogFar - fogNear));
            ctx.globalAlpha = visibility * visibility * (3 - 2 * visibility);
        }

        const left = this.x - blockWidth / 2;
        const right = this.x + blockWidth / 2;
        const near = z - blockDepth / 2;
        const far = z + blockDepth / 2;

        const topNearLeft = project3D(left, blockHeight, near);
        const topNearRight = project3D(right, blockHeight, near);
        const topFarLeft = project3D(left, blockHeight, far);
        const topFarRight = project3D(right, blockHeight, far);
        const baseNearLeft = project3D(left, 0, near);
        const baseNearRight = project3D(right, 0, near);

        const light = 1 - Math.min(1, Math.max(0, z / fogFar));
        const outline = `rgba(225, 219, 255, ${0.18 + light * 0.32})`;

        drawPolygon(
            [topFarLeft, topFarRight, topNearRight, topNearLeft],
            `hsl(250, 58%, ${40 + light * 30}%)`, outline
        );
        if (left > viewX) {
            drawPolygon(
                [topFarLeft, topNearLeft, baseNearLeft, project3D(left, 0, far)],
                `hsl(251, 43%, ${29 + light * 20}%)`, outline
            );
        } else if (right < viewX) {
            drawPolygon(
                [topFarRight, topNearRight, baseNearRight, project3D(right, 0, far)],
                `hsl(251, 43%, ${29 + light * 20}%)`, outline
            );
        }
        drawPolygon(
            [topNearLeft, topNearRight, baseNearRight, baseNearLeft],
            `hsl(250, 47%, ${33 + light * 23}%)`, outline
        );
        ctx.restore();
    }

    collisionDistanceFrom(startDistance) {
        const arrowHalfWidth = player.width / 2;
        const lateralGap = Math.max(0, Math.abs(this.x - player.x) - blockWidth / 2);
        if (lateralGap > arrowHalfWidth || this.trackZ - startDistance < -passDistance) {
            return Infinity;
        }

        // The farther to the side the block sits, the wider the arrow must be at contact.
        const contactZ = passDistance - (lateralGap / arrowHalfWidth) * player.depth;
        return Math.max(startDistance, this.trackZ - contactZ);
    }
}

function initBlocks() {
    blocks.length = 0;
    // Fill the road ahead using the same spacing as the live stream.
    nextBlockZ = firstBlockDistance;
    spawnBlocks(distanceTravelled);
}

function spawnBlocks(travelDistance) {
    while (nextBlockZ <= travelDistance + spawnDistance) {
        blocks.push(new Block(nextBlockZ));
        nextBlockZ += minBlockSpacing + Math.random() * (maxBlockSpacing - minBlockSpacing);
    }
}

function drawPlayer() {
    const base = arrowFootprint.map(({ x, z }) => project3D(viewX + x, 0, z));
    const top = arrowFootprint.map(({ x, z }) => project3D(viewX + x, player.height, z));
    const shadow = arrowFootprint.map(({ x, z }) => project3D(viewX + x + 3, 0, z - 5));
    drawPolygon(shadow, 'rgba(15, 10, 40, 0.45)');

    for (let i = 0; i < top.length; i++) {
        const next = (i + 1) % top.length;
        const from = top[i];
        const to = top[next];
        const bottom = base[next];
        // The projected winding identifies the walls that face the camera.
        const winding = (to.x - from.x) * (bottom.y - to.y) -
                        (to.y - from.y) * (bottom.x - to.x);
        if (winding > 0) {
            drawPolygon([from, to, bottom, base[i]], '#9a91d4');
        }
    }
    drawPolygon(top, '#f4f0ff', '#ffffff');
}

function drawRoad(renderDistance) {
    const halfWidth = camera.spawnAreaHalfWidth;
    const near = -camera.depth * 0.35;
    const far = camera.depth * 5;
    const vanishingPoint = {
        x: canvas.width / 2,
        y: camera.horizonY
    };
    const surface = ctx.createLinearGradient(0, vanishingPoint.y, 0, canvas.height);
    surface.addColorStop(0, 'rgba(166, 149, 255, 0)');
    surface.addColorStop(0.25, 'rgba(166, 149, 255, 0.07)');
    surface.addColorStop(1, 'rgba(16, 11, 42, 0.4)');
    const markings = ctx.createLinearGradient(0, vanishingPoint.y, 0, canvas.height);
    markings.addColorStop(0.07, 'rgba(224, 214, 255, 0)');
    markings.addColorStop(0.38, 'rgba(224, 214, 255, 0.25)');
    drawPolygon([
        vanishingPoint,
        project3D(halfWidth, 0, near), project3D(-halfWidth, 0, near)
    ], surface, markings);

    const dashSpacing = 120;
    const dashOffset = renderDistance % dashSpacing;
    for (const x of [-halfWidth / 3, halfWidth / 3]) {
        for (let z = near - dashOffset; z < far; z += dashSpacing) {
            drawPolygon([
                project3D(x - 2, 0, z + 50), project3D(x + 2, 0, z + 50),
                project3D(x + 2, 0, z), project3D(x - 2, 0, z)
            ], markings);
        }
    }
}

function drawFog() {
    const halfWidth = camera.spawnAreaHalfWidth;
    const nearLeft = project3D(-halfWidth, 0, fogNear);
    const nearRight = project3D(halfWidth, 0, fogNear);
    const top = camera.horizonY;
    const bottom = nearLeft.y;
    const peak = (project3D(0, 0, spawnDistance).y - top) / (bottom - top);
    const haze = ctx.createLinearGradient(0, top, 0, bottom);
    haze.addColorStop(0, 'rgba(151, 129, 210, 0)');
    haze.addColorStop(peak / 2, 'rgba(151, 129, 210, 0.13)');
    haze.addColorStop(peak, 'rgba(151, 129, 210, 0.38)');
    haze.addColorStop((peak + 1) / 2, 'rgba(151, 129, 210, 0.18)');
    haze.addColorStop(1, 'rgba(151, 129, 210, 0)');
    drawPolygon([{ x: canvas.width / 2, y: top }, nearRight, nearLeft], haze);
}

function getForwardSpeed() {
    const speedBonus = 0.75 * Math.log2(1 + score / speedGrowthScore);
    return baseForwardSpeed * (1 + speedBonus);
}

function updateScoreDisplay() {
    scoreText.textContent = score;
    speedText.textContent = getForwardSpeed().toFixed(2);
}

// Update Game
function update() {
    previousPlayerX = player.x;
    previousDistanceTravelled = distanceTravelled;

    // Player movement
    const moveSpeed = 5;
    if (keys.left) {
        player.x -= moveSpeed;
    }
    if (keys.right) {
        player.x += moveSpeed;
    }

    keepPlayerInBounds();

    const targetDistance = distanceTravelled + getForwardSpeed();
    spawnBlocks(targetDistance);

    // Keep blocks visible for the full interval between the two render positions.
    while (blocks.length && blocks[0].trackZ - previousDistanceTravelled < despawnDistance) {
        blocks.shift();
    }

    // Check the whole forward step so fast movement cannot skip through a cube.
    let collisionDistance = Infinity;
    for (const block of blocks) {
        if (block.trackZ > targetDistance + passDistance) break;
        collisionDistance = Math.min(collisionDistance, block.collisionDistanceFrom(distanceTravelled));
    }
    distanceTravelled = Math.min(targetDistance, collisionDistance);

    let cubesCleared = 0;
    for (const block of blocks) {
        if (block.trackZ >= distanceTravelled - passDistance) break;
        if (block.trackZ >= previousDistanceTravelled - passDistance) cubesCleared += 1;
    }
    if (cubesCleared > 0) {
        score += cubesCleared;
        updateScoreDisplay();
    }
    if (collisionDistance <= targetDistance) gameOver();
}

// Render Game
function render(interpolation) {
    viewX = previousPlayerX + (player.x - previousPlayerX) * interpolation;
    const renderDistance = previousDistanceTravelled +
        (distanceTravelled - previousDistanceTravelled) * interpolation;

    // Clear canvas with gradient background
    const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
    gradient.addColorStop(0, '#2a1a4a');
    gradient.addColorStop(1, '#483d8b');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.lineWidth = 1;
    ctx.lineJoin = 'round';
    drawRoad(renderDistance);
    if (showFog) drawFog();

    // Draw in depth order so a passing block can move in front of the arrow.
    const firstDistant = blocks.findIndex(block => block.trackZ >= renderDistance);
    const foregroundCount = firstDistant === -1 ? blocks.length : firstDistant;
    for (let i = blocks.length - 1; i >= foregroundCount; i--) {
        blocks[i].draw(blocks[i].trackZ - renderDistance);
    }
    drawPlayer();
    for (let i = foregroundCount - 1; i >= 0; i--) {
        blocks[i].draw(blocks[i].trackZ - renderDistance);
    }
}

// Game Loop
function gameLoop(timestamp) {
    if (gameRunning && !document.hidden && previousFrameTime !== null) {
        accumulator += Math.min(timestamp - previousFrameTime, maxFrameDelta);
        // Allow for rounding at exact simulation boundaries.
        while (gameRunning && accumulator + 1e-6 >= simulationStep) {
            accumulator -= simulationStep;
            update();
        }
    }
    previousFrameTime = timestamp;

    render(gameRunning ? Math.max(0, accumulator / simulationStep) : 1);
    requestAnimationFrame(gameLoop);
}

// Start Game
function startGame() {
    score = 0;
    distanceTravelled = 0;
    previousDistanceTravelled = 0;
    player.x = 0;
    previousPlayerX = 0;
    previousFrameTime = null;
    accumulator = 0;
    gameRunning = true;

    initBlocks();

    startScreen.hidden = true;
    gameOverScreen.hidden = true;
    scoreDisplay.hidden = false;

    updateScoreDisplay();
}

// Game Over
function gameOver() {
    gameRunning = false;
    finalScoreText.textContent = score;
    gameOverScreen.hidden = false;
    scoreDisplay.hidden = true;
}

// Restart Game
function restartGame() {
    startGame();
}

// Initialize
initBlocks();
requestAnimationFrame(gameLoop);
