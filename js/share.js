// Imagem de compartilhamento (formato story, 1080x1920)
const Share = {
    bookId: null,
    background: 'noite',
    photo: null,
    show: { cover: true, title: true, words: true, chapters: true },

    backgrounds: {
        noite: ['#6a5bb8', '#3b3f8f', '#171c45'],
        aurora: ['#f7c5dd', '#b9a3ee', '#5e63b8'],
        oceano: ['#6fa8ee', '#5257b8', '#2a1f63'],
        rosa: ['#f29ac8', '#a764b8', '#3d2a6e']
    },

    init() {
        const modal = document.getElementById('modalShare');
        const close = () => modal.classList.remove('active');
        modal.querySelector('.modal-close').onclick = close;
        modal.querySelector('.modal-overlay').onclick = close;

        modal.querySelectorAll('[data-bg]').forEach(button => button.onclick = () => {
            if (button.dataset.bg === 'foto') return document.getElementById('sharePhoto').click();
            this.setBackground(button.dataset.bg);
        });
        modal.querySelectorAll('[data-show]').forEach(input => input.onchange = () => {
            this.show[input.dataset.show] = input.checked;
            this.draw();
        });
        document.getElementById('sharePhoto').onchange = async event => {
            const file = event.target.files[0];
            event.target.value = '';
            if (!file) return;
            const url = URL.createObjectURL(file);
            try {
                this.photo = await this.loadImage(url);
                this.setBackground('foto');
            } catch (error) {
                App.showToast('Não consegui abrir essa imagem.', 'error');
            } finally {
                URL.revokeObjectURL(url);
            }
        };
        document.getElementById('btnShareSave').onclick = () => this.save();
    },

    async open(bookId) {
        this.bookId = bookId;
        this.book = App.books.find(b => b.id === bookId);
        if (!this.book) return;
        this.cover = this.book.cover ? await this.loadImage(this.book.cover).catch(() => null) : null;
        // as fontes precisam estar carregadas antes de desenhar no canvas
        await Promise.all([
            document.fonts.load('400 80px Marcellus'),
            document.fonts.load('600 40px Nunito')
        ]).catch(() => {});
        this.setBackground(this.background === 'foto' && !this.photo ? 'noite' : this.background);
        document.getElementById('modalShare').classList.add('active');
    },

    loadImage(src) {
        return new Promise((resolve, reject) => {
            const image = new Image();
            image.onload = () => resolve(image);
            image.onerror = reject;
            image.src = src;
        });
    },

    setBackground(name) {
        this.background = name;
        document.querySelectorAll('#modalShare [data-bg]').forEach(button =>
            button.classList.toggle('active', button.dataset.bg === name));
        this.draw();
    },

    numbers() {
        const words = Storage.calculateTotalWords(App.feed(this.bookId)).toLocaleString('pt-BR');
        const chapters = App.allChapters.filter(c => c.bookId === this.bookId && App.isWritten(c)).length;
        const list = [];
        if (this.show.words) list.push([words, 'palavras escritas']);
        if (this.show.chapters) list.push([String(chapters), chapters === 1 ? 'capítulo escrito' : 'capítulos escritos']);
        return list;
    },

    // preenche a área inteira, cortando o excesso
    drawFill(ctx, image, x, y, w, h) {
        const scale = Math.max(w / image.width, h / image.height);
        const sw = w / scale, sh = h / scale;
        ctx.drawImage(image, (image.width - sw) / 2, (image.height - sh) / 2, sw, sh, x, y, w, h);
    },

    roundRect(ctx, x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
    },

    drawBackground(ctx, W, H) {
        const blurred = this.background === 'capa' && this.cover;
        if (this.background === 'foto' && this.photo) {
            this.drawFill(ctx, this.photo, 0, 0, W, H);
        } else if (blurred) {
            // reduzir e ampliar desfoca sem depender de ctx.filter
            const small = document.createElement('canvas');
            small.width = 18; small.height = 32;
            this.drawFill(small.getContext('2d'), this.cover, 0, 0, 18, 32);
            const middle = document.createElement('canvas');
            middle.width = 108; middle.height = 192;
            middle.getContext('2d').drawImage(small, 0, 0, 108, 192);
            ctx.drawImage(middle, 0, 0, W, H);
        } else {
            const colors = this.backgrounds[this.background] || this.backgrounds.noite;
            const gradient = ctx.createRadialGradient(W / 2, 0, 0, W / 2, 0, H);
            colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color));
            ctx.fillStyle = gradient;
            ctx.fillRect(0, 0, W, H);
            // pontinhos de luz, sempre nos mesmos lugares
            for (let i = 0; i < 90; i++) {
                const x = (i * 397 + 71) % W, y = (i * 883 + i * i * 13) % H;
                ctx.fillStyle = `rgba(255, 244, 252, ${0.25 + (i % 5) * 0.12})`;
                ctx.beginPath();
                ctx.arc(x, y, 1.5 + (i % 4), 0, Math.PI * 2);
                ctx.fill();
            }
        }
        if (this.background === 'foto' || blurred) {
            ctx.fillStyle = 'rgba(20, 16, 52, 0.5)';
            ctx.fillRect(0, 0, W, H);
        }
    },

    wrap(ctx, text, maxWidth, maxLines) {
        const lines = [''];
        for (const word of text.split(/\s+/)) {
            const current = lines[lines.length - 1];
            const next = current ? `${current} ${word}` : word;
            if (current && ctx.measureText(next).width > maxWidth) lines.push(word);
            else lines[lines.length - 1] = next;
        }
        if (lines.length > maxLines) {
            lines.length = maxLines;
            lines[maxLines - 1] += '…';
        }
        return lines;
    },

    draw() {
        const canvas = document.getElementById('shareCanvas');
        const ctx = canvas.getContext('2d');
        const W = canvas.width, H = canvas.height;
        this.drawBackground(ctx, W, H);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';

        // mede tudo primeiro para centralizar o conjunto
        const coverW = 600, coverH = 900;
        ctx.font = '400 80px Marcellus, serif';
        const lines = this.show.title ? this.wrap(ctx, this.book.title, 900, 3) : [];
        const numbers = this.numbers();
        const blocks = [];
        if (this.show.cover) blocks.push(coverH);
        if (lines.length) blocks.push(lines.length * 96);
        if (numbers.length) blocks.push(220);
        const gap = 70;
        let y = (H - blocks.reduce((a, b) => a + b, 0) - gap * Math.max(0, blocks.length - 1)) / 2;

        ctx.strokeStyle = 'rgba(246, 192, 218, 0.7)';
        ctx.lineWidth = 3;
        this.roundRect(ctx, 44, 44, W - 88, H - 88, 56);
        ctx.stroke();

        if (this.show.cover) {
            const x = (W - coverW) / 2;
            ctx.save();
            ctx.shadowColor = 'rgba(8, 6, 30, 0.5)';
            ctx.shadowBlur = 60;
            ctx.shadowOffsetY = 28;
            this.roundRect(ctx, x, y, coverW, coverH, 60);
            ctx.fillStyle = this.book.color || '#8a63d2';
            ctx.fill();
            ctx.restore();
            ctx.save();
            this.roundRect(ctx, x, y, coverW, coverH, 60);
            ctx.clip();
            if (this.cover) {
                this.drawFill(ctx, this.cover, x, y, coverW, coverH);
            } else {
                ctx.fillStyle = '#fff';
                ctx.font = '400 62px Marcellus, serif';
                this.wrap(ctx, this.book.title, 500, 4).forEach((line, i) => ctx.fillText(line, W / 2, y + 150 + i * 78));
                ctx.font = '150px serif';
                ctx.fillText(this.book.emoji || '📖', W / 2, y + 560);
            }
            ctx.restore();
            y += coverH + gap;
        }

        ctx.shadowColor = 'rgba(12, 8, 40, 0.55)';
        ctx.shadowBlur = 16;
        ctx.fillStyle = '#fbf5ff';
        if (lines.length) {
            ctx.font = '400 80px Marcellus, serif';
            lines.forEach((line, i) => ctx.fillText(line, W / 2, y + i * 96));
            y += lines.length * 96 + gap;
        }
        numbers.forEach(([value, label], i) => {
            const x = W * (i + 1) / (numbers.length + 1) + (numbers.length === 2 ? (i ? 60 : -60) : 0);
            ctx.fillStyle = '#fbf5ff';
            ctx.font = '400 136px Marcellus, serif';
            ctx.fillText(value, x, y);
            ctx.fillStyle = '#e3dcff';
            ctx.font = '600 46px Nunito, sans-serif';
            ctx.fillText(label, x, y + 164);
        });
        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;
    },

    save() {
        const canvas = document.getElementById('shareCanvas');
        canvas.toBlob(async blob => {
            if (!blob) return App.showToast('Não consegui gerar a imagem.', 'error');
            const name = `${this.book.title.replace(/[^\p{L}\p{N}]+/gu, '-')}.png`;
            const file = new File([blob], name, { type: 'image/png' });
            // no celular abre o menu do sistema (salvar ou mandar direto)
            if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
                try {
                    return await navigator.share({ files: [file] });
                } catch (error) {
                    if (error.name === 'AbortError') return;
                }
            }
            const link = document.createElement('a');
            link.href = URL.createObjectURL(blob);
            link.download = name;
            link.click();
            setTimeout(() => URL.revokeObjectURL(link.href), 2000);
        }, 'image/png');
    }
};

Share.init();
