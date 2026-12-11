(() => {
    const canvas = document.getElementById('particleCanvas');
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const particles = [];
    const particleCount = 100;
    const mouse = { x: null, y: null, radius: 120 };
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let animationFrame = null;

    function resizeCanvas() {
        const previousWidth = canvas.width || 1;
        const previousHeight = canvas.height || 1;
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
        particles.forEach(particle => {
            particle.x *= canvas.width / previousWidth;
            particle.y *= canvas.height / previousHeight;
        });
    }

    function resetMouse() {
        mouse.x = null;
        mouse.y = null;
    }

    window.addEventListener('mousemove', (event) => {
        mouse.x = event.clientX;
        mouse.y = event.clientY;
    });
    document.addEventListener('mouseleave', resetMouse);
    window.addEventListener('blur', resetMouse);

    class Particle {
        constructor() {
            this.x = Math.random() * canvas.width;
            this.y = Math.random() * canvas.height;
            this.vx = (Math.random() - 0.5) * 0.5;
            this.vy = (Math.random() - 0.5) * 0.5;
            this.size = Math.random() * 3 + 1;
        }

        update() {
            if (mouse.x !== null && mouse.y !== null) {
                const dx = this.x - mouse.x;
                const dy = this.y - mouse.y;
                const distance = Math.sqrt(dx * dx + dy * dy);

                if (distance < mouse.radius) {
                    const force = (mouse.radius - distance) / mouse.radius;
                    const angle = Math.atan2(dy, dx);
                    this.vx += Math.cos(angle) * force * 0.5;
                    this.vy += Math.sin(angle) * force * 0.5;
                }
            }

            this.vx *= 0.98;
            this.vy *= 0.98;
            this.x += this.vx;
            this.y += this.vy;

            if (this.x < 0 || this.x > canvas.width) {
                this.vx *= -1;
                this.x = Math.max(0, Math.min(canvas.width, this.x));
            }
            if (this.y < 0 || this.y > canvas.height) {
                this.vy *= -1;
                this.y = Math.max(0, Math.min(canvas.height, this.y));
            }

            const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
            if (speed < 0.1) {
                this.vx += (Math.random() - 0.5) * 0.1;
                this.vy += (Math.random() - 0.5) * 0.1;
            }
        }

        draw() {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
            ctx.beginPath();
            ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    function animate() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        particles.forEach(particle => {
            if (!reducedMotion.matches) particle.update();
            particle.draw();
        });

        if (!reducedMotion.matches) {
            animationFrame = requestAnimationFrame(animate);
        }
    }

    function updateAnimation() {
        cancelAnimationFrame(animationFrame);
        animationFrame = null;
        if (!document.hidden) animate();
    }

    window.addEventListener('resize', () => {
        resizeCanvas();
        updateAnimation();
    });
    document.addEventListener('visibilitychange', updateAnimation);
    reducedMotion.addEventListener('change', updateAnimation);

    resizeCanvas();
    for (let i = 0; i < particleCount; i++) {
        particles.push(new Particle());
    }
    updateAnimation();
})();
