// Imagem de compartilhamento (formato story, 1080x1920)
const Share = {
    bookId: null,
    background: 'noite',
    photo: null,
    mode: 'book', // 'book' = atualização geral | 'chapter' = um capítulo
    chapterId: null,
    show: { cover: true, title: true, words: true, chapters: true, comment: false },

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
        modal.querySelectorAll('[data-mode]').forEach(button =>
            button.onclick = () => this.setMode(button.dataset.mode));
        document.getElementById('shareChapter').onchange = event => {
            this.chapterId = event.target.value;
            this.draw();
        };
        document.getElementById('btnShareSave').onclick = () => this.save();
        const send = document.getElementById('btnShareSend');
        send.onclick = () => this.send();
        // só mostra "Compartilhar" onde o aparelho sabe enviar arquivos
        const probe = new File([''], 'a.png', { type: 'image/png' });
        send.hidden = !navigator.canShare?.({ files: [probe] });
    },

    async open(bookId) {
        this.bookId = bookId;
        this.book = App.books.find(b => b.id === bookId);
        if (!this.book) return;
        this.cover = this.book.cover ? await this.loadImage(this.book.cover).catch(() => null) : null;
        // as fontes precisam estar carregadas antes de desenhar no canvas
        await Promise.all([
            document.fonts.load('400 180px "Great Vibes"'),
            document.fonts.load('italic 400 40px Lora'),
            document.fonts.load('400 80px Marcellus'),
            document.fonts.load('600 40px Nunito')
        ]).catch(() => {});
        this.fillChapters();
        this.setMode('book');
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

    fillChapters() {
        const chapters = App.allChapters.filter(c => c.bookId === this.bookId)
            .sort((a, b) => (a.number || 0) - (b.number || 0));
        const select = document.getElementById('shareChapter');
        select.innerHTML = chapters.map(c =>
            `<option value="${c.id}">${App.escapeHtml(Storage.getChapterDisplayName(c))}</option>`).join('');
        // começa no capítulo mexido por último
        const latest = [...chapters].sort((a, b) => (b.wordsUpdatedAt || 0) - (a.wordsUpdatedAt || 0))[0];
        this.chapterId = latest?.id || null;
        if (latest) select.value = latest.id;
        document.querySelector('#modalShare [data-mode="chapter"]').disabled = !chapters.length;
    },

    setMode(mode) {
        this.mode = mode;
        document.querySelectorAll('#modalShare [data-mode]').forEach(button =>
            button.classList.toggle('active', button.dataset.mode === mode));
        document.getElementById('shareChapter').hidden = mode !== 'chapter';
        document.getElementById('shareChaptersLabel').textContent = mode === 'chapter' ? 'Status' : 'Capítulos';
        this.draw();
    },

    chapter() {
        return this.mode === 'chapter' ? App.allChapters.find(c => c.id === this.chapterId) : null;
    },

    numbers() {
        const chapter = this.chapter();
        let entries = App.feed(this.bookId);
        if (chapter) entries = entries.filter(e => e.chapterId === chapter.id);
        const list = [];
        if (this.show.words) {
            list.push([Storage.calculateTotalWords(entries).toLocaleString('pt-BR'),
                chapter ? 'palavras' : 'palavras escritas']);
        }
        if (this.show.chapters) {
            if (chapter) {
                list.push([Storage.getStatusLabel(chapter.status || 'not_written'), 'status']);
            } else {
                const written = App.allChapters.filter(c => c.bookId === this.bookId && App.isWritten(c)).length;
                list.push([String(written), written === 1 ? 'capítulo escrito' : 'capítulos escritos']);
            }
        }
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

    // estrelinha de quatro pontas
    sparkle(ctx, x, y, r, color = '#f9d3e6') {
        ctx.beginPath();
        ctx.moveTo(x, y - r);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.quadraticCurveTo(x, y, x, y + r);
        ctx.quadraticCurveTo(x, y, x - r, y);
        ctx.quadraticCurveTo(x, y, x, y - r);
        ctx.fillStyle = color;
        ctx.fill();
    },

    // janela em arco, o mesmo formato do app
    arch(ctx, x, y, w, h, r) {
        const top = Math.min(w / 2, h - r);
        ctx.beginPath();
        ctx.moveTo(x, y + top);
        ctx.ellipse(x + w / 2, y + top, w / 2, top, 0, Math.PI, Math.PI * 2);
        ctx.lineTo(x + w, y + h - r);
        ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
        ctx.lineTo(x + r, y + h);
        ctx.arcTo(x, y + h, x, y + h - r, r);
        ctx.closePath();
    },

    flourish(ctx, y) {
        ctx.save();
        ctx.translate(540 - 260, y);
        ctx.scale(2.6, 2.6);
        ctx.strokeStyle = '#f6c0da';
        ctx.lineWidth = 1.2;
        ctx.lineCap = 'round';
        ctx.stroke(new Path2D('M88 12C70 12 66 3 50 4s-18 13-8 13 6-11-6-9S18 14 6 12M112 12c18 0 22-9 38-8s18 13 8 13-6-11 6-9 18 6 30 4'));
        ctx.restore();
        this.sparkle(ctx, 540, y + 31, 24);
    },

    glass(ctx, x, y, w, h, r) {
        this.roundRect(ctx, x, y, w, h, r);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.13)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(246, 192, 218, 0.65)';
        ctx.lineWidth = 2;
        ctx.stroke();
    },

    header(ctx) {
        // lua crescente
        ctx.save();
        ctx.translate(540 - 42, 82);
        ctx.scale(1.75, 1.75);
        ctx.fillStyle = '#f6c0da';
        ctx.shadowColor = 'rgba(246, 192, 218, 0.9)';
        ctx.shadowBlur = 30;
        ctx.fill(new Path2D('M30 5a19 19 0 1 0 13 30A16 16 0 0 1 30 5z'));
        ctx.restore();

        const [small, big] = this.mode === 'chapter' ? ['DIÁRIO DE', 'Escrita'] : ['ATUALIZAÇÃO DE', 'Escrita'];
        ctx.save();
        ctx.shadowColor = 'rgba(40, 20, 80, 0.55)';
        ctx.shadowBlur = 22;
        ctx.fillStyle = '#fbf5ff';
        ctx.textBaseline = 'alphabetic';
        ctx.font = '400 50px Marcellus, serif';
        // espaçamento entre letras feito à mão (funciona em qualquer navegador)
        const spacing = 14;
        const widths = [...small].map(c => ctx.measureText(c).width);
        let x = 540 - (widths.reduce((a, b) => a + b, 0) + spacing * (widths.length - 1)) / 2;
        ctx.textAlign = 'left';
        [...small].forEach((c, i) => { ctx.fillText(c, x, 242); x += widths[i] + spacing; });
        ctx.textAlign = 'center';
        ctx.font = '400 210px "Great Vibes", cursive';
        ctx.fillStyle = '#ffe3f1';
        ctx.fillText(big, 540, 420);
        ctx.restore();
        this.sparkle(ctx, 190, 338, 26);
        this.sparkle(ctx, 236, 392, 13);
        this.sparkle(ctx, 892, 300, 18);
        this.sparkle(ctx, 866, 374, 30);
    },

    draw() {
        if (!this.book) return;
        const canvas = document.getElementById('shareCanvas');
        const ctx = canvas.getContext('2d');
        const W = canvas.width, H = canvas.height;
        this.drawBackground(ctx, W, H);
        ctx.strokeStyle = 'rgba(246, 192, 218, 0.7)';
        ctx.lineWidth = 3;
        this.roundRect(ctx, 40, 40, W - 80, H - 80, 60);
        ctx.stroke();
        this.header(ctx);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';

        const chapter = this.chapter();
        ctx.font = '400 66px Marcellus, serif';
        const titleLines = this.show.title ? this.wrap(ctx, this.book.title, 860, 2) : [];
        ctx.font = 'italic 400 42px Lora, serif';
        const chapterLines = chapter ? this.wrap(ctx, Storage.getChapterDisplayName(chapter), 860, 2) : [];
        const numbers = this.numbers();

        const top = 480, bottom = 1780, gap = 34;
        const titleH = titleLines.length * 80 + chapterLines.length * 56;
        const statsH = numbers.length ? 200 : 0;
        const commentH = this.show.comment ? 330 : 0;
        const others = [titleH, statsH, commentH].filter(Boolean);
        const othersH = others.reduce((a, b) => a + b, 0) + gap * others.length;
        // a capa vai inteira, na proporção original, com folga dentro do arco
        const ratio = this.cover ? this.cover.width / this.cover.height : 2 / 3;
        const side = 70, foot = 40;
        // altura livre acima da capa para o arco não passar pelos cantos dela
        const headroom = w => {
            const radius = w / 2 + side;
            return radius - Math.sqrt(radius ** 2 - (w / 2 + 30) ** 2);
        };
        const room = bottom - top - othersH;
        let coverH = 0, coverW = 0, archH = 0;
        if (this.show.cover) {
            coverH = 800;
            do {
                coverH -= 5;
                coverW = Math.min(620, coverH * ratio);
                archH = headroom(coverW) + coverW / ratio + foot;
            } while (archH > room && coverH > 300);
            coverH = coverW / ratio;
        }
        const total = archH + othersH - (archH ? 0 : gap);
        let y = top + Math.max(0, (bottom - top - total) / 2);

        if (this.show.cover) {
            const archW = coverW + side * 2;
            const ax = (W - archW) / 2;
            this.arch(ctx, ax, y, archW, archH, 46);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
            ctx.fill();
            ctx.strokeStyle = 'rgba(246, 192, 218, 0.85)';
            ctx.lineWidth = 3;
            ctx.stroke();
            this.arch(ctx, ax + 14, y + 14, archW - 28, archH - 28, 34);
            ctx.strokeStyle = 'rgba(246, 192, 218, 0.4)';
            ctx.lineWidth = 2;
            ctx.stroke();
            this.sparkle(ctx, W / 2, y + headroom(coverW) / 2 + 6, 20);
            this.drawCover(ctx, (W - coverW) / 2, y + archH - foot - coverH, coverW, coverH);
            y += archH + gap;
        }

        ctx.save();
        ctx.shadowColor = 'rgba(12, 8, 40, 0.55)';
        ctx.shadowBlur = 16;
        ctx.fillStyle = '#fbf5ff';
        ctx.font = '400 66px Marcellus, serif';
        titleLines.forEach(line => { ctx.fillText(line, W / 2, y); y += 80; });
        ctx.fillStyle = '#ffd9ec';
        ctx.font = 'italic 400 42px Lora, serif';
        chapterLines.forEach(line => { ctx.fillText(line, W / 2, y + 4); y += 56; });
        ctx.restore();
        if (titleH) y += gap;

        if (numbers.length) {
            const boxW = numbers.length === 2 ? 420 : 520;
            let x = (W - boxW * numbers.length - 30 * (numbers.length - 1)) / 2;
            numbers.forEach(([value, label]) => {
                this.glass(ctx, x, y, boxW, statsH, 48);
                ctx.fillStyle = '#fbf5ff';
                let size = 100;
                do { ctx.font = `400 ${size}px Marcellus, serif`; size -= 4; }
                while (ctx.measureText(value).width > boxW - 50);
                ctx.textBaseline = 'middle';
                ctx.fillText(value, x + boxW / 2, y + 82);
                ctx.textBaseline = 'top';
                ctx.fillStyle = '#e9e0ff';
                ctx.font = '600 36px Nunito, sans-serif';
                ctx.fillText(label, x + boxW / 2, y + 138);
                x += boxW + 30;
            });
            y += statsH + gap;
        }

        if (commentH) {
            // espaço em branco para escrever depois (no Instagram, por exemplo)
            this.roundRect(ctx, 110, y, W - 220, commentH, 44);
            ctx.fillStyle = 'rgba(255, 250, 253, 0.94)';
            ctx.fill();
            this.roundRect(ctx, 128, y + 18, W - 256, commentH - 36, 30);
            ctx.strokeStyle = 'rgba(190, 120, 190, 0.45)';
            ctx.lineWidth = 2;
            ctx.stroke();
            this.sparkle(ctx, 128, y + 18, 24, '#e98abb');
            this.sparkle(ctx, W - 128, y + commentH - 18, 24, '#e98abb');
        }

        this.flourish(ctx, 1798);
    },

    drawCover(ctx, x, y, w, h) {
        const radius = w * 0.035; // cantos discretos, sem comer a arte
        ctx.save();
        ctx.shadowColor = 'rgba(8, 6, 30, 0.55)';
        ctx.shadowBlur = 55;
        ctx.shadowOffsetY = 26;
        this.roundRect(ctx, x, y, w, h, radius);
        ctx.fillStyle = this.book.color || '#8a63d2';
        ctx.fill();
        ctx.restore();
        ctx.save();
        this.roundRect(ctx, x, y, w, h, radius);
        ctx.clip();
        if (this.cover) {
            this.drawFill(ctx, this.cover, x, y, w, h);
        } else {
            ctx.fillStyle = '#fff';
            ctx.font = `400 ${Math.round(w * 0.11)}px Marcellus, serif`;
            this.wrap(ctx, this.book.title, w * 0.84, 4)
                .forEach((line, i) => ctx.fillText(line, x + w / 2, y + h * 0.16 + i * w * 0.14));
            ctx.font = `${Math.round(w * 0.25)}px serif`;
            ctx.fillText(this.book.emoji || '📖', x + w / 2, y + h * 0.62);
        }
        ctx.restore();
    },

    toFile(callback) {
        document.getElementById('shareCanvas').toBlob(blob => {
            if (!blob) return App.showToast('Não consegui gerar a imagem.', 'error');
            const kind = this.mode === 'chapter' ? 'diario' : 'atualizacao';
            const name = `${kind}-${this.book.title.replace(/[^\p{L}\p{N}]+/gu, '-')}-${Date.now()}.png`;
            callback(new File([blob], name, { type: 'image/png' }));
        }, 'image/png');
    },

    // baixa o arquivo direto para o aparelho
    save() {
        this.toFile(file => {
            const link = document.createElement('a');
            link.href = URL.createObjectURL(file);
            link.download = file.name;
            document.body.appendChild(link);
            link.click();
            link.remove();
            setTimeout(() => URL.revokeObjectURL(link.href), 10000);
            App.showToast('Imagem salva!', 'success');
        });
    },

    // abre o menu de envio do aparelho
    send() {
        this.toFile(async file => {
            try {
                await navigator.share({ files: [file] });
            } catch (error) {
                if (error.name !== 'AbortError') App.showToast('Não consegui compartilhar.', 'error');
            }
        });
    }
};

Share.init();
