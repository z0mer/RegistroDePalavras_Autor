// ========================================
// AJUSTE DE FOTO (arrastar e dar zoom)
// ========================================
const PhotoCrop = {
    OUTPUT: 400,
    MAX_ZOOM: 4,
    image: null,
    view: null,
    pointers: new Map(),

    init() {
        this.root = document.getElementById('photoCrop');
        this.canvas = document.getElementById('photoCropCanvas');
        this.range = document.getElementById('photoCropZoom');

        this.range.addEventListener('input', () => this.setZoom(Number(this.range.value)));
        document.getElementById('btnCropCancel').addEventListener('click', () => this.close());
        document.getElementById('btnCropOk').addEventListener('click', () => this.confirm());

        this.canvas.addEventListener('pointerdown', e => {
            this.canvas.setPointerCapture(e.pointerId);
            this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        });
        this.canvas.addEventListener('pointermove', e => this.move(e));
        ['pointerup', 'pointercancel'].forEach(type =>
            this.canvas.addEventListener(type, e => this.pointers.delete(e.pointerId)));
        this.canvas.addEventListener('wheel', e => {
            e.preventDefault();
            this.setZoom(this.view.zoom * (e.deltaY < 0 ? 1.08 : 0.92));
        }, { passive: false });
    },

    // abre o ajuste; crop = enquadramento salvo { zoom, x, y }
    open(image, crop, onConfirm) {
        this.image = image;
        this.onConfirm = onConfirm;
        this.pointers.clear();

        // no menor zoom a foto aparece inteira
        this.minZoom = Math.min(image.width, image.height) / Math.max(image.width, image.height);
        // foto nova: centralizada, puxando um pouco para o topo (rosto)
        const cover = 1 / Math.min(image.width, image.height);
        this.view = crop ? { ...crop } : { zoom: 1, x: 0, y: (image.height * cover - 1) / 4 };

        this.range.min = this.minZoom;
        this.range.max = this.MAX_ZOOM;
        this.range.step = 0.01;
        this.root.hidden = false;
        this.setZoom(this.view.zoom);
    },

    close() {
        this.root.hidden = true;
        this.image = null;
    },

    setZoom(zoom) {
        const previous = this.view.zoom;
        this.view.zoom = Math.min(this.MAX_ZOOM, Math.max(this.minZoom, zoom));
        // mantém o centro do enquadramento no lugar
        const factor = this.view.zoom / previous;
        this.view.x *= factor;
        this.view.y *= factor;
        this.range.value = this.view.zoom;
        this.draw();
    },

    move(e) {
        const last = this.pointers.get(e.pointerId);
        if (!last) return;
        const now = { x: e.clientX, y: e.clientY };
        const other = [...this.pointers.entries()].find(([id]) => id !== e.pointerId)?.[1];
        this.pointers.set(e.pointerId, now);
        const size = this.canvas.clientWidth;

        if (other) { // pinça com dois dedos
            const before = Math.hypot(last.x - other.x, last.y - other.y);
            const after = Math.hypot(now.x - other.x, now.y - other.y);
            if (before > 0) this.setZoom(this.view.zoom * after / before);
            return;
        }
        this.view.x += (now.x - last.x) / size;
        this.view.y += (now.y - last.y) / size;
        this.draw();
    },

    // desenha o enquadramento num quadrado de lado "size" (x e y são frações do lado)
    render(canvas, size) {
        const { image, view } = this;
        const scale = size / Math.min(image.width, image.height) * view.zoom;
        const w = image.width * scale;
        const h = image.height * scale;

        // não deixa a foto escapar do quadro
        const limitX = Math.abs(w - size) / 2 / size;
        const limitY = Math.abs(h - size) / 2 / size;
        view.x = Math.min(limitX, Math.max(-limitX, view.x));
        view.y = Math.min(limitY, Math.max(-limitY, view.y));

        canvas.width = canvas.height = size;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#e9e0f7';
        ctx.fillRect(0, 0, size, size);
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(image, (size - w) / 2 + view.x * size, (size - h) / 2 + view.y * size, w, h);
    },

    draw() {
        this.render(this.canvas, 640);
    },

    confirm() {
        const output = document.createElement('canvas');
        this.render(output, this.OUTPUT);
        this.onConfirm(output.toDataURL('image/jpeg', 0.85), { ...this.view });
        this.close();
    }
};

document.addEventListener('DOMContentLoaded', () => PhotoCrop.init());
