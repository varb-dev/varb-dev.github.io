(() => {
    'use strict';

    const canvas = document.getElementById('gameCanvas');
    const ctx = canvas.getContext('2d');
    const scoreElement = document.getElementById('score');
    const ballsElement = document.getElementById('balls');
    const statusElement = document.getElementById('gameStatus');
    const launchButton = document.getElementById('launchButton');
    const restartButton = document.getElementById('restartButton');

    if (!ctx) {
        statusElement.textContent = 'Your browser does not support Canvas.';
        launchButton.disabled = true;
        restartButton.disabled = true;
        return;
    }

    const WIDTH = 420;
    const HEIGHT = 620;
    const STEP = 1 / 240;
    const GRAVITY = 780;
    const BALL_RADIUS = 8;
    const WALL_RADIUS = 2;
    const FLIPPER_LENGTH = 76;
    const FLIPPER_RADIUS = 7;
    const keys = new Set();
    const controlKeys = new Set(['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight', 'Space']);
    const walls = [
        [22, 620, 22, 92],
        [86, 28, 334, 28],
        [398, 92, 398, 590],
        [398, 590, 366, 590],
        [366, 620, 366, 126],
        [22, 470, 106, 526],
        [366, 470, 286, 526]
    ];
    // Quarter circles join the straight top and side walls with smooth tangents.
    const curvedWalls = [
        { x: 86, y: 92, radius: 64, startAngle: Math.PI, endAngle: Math.PI * 1.5 },
        { x: 334, y: 92, radius: 64, startAngle: Math.PI * 1.5, endAngle: Math.PI * 2 }
    ].map(wall => ({
        ...wall,
        startX: wall.x + Math.cos(wall.startAngle) * wall.radius,
        startY: wall.y + Math.sin(wall.startAngle) * wall.radius,
        endX: wall.x + Math.cos(wall.endAngle) * wall.radius,
        endY: wall.y + Math.sin(wall.endAngle) * wall.radius
    }));
    // Closes behind a launched ball so it cannot fall back into the shooter lane.
    const upperRightCorner = curvedWalls[1];
    const gateTop = upperRightCorner.y - Math.sqrt(upperRightCorner.radius ** 2 - (366 - upperRightCorner.x) ** 2);
    const launchGate = [366, gateTop, 366, 126];
    const bumpers = [
        { x: 132, y: 172, radius: 23, flash: 0 },
        { x: 260, y: 172, radius: 23, flash: 0 },
        { x: 196, y: 272, radius: 26, flash: 0 }
    ];
    // Slight slopes let the ball roll off instead of resting on a flat top.
    const blocks = [
        { x: 132, y: 91, width: 56, height: 16, angle: -0.16 },
        { x: 260, y: 91, width: 56, height: 16, angle: 0.16 },
        { x: 66, y: 238, width: 42, height: 18, angle: 0.4 },
        { x: 322, y: 238, width: 42, height: 18, angle: -0.4 },
        { x: 118, y: 350, width: 70, height: 20, angle: 0.22 },
        { x: 274, y: 350, width: 70, height: 20, angle: -0.22 },
        { x: 75, y: 424, width: 52, height: 20, angle: 0.4 },
        { x: 317, y: 424, width: 52, height: 20, angle: -0.4 }
    ];
    const flippers = [
        { x: 106, y: 526, rest: 0.4, raised: -0.48, angle: 0.4, omega: 0 },
        { x: 286, y: 526, rest: Math.PI - 0.4, raised: Math.PI + 0.48, angle: Math.PI - 0.4, omega: 0 }
    ];

    let ball;
    let score = 0;
    let balls = 3;
    let state = 'ready';
    let paused = false;
    let lastTime = null;
    let accumulator = 0;

    function updateDisplay() {
        scoreElement.textContent = String(score);
        ballsElement.textContent = String(balls);
        launchButton.disabled = state === 'launching' || state === 'playing';
        launchButton.textContent = state === 'gameover' ? 'Play again' : 'Launch ball';

        if (paused && (state === 'launching' || state === 'playing')) {
            statusElement.textContent = 'Paused. Return to the game to continue.';
        } else if (state === 'ready') {
            statusElement.textContent = 'Press Space to launch the ball.';
        } else if (state === 'gameover') {
            statusElement.textContent = `Game over! Score: ${score}. Press Space to play again.`;
        } else {
            statusElement.textContent = 'Keep the ball in play. Hit bumpers for 100 points.';
        }
    }

    function prepareBall() {
        ball = { x: 382, y: 558, vx: 0, vy: 0 };
        state = 'ready';
        updateDisplay();
    }

    function resetGame() {
        score = 0;
        balls = 3;
        keys.clear();
        accumulator = 0;
        for (const flipper of flippers) {
            flipper.angle = flipper.rest;
            flipper.omega = 0;
        }
        for (const bumper of bumpers) bumper.flash = 0;
        prepareBall();
    }

    function launchBall() {
        if (state === 'gameover') resetGame();
        if (state !== 'ready') return;
        ball.vy = -960;
        state = 'launching';
        updateDisplay();
    }

    function loseBall() {
        balls--;
        if (balls > 0) {
            prepareBall();
        } else {
            state = 'gameover';
            updateDisplay();
        }
    }

    // A ball against a rounded line segment; moving flippers transfer their
    // contact-point velocity to the ball instead of applying a keypress boost.
    function collideSegment(x1, y1, x2, y2, radius, bounce, flipper = null) {
        const dx = x2 - x1;
        const dy = y2 - y1;
        const along = Math.max(0, Math.min(1,
            ((ball.x - x1) * dx + (ball.y - y1) * dy) / (dx * dx + dy * dy)));
        const contactX = x1 + along * dx;
        const contactY = y1 + along * dy;
        const offsetX = ball.x - contactX;
        const offsetY = ball.y - contactY;
        const distance = Math.hypot(offsetX, offsetY);
        const minDistance = BALL_RADIUS + radius;
        if (distance >= minDistance) return;

        const nx = distance > 0.0001 ? offsetX / distance : dy / Math.hypot(dx, dy);
        const ny = distance > 0.0001 ? offsetY / distance : -dx / Math.hypot(dx, dy);
        ball.x += nx * (minDistance - distance + 0.01);
        ball.y += ny * (minDistance - distance + 0.01);

        const surfaceVX = flipper ? -flipper.omega * (contactY - flipper.y) : 0;
        const surfaceVY = flipper ? flipper.omega * (contactX - flipper.x) : 0;
        const approach = (ball.vx - surfaceVX) * nx + (ball.vy - surfaceVY) * ny;
        if (approach < 0) {
            ball.vx -= (1 + bounce) * approach * nx;
            ball.vy -= (1 + bounce) * approach * ny;
        }
    }

    function collideBumper(bumper) {
        const dx = ball.x - bumper.x;
        const dy = ball.y - bumper.y;
        const distance = Math.hypot(dx, dy);
        const minDistance = BALL_RADIUS + bumper.radius;
        if (distance >= minDistance) return;

        const nx = distance > 0.0001 ? dx / distance : 0;
        const ny = distance > 0.0001 ? dy / distance : -1;
        ball.x = bumper.x + nx * (minDistance + 0.01);
        ball.y = bumper.y + ny * (minDistance + 0.01);
        const approach = ball.vx * nx + ball.vy * ny;
        if (approach < 0) {
            const impulse = Math.max(580, -approach * 0.95) - approach;
            ball.vx += impulse * nx;
            ball.vy += impulse * ny;
            if (bumper.flash <= 0) {
                score += 100;
                bumper.flash = 0.15;
                scoreElement.textContent = String(score);
            }
        }
    }

    function collideCurvedWall(wall) {
        const dx = ball.x - wall.x;
        const dy = ball.y - wall.y;
        const centerDistance = Math.hypot(dx, dy);
        const minDistance = BALL_RADIUS + WALL_RADIUS;
        if (Math.abs(centerDistance - wall.radius) >= minDistance) return;

        const turn = Math.PI * 2;
        const angle = (Math.atan2(dy, dx) - wall.startAngle + turn) % turn;
        let contactX;
        let contactY;
        if (angle <= wall.endAngle - wall.startAngle) {
            // Project onto the circle when the ball's direction lies on the arc.
            contactX = wall.x + dx * wall.radius / centerDistance;
            contactY = wall.y + dy * wall.radius / centerDistance;
        } else {
            // Beyond the arc's angular range, its nearest point is an endpoint.
            const startDistance = Math.hypot(ball.x - wall.startX, ball.y - wall.startY);
            const endDistance = Math.hypot(ball.x - wall.endX, ball.y - wall.endY);
            contactX = startDistance < endDistance ? wall.startX : wall.endX;
            contactY = startDistance < endDistance ? wall.startY : wall.endY;
        }

        const offsetX = ball.x - contactX;
        const offsetY = ball.y - contactY;
        const distance = Math.hypot(offsetX, offsetY);
        if (distance >= minDistance) return;
        const nx = distance > 0.0001 ? offsetX / distance : (wall.x - contactX) / wall.radius;
        const ny = distance > 0.0001 ? offsetY / distance : (wall.y - contactY) / wall.radius;
        ball.x += nx * (minDistance - distance + 0.01);
        ball.y += ny * (minDistance - distance + 0.01);
        const approach = ball.vx * nx + ball.vy * ny;
        if (approach < 0) {
            ball.vx -= 1.8 * approach * nx;
            ball.vy -= 1.8 * approach * ny;
        }
    }

    function collideBlock(block) {
        // Rotate into the block's coordinates, where its edges are axis-aligned.
        const cos = Math.cos(block.angle);
        const sin = Math.sin(block.angle);
        const dx = ball.x - block.x;
        const dy = ball.y - block.y;
        const localX = dx * cos + dy * sin;
        const localY = -dx * sin + dy * cos;
        const halfWidth = block.width / 2;
        const halfHeight = block.height / 2;
        const nearestX = Math.max(-halfWidth, Math.min(halfWidth, localX));
        const nearestY = Math.max(-halfHeight, Math.min(halfHeight, localY));
        const offsetX = localX - nearestX;
        const offsetY = localY - nearestY;
        const distance = Math.hypot(offsetX, offsetY);
        if (distance >= BALL_RADIUS) return;

        let nx;
        let ny;
        let overlap;
        if (distance > 0.0001) {
            nx = offsetX / distance;
            ny = offsetY / distance;
            overlap = BALL_RADIUS - distance;
        } else {
            // Recover through the nearest face if the center is inside a block.
            const toSide = halfWidth - Math.abs(localX);
            const toTop = halfHeight - Math.abs(localY);
            if (toSide < toTop) {
                nx = localX < 0 ? -1 : 1;
                ny = 0;
                overlap = BALL_RADIUS + toSide;
            } else {
                nx = 0;
                ny = localY < 0 ? -1 : 1;
                overlap = BALL_RADIUS + toTop;
            }
        }

        // Rotate the collision normal back into the table's coordinates.
        const worldNX = nx * cos - ny * sin;
        const worldNY = nx * sin + ny * cos;
        ball.x += worldNX * (overlap + 0.01);
        ball.y += worldNY * (overlap + 0.01);
        const approach = ball.vx * worldNX + ball.vy * worldNY;
        if (approach < 0) {
            ball.vx -= 1.8 * approach * worldNX;
            ball.vy -= 1.8 * approach * worldNY;
        }
    }

    function update(dt) {
        const pressed = [keys.has('KeyA') || keys.has('ArrowLeft'), keys.has('KeyD') || keys.has('ArrowRight')];
        flippers.forEach((flipper, index) => {
            const target = pressed[index] ? flipper.raised : flipper.rest;
            const previous = flipper.angle;
            const difference = target - previous;
            flipper.angle += Math.sign(difference) * Math.min(Math.abs(difference), 16 * dt);
            flipper.omega = (flipper.angle - previous) / dt;
        });
        for (const bumper of bumpers) bumper.flash = Math.max(0, bumper.flash - dt);
        if (state !== 'playing' && state !== 'launching') return;

        ball.vy += GRAVITY * dt;
        ball.x += ball.vx * dt;
        ball.y += ball.vy * dt;

        if (state === 'launching' && ball.x < 356) state = 'playing';
        for (const wall of walls) collideSegment(...wall, WALL_RADIUS, 0.8);
        for (const wall of curvedWalls) collideCurvedWall(wall);
        if (state === 'playing') collideSegment(...launchGate, WALL_RADIUS, 0.8);
        for (const block of blocks) collideBlock(block);
        for (const bumper of bumpers) collideBumper(bumper);
        for (const flipper of flippers) {
            collideSegment(flipper.x, flipper.y,
                flipper.x + Math.cos(flipper.angle) * FLIPPER_LENGTH,
                flipper.y + Math.sin(flipper.angle) * FLIPPER_LENGTH,
                FLIPPER_RADIUS, 0.65, flipper);
        }

        const speed = Math.hypot(ball.vx, ball.vy);
        if (speed > 1150) {
            ball.vx *= 1150 / speed;
            ball.vy *= 1150 / speed;
        }
        if (ball.y > HEIGHT + BALL_RADIUS) loseBall();
    }

    function line(x1, y1, x2, y2, color, width) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
    }

    function circle(x, y, radius, color) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();
    }

    function draw() {
        ctx.clearRect(0, 0, WIDTH, HEIGHT);
        ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
        ctx.lineWidth = WALL_RADIUS * 2;
        for (const wall of curvedWalls) {
            ctx.beginPath();
            ctx.arc(wall.x, wall.y, wall.radius, wall.startAngle, wall.endAngle);
            ctx.stroke();
        }
        for (const wall of walls) line(...wall, 'rgba(255, 255, 255, 0.65)', WALL_RADIUS * 2);
        line(...launchGate, state === 'playing' ? 'rgba(255, 255, 255, 0.65)' : 'rgba(255, 255, 255, 0.16)', 3);

        // Simple lane markings and a spring below the waiting ball.
        line(382, 190, 382, 140, 'rgba(255, 255, 255, 0.25)', 2);
        line(382, 140, 377, 148, 'rgba(255, 255, 255, 0.25)', 2);
        line(382, 140, 387, 148, 'rgba(255, 255, 255, 0.25)', 2);
        for (let y = 575; y <= 583; y += 4) line(375, y, 389, y, 'rgba(255, 255, 255, 0.4)', 2);

        for (const block of blocks) {
            ctx.save();
            ctx.translate(block.x, block.y);
            ctx.rotate(block.angle);
            ctx.fillStyle = 'rgba(188, 234, 223, 0.35)';
            ctx.strokeStyle = '#bceadf';
            ctx.lineWidth = 2;
            ctx.fillRect(-block.width / 2, -block.height / 2, block.width, block.height);
            ctx.strokeRect(-block.width / 2, -block.height / 2, block.width, block.height);
            ctx.restore();
        }

        for (const bumper of bumpers) {
            circle(bumper.x, bumper.y, bumper.radius + 5, 'rgba(255, 179, 193, 0.16)');
            circle(bumper.x, bumper.y, bumper.radius, bumper.flash > 0 ? '#fff' : '#c2837a');
            ctx.fillStyle = '#483d8b';
            ctx.font = 'bold 13px Arial';
            ctx.textAlign = 'center';
            ctx.fillText('100', bumper.x, bumper.y + 5);
        }

        for (const flipper of flippers) {
            line(flipper.x, flipper.y,
                flipper.x + Math.cos(flipper.angle) * FLIPPER_LENGTH,
                flipper.y + Math.sin(flipper.angle) * FLIPPER_LENGTH,
                flipper.angle === flipper.rest ? '#fff' : '#bceadf', FLIPPER_RADIUS * 2);
            circle(flipper.x, flipper.y, 3, '#483d8b');
        }

        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.font = '12px Arial';
        ctx.fillText('A / ←', 95, 570);
        ctx.fillText('D / →', 297, 570);
        ctx.fillText('DRAIN', 196, 607);

        if (state !== 'gameover') {
            circle(ball.x + 1, ball.y + 2, BALL_RADIUS + 1, 'rgba(0, 0, 0, 0.18)');
            circle(ball.x, ball.y, BALL_RADIUS, '#fff');
            circle(ball.x - 2, ball.y - 2, 2, '#d6d2f0');
        }

        if (state === 'ready' || state === 'gameover' || paused) {
            const title = state === 'gameover' ? 'Game over' : paused ? 'Paused' : 'Ready?';
            ctx.fillStyle = 'rgba(56, 46, 112, 0.88)';
            ctx.fillRect(65, 347, 260, 90);
            ctx.fillStyle = '#fff';
            ctx.font = 'bold 26px Arial';
            ctx.fillText(title, 195, 384);
            ctx.font = '15px Arial';
            ctx.fillText(state === 'gameover' ? `Score: ${score} · Space to play again`
                : paused ? 'Return to the game to continue' : 'Press Space to launch', 195, 414);
        }
    }

    function frame(timestamp) {
        if (lastTime === null) lastTime = timestamp;
        // Fixed, small steps keep fast balls and moving flippers from tunneling.
        if (!paused) {
            accumulator += Math.min((timestamp - lastTime) / 1000, 0.05);
            while (accumulator >= STEP) {
                update(STEP);
                accumulator -= STEP;
            }
        }
        lastTime = timestamp;
        draw();
        requestAnimationFrame(frame);
    }

    document.addEventListener('keydown', event => {
        if (!controlKeys.has(event.code) || event.altKey || event.ctrlKey || event.metaKey) return;
        // Preserve normal keyboard activation of the page's buttons and links.
        if (event.code === 'Space' && event.target.closest('button, a')) return;
        event.preventDefault();
        keys.add(event.code);
        if (event.code === 'Space' && !event.repeat) launchBall();
    });
    document.addEventListener('keyup', event => {
        if (!controlKeys.has(event.code)) return;
        keys.delete(event.code);
        if (event.code !== 'Space' || !event.target.closest('button, a')) event.preventDefault();
    });

    function setPaused(value) {
        paused = value;
        keys.clear();
        lastTime = null;
        accumulator = 0;
        updateDisplay();
    }

    window.addEventListener('blur', () => setPaused(true));
    window.addEventListener('focus', () => setPaused(document.hidden));
    document.addEventListener('visibilitychange', () => setPaused(document.hidden || !document.hasFocus()));
    launchButton.addEventListener('click', () => {
        launchBall();
        canvas.focus({ preventScroll: true });
    });
    restartButton.addEventListener('click', () => {
        resetGame();
        canvas.focus({ preventScroll: true });
    });

    resetGame();
    requestAnimationFrame(frame);
})();
