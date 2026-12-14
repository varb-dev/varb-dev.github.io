// Particle background effect
const particleCanvas = document.getElementById('particleCanvas');
const particleCtx = particleCanvas.getContext('2d');
particleCanvas.width = window.innerWidth;
particleCanvas.height = window.innerHeight;

const particles = [];
const particleCount = 80;

for (let i = 0; i < particleCount; i++) {
    particles.push({
        x: Math.random() * particleCanvas.width,
        y: Math.random() * particleCanvas.height,
        vx: (Math.random() - 0.5) * 0.5,
        vy: (Math.random() - 0.5) * 0.5,
        radius: Math.random() * 2 + 1
    });
}

function animateParticles() {
    particleCtx.clearRect(0, 0, particleCanvas.width, particleCanvas.height);
    particleCtx.fillStyle = 'rgba(255, 255, 255, 0.5)';

    particles.forEach(p => {
        p.x += p.vx;
        p.y += p.vy;

        if (p.x < 0 || p.x > particleCanvas.width) p.vx *= -1;
        if (p.y < 0 || p.y > particleCanvas.height) p.vy *= -1;

        particleCtx.beginPath();
        particleCtx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        particleCtx.fill();
    });

    requestAnimationFrame(animateParticles);
}

animateParticles();

window.addEventListener('resize', () => {
    particleCanvas.width = window.innerWidth;
    particleCanvas.height = window.innerHeight;
});

// Solar system simulation
const canvas = document.getElementById('solarCanvas');
const ctx = canvas.getContext('2d');

function resizeCanvas() {
    const rect = canvas.parentElement.getBoundingClientRect();
    canvas.width = rect.width;
    canvas.height = rect.height - 130; // Account for nav and footer
}

resizeCanvas();
window.addEventListener('resize', resizeCanvas);

const center = {
    get x() { return canvas.width / 2; },
    get y() { return canvas.height / 2; }
};

// Physics constants
const GRAVITY_STRENGTH = 800; // Gravitational constant

const sun = {
    x: center.x,
    y: center.y,
    radius: 15,
    color: '#FFD700'
};

const planets = [
    {
        angle: 0,
        distance: 150,
        radius: 8,
        color: '#FF6B6B',
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        isDragging: false
    },
    {
        angle: Math.PI * 2 / 3,
        distance: 200,
        radius: 10,
        color: '#4ECDC4',
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        isDragging: false
    },
    {
        angle: Math.PI * 4 / 3,
        distance: 250,
        radius: 7,
        color: '#95E1D3',
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        isDragging: false
    }
];

// Initialize planet positions
planets.forEach(planet => {
    planet.x = center.x + Math.cos(planet.angle) * planet.distance;
    planet.y = center.y + Math.sin(planet.angle) * planet.distance;

    // Calculate orbital velocity using v = sqrt(GM/r) for stable circular orbit
    const orbitalSpeed = Math.sqrt(GRAVITY_STRENGTH / planet.distance);

    // Set initial velocity perpendicular to radius (for circular orbit)
    const perpAngle = planet.angle + Math.PI / 2;
    planet.vx = Math.cos(perpAngle) * orbitalSpeed;
    planet.vy = Math.sin(perpAngle) * orbitalSpeed;
});

let draggedPlanet = null;
let mouseX = 0;
let mouseY = 0;

// Mouse events
canvas.addEventListener('mousedown', (e) => {
    const rect = canvas.getBoundingClientRect();
    mouseX = e.clientX - rect.left;
    mouseY = e.clientY - rect.top;

    for (let planet of planets) {
        const dx = mouseX - planet.x;
        const dy = mouseY - planet.y;
        const distance = Math.sqrt(dx * dx + dy * dy);

        if (distance < planet.radius + 5) {
            draggedPlanet = planet;
            planet.isDragging = true;
            canvas.classList.add('dragging');
            break;
        }
    }
});

canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    mouseX = e.clientX - rect.left;
    mouseY = e.clientY - rect.top;

    if (draggedPlanet) {
        draggedPlanet.x = mouseX;
        draggedPlanet.y = mouseY;
        draggedPlanet.vx = 0;
        draggedPlanet.vy = 0;
    }
});

canvas.addEventListener('mouseup', () => {
    if (draggedPlanet) {
        draggedPlanet.isDragging = false;

        // Calculate initial velocity based on position (perpendicular to radius)
        const dx = draggedPlanet.x - center.x;
        const dy = draggedPlanet.y - center.y;
        const distance = Math.sqrt(dx * dx + dy * dy);

        if (distance > 0) {
            // Perpendicular velocity for orbit using orbital velocity formula
            const perpX = -dy / distance;
            const perpY = dx / distance;
            const speed = Math.sqrt(GRAVITY_STRENGTH / distance);

            draggedPlanet.vx = perpX * speed;
            draggedPlanet.vy = perpY * speed;
        }

        draggedPlanet = null;
        canvas.classList.remove('dragging');
    }
});

canvas.addEventListener('mouseleave', () => {
    if (draggedPlanet) {
        draggedPlanet.isDragging = false;
        draggedPlanet = null;
        canvas.classList.remove('dragging');
    }
});

const DAMPING = 1.0; // No damping - keeps orbits stable

function updatePhysics() {
    planets.forEach(planet => {
        if (planet.isDragging) return;

        // Calculate distance and direction to center
        const dx = center.x - planet.x;
        const dy = center.y - planet.y;
        const distance = Math.sqrt(dx * dx + dy * dy);

        if (distance > 1) {
            // Gravitational acceleration (F = G*m1*m2/r^2, simplified to a = G/r^2)
            const force = GRAVITY_STRENGTH / (distance * distance);
            const ax = (dx / distance) * force;
            const ay = (dy / distance) * force;

            // Update velocity
            planet.vx += ax;
            planet.vy += ay;

            // Apply slight damping
            planet.vx *= DAMPING;
            planet.vy *= DAMPING;
        }

        // Update position
        planet.x += planet.vx;
        planet.y += planet.vy;
    });
}

function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Draw orbital paths (faint circles)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.lineWidth = 1;
    planets.forEach(planet => {
        if (!planet.isDragging) {
            const dx = planet.x - center.x;
            const dy = planet.y - center.y;
            const distance = Math.sqrt(dx * dx + dy * dy);

            ctx.beginPath();
            ctx.arc(center.x, center.y, distance, 0, Math.PI * 2);
            ctx.stroke();
        }
    });

    // Draw sun (center point)
    ctx.fillStyle = sun.color;
    ctx.shadowBlur = 20;
    ctx.shadowColor = sun.color;
    ctx.beginPath();
    ctx.arc(center.x, center.y, sun.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Draw planets
    planets.forEach(planet => {
        ctx.fillStyle = planet.color;
        ctx.shadowBlur = 15;
        ctx.shadowColor = planet.color;
        ctx.beginPath();
        ctx.arc(planet.x, planet.y, planet.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;

        // Draw subtle trail line to center when dragging
        if (planet.isDragging) {
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
            ctx.lineWidth = 1;
            ctx.setLineDash([5, 5]);
            ctx.beginPath();
            ctx.moveTo(planet.x, planet.y);
            ctx.lineTo(center.x, center.y);
            ctx.stroke();
            ctx.setLineDash([]);
        }
    });
}

function animate() {
    updatePhysics();
    draw();
    requestAnimationFrame(animate);
}

animate();
