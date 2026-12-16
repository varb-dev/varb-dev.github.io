(() => {
    const canvas = document.getElementById('sand');
    const context = canvas.getContext('2d');
    if (!context) return;

    const rakeRadius = 14;
    const maxGrainSize = 1.7;
    const grains = [];
    const strokes = [];
    let pointer = null;
    let animationFrame = null;
    let width;
    let height;
    let pixelRatio;

    function drawSand(left, top, right, bottom) {
        left = Math.floor(left * pixelRatio) / pixelRatio;
        top = Math.floor(top * pixelRatio) / pixelRatio;
        right = Math.ceil(right * pixelRatio) / pixelRatio;
        bottom = Math.ceil(bottom * pixelRatio) / pixelRatio;

        context.save();
        context.beginPath();
        context.rect(left, top, right - left, bottom - top);
        context.clip();
        context.clearRect(left, top, right - left, bottom - top);
        context.fillStyle = '#fff';

        for (const { x, y, size } of grains) {
            if (x + size > left && x < right && y + size > top && y < bottom) {
                context.fillRect(x, y, size, size);
            }
        }

        context.restore();
    }

    function resize() {
        const newWidth = canvas.clientWidth;
        const newHeight = canvas.clientHeight;
        const newPixelRatio = Math.min(window.devicePixelRatio || 1, 2);
        const sizeChanged = newWidth !== width || newHeight !== height;
        if (!sizeChanged && newPixelRatio === pixelRatio) return;

        width = newWidth;
        height = newHeight;
        pixelRatio = newPixelRatio;
        canvas.width = Math.ceil(width * pixelRatio);
        canvas.height = Math.ceil(height * pixelRatio);
        context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

        if (sizeChanged) {
            pointer = null;
            strokes.length = 0;
            cancelAnimationFrame(animationFrame);
            animationFrame = null;
            grains.length = 0;

            const spacing = Math.max(4.5, Math.sqrt(width * height / 120_000));
            for (let y = 0; y < height; y += spacing) {
                for (let x = 0; x < width; x += spacing) {
                    const cellWidth = Math.min(spacing, width - x);
                    const cellHeight = Math.min(spacing, height - y);
                    const clearance = 9 + Math.random() * (rakeRadius - 9);
                    grains.push({
                        x: x + Math.random() * cellWidth,
                        y: y + Math.random() * cellHeight,
                        size: 0.6 + Math.random() * (maxGrainSize - 0.6),
                        clearanceSquared: clearance * clearance
                    });
                }
            }
        }

        drawSand(0, 0, width, height);
    }

    function rakeSand() {
        animationFrame = null;
        let left = width;
        let top = height;
        let right = 0;
        let bottom = 0;

        for (const { from, to } of strokes) {
            const dx = to.x - from.x;
            const dy = to.y - from.y;
            const length = Math.hypot(dx, dy);
            const directionX = dx / length;
            const directionY = dy / length;
            const normalX = -directionY;
            const normalY = directionX;
            const minX = Math.min(from.x, to.x) - rakeRadius;
            const minY = Math.min(from.y, to.y) - rakeRadius;
            const maxX = Math.max(from.x, to.x) + rakeRadius;
            const maxY = Math.max(from.y, to.y) + rakeRadius;

            for (const grain of grains) {
                if (grain.x < minX || grain.x > maxX || grain.y < minY || grain.y > maxY) continue;

                const offsetX = grain.x - from.x;
                const offsetY = grain.y - from.y;
                const along = offsetX * directionX + offsetY * directionY;
                const across = offsetX * normalX + offsetY * normalY;
                const pastEnd = along - Math.max(0, Math.min(along, length));
                // Sweep the whole path between events so fast movements leave a continuous groove.
                const edgeSquared = grain.clearanceSquared - pastEnd * pastEnd;
                if (across * across >= edgeSquared) continue;

                const edge = Math.sqrt(edgeSquared);
                const shift = (across < 0 ? -edge : edge) - across;
                grain.x = Math.max(0, Math.min(width - grain.size, grain.x + normalX * shift));
                grain.y = Math.max(0, Math.min(height - grain.size, grain.y + normalY * shift));
            }

            left = Math.min(left, minX);
            top = Math.min(top, minY);
            right = Math.max(right, maxX + maxGrainSize);
            bottom = Math.max(bottom, maxY + maxGrainSize);
        }

        strokes.length = 0;
        drawSand(Math.max(0, left), Math.max(0, top), Math.min(width, right), Math.min(height, bottom));
    }

    function movePointer(event) {
        if (!event.isPrimary) return;

        const next = { id: event.pointerId, x: event.clientX, y: event.clientY };
        if (pointer?.id === next.id && (pointer.x !== next.x || pointer.y !== next.y)) {
            strokes.push({ from: pointer, to: next });
            if (animationFrame === null) animationFrame = requestAnimationFrame(rakeSand);
        }
        pointer = next;
    }

    function resetPointer(event) {
        if (pointer?.id === event.pointerId) pointer = null;
    }

    canvas.addEventListener('pointerenter', movePointer);
    canvas.addEventListener('pointermove', movePointer);
    canvas.addEventListener('pointerleave', resetPointer);
    canvas.addEventListener('pointercancel', resetPointer);
    window.addEventListener('blur', () => { pointer = null; });
    window.addEventListener('resize', resize);
    resize();
})();
