// ========================================
// WRITER - ABA DE ESCRITA DOS CAPÍTULOS
// O texto fica no campo "content" do documento do capítulo.
// ========================================

const Writer = {
    chapter: null,
    pending: new Map(),   // chapterId -> { chapter, html, timer }
    ready: false,
    MAX_BYTES: 900000,    // o Firestore aceita até ~1 MB por documento

    init() {
        if (this.ready) return;
        this.ready = true;

        const $ = id => document.getElementById(id);
        this.editor = $('writerEditor');
        this.select = $('writerChapter');
        this.statusEl = $('writerStatus');
        this.countEl = $('writerCount');

        this.select.addEventListener('change', () => this.load(this.select.value));
        this.editor.addEventListener('input', () => this.onInput());
        this.editor.addEventListener('paste', e => this.onPaste(e));
        this.editor.addEventListener('blur', () => this.flush());

        document.querySelectorAll('#writerToolbar button').forEach(btn => {
            // mantém a seleção do texto ao tocar no botão
            btn.addEventListener('mousedown', e => e.preventDefault());
            btn.addEventListener('click', () => this.format(btn.dataset.cmd));
        });

        $('btnWriterNew').addEventListener('click', () => App.openChapterModal());
        $('btnWriterCopy').addEventListener('click', () => this.copy());
        $('btnWriterExport').addEventListener('click', () => this.exportMd());
        $('btnWriterImport').addEventListener('click', () => $('writerFile').click());
        $('writerFile').addEventListener('change', e => this.importFile(e));

        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'hidden') this.flush();
        });

        document.execCommand('defaultParagraphSeparator', false, 'p');
    },

    // Atualiza a lista de capítulos (chamado sempre que a lista é redesenhada)
    refresh() {
        if (!this.ready) return;
        const chapters = App.chapters;
        const keep = this.chapter && chapters.find(c => c.id === this.chapter.id);

        this.select.innerHTML = '';
        chapters.forEach(c => {
            const opt = document.createElement('option');
            opt.value = c.id;
            opt.textContent = Storage.getChapterDisplayName(c);
            this.select.appendChild(opt);
        });

        document.getElementById('writerEmpty').style.display = chapters.length ? 'none' : 'block';
        document.getElementById('writerArea').style.display = chapters.length ? 'block' : 'none';

        if (!chapters.length) {
            this.chapter = null;
            this.editor.innerHTML = '';
            return;
        }

        if (keep) {
            this.chapter = keep;
            this.select.value = keep.id;
        } else {
            this.load(chapters[0].id);
        }
    },

    openChapter(id) {
        document.querySelector('.tab-btn[data-tab="writing"]').click();
        this.load(id);
    },

    load(id) {
        this.flush();
        const chapter = App.chapters.find(c => c.id === id);
        if (!chapter) return;

        this.chapter = chapter;
        this.select.value = id;

        const waiting = this.pending.get(id);
        let html = waiting ? waiting.html : (chapter.content || '');
        let restored = false;

        const draft = this.readDraft(id);
        if (!waiting && draft && draft.html !== html) {
            const sameBase = draft.base === this.version(chapter);
            if (sameBase || confirm('Existe um rascunho salvo neste aparelho que difere do texto na nuvem. Usar o rascunho do aparelho?')) {
                html = draft.html;
                restored = true;
            } else {
                this.clearDraft(id);
            }
        }

        this.editor.innerHTML = this.sanitize(html);
        this.updateCount();
        this.setStatus(html ? 'Salvo ✨' : 'Página em branco ✨');
        if (restored) this.onInput();
    },

    version(chapter) {
        return chapter.updatedAt?.toMillis?.() || chapter.savedAt || 0;
    },

    draftKey(id) { return `draft:${Storage.userId}:${id}`; },

    readDraft(id) {
        try { return JSON.parse(localStorage.getItem(this.draftKey(id))); } catch { return null; }
    },

    writeDraft(id, data) {
        try { localStorage.setItem(this.draftKey(id), JSON.stringify(data)); } catch { /* sem espaço */ }
    },

    clearDraft(id) {
        try { localStorage.removeItem(this.draftKey(id)); } catch { /* ignora */ }
    },

    onInput() {
        if (!this.chapter) return;
        const chapter = this.chapter;
        const html = this.editor.textContent.trim() || this.editor.querySelector('hr') ? this.editor.innerHTML : '';

        this.writeDraft(chapter.id, { html, base: this.version(chapter) });
        this.updateCount();
        this.setStatus('Escrevendo…');

        clearTimeout(this.pending.get(chapter.id)?.timer);
        this.pending.set(chapter.id, {
            chapter,
            html,
            timer: setTimeout(() => this.save(chapter.id), 1500)
        });
    },

    flush() {
        for (const id of [...this.pending.keys()]) this.save(id);
    },

    cancel(id) {
        clearTimeout(this.pending.get(id)?.timer);
        this.pending.delete(id);
        this.clearDraft(id);
        if (this.chapter?.id === id) this.chapter = null;
    },

    async save(id) {
        const job = this.pending.get(id);
        if (!job) return;
        clearTimeout(job.timer);
        this.pending.delete(id);

        const content = this.sanitize(job.html);
        if (new Blob([content]).size > this.MAX_BYTES) {
            this.setStatus('Capítulo grande demais: divida em duas partes');
            return;
        }

        this.setStatus(navigator.onLine ? 'Salvando…' : 'Sem internet: guardado neste aparelho');
        // registra a hora só quando a quantidade de palavras muda
        const changes = { content };
        if (job.chapter.wordSource !== 'manual' && this.countWords(job.chapter.content) !== this.countWords(content)) {
            changes.wordsUpdatedAt = Date.now();
        }

        try {
            await Storage.updateChapter(id, changes);
            Object.assign(job.chapter, changes);
            job.chapter.savedAt = Date.now();
            job.chapter.updatedAt = undefined;
            if (changes.wordsUpdatedAt) App.refreshWords();
            // só apaga o rascunho se nada novo foi digitado enquanto salvava
            if (!this.pending.has(id)) {
                this.clearDraft(id);
                this.setStatus('Salvo ✨');
            }
        } catch (error) {
            console.error('Erro ao salvar texto:', error);
            this.setStatus('Não salvou na nuvem: rascunho guardado no aparelho');
        }
    },

    setStatus(text) { this.statusEl.textContent = text; },

    countWords(html) {
        return this.toPlain(html).match(/[\p{L}\p{N}]+(?:[-'’][\p{L}\p{N}]+)*/gu)?.length || 0;
    },

    // Palavras do texto do capítulo, incluindo o que ainda está sendo salvo
    textWords(chapter) {
        return this.countWords(this.pending.get(chapter.id)?.html ?? chapter.content);
    },

    updateCount() {
        const words = this.countWords(this.editor.innerHTML);
        this.countEl.textContent = `${words.toLocaleString('pt-BR')} ${words === 1 ? 'palavra' : 'palavras'}`;
    },

    format(cmd) {
        this.editor.focus();
        const block = document.queryCommandValue('formatBlock').toLowerCase();
        if (cmd === 'h2') document.execCommand('formatBlock', false, block === 'h2' ? 'p' : 'h2');
        else if (cmd === 'quote') document.execCommand('formatBlock', false, block === 'blockquote' ? 'p' : 'blockquote');
        else if (cmd === 'scene') document.execCommand('insertHTML', false, '<hr><p><br></p>');
        else document.execCommand(cmd, false, null);
        this.onInput();
    },

    onPaste(event) {
        const data = event.clipboardData;
        if (!data) return;
        const text = data.getData('text/plain');
        const rich = data.getData('text/html');
        if (!text && !rich) return;
        event.preventDefault();

        let html;
        if (this.looksLikeMarkdown(text)) html = this.fromMarkdown(text);
        else if (rich) html = this.sanitize(rich);
        else if (!text.includes('\n')) html = this.escape(text);
        else html = this.fromMarkdown(text);

        document.execCommand('insertHTML', false, html);
        this.onInput();
    },

    looksLikeMarkdown(text) {
        return /(\*\*[^*\n]+\*\*|(^|[\s"“(—])\*[^*\s][^*\n]*\*|(^|[\s"“(—])_[^_\s][^_\n]*_|^#{1,6}\s|^>\s|~~[^~\n]+~~)/m.test(text);
    },

    escape(s) {
        return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    },

    inline(text) {
        // protege caracteres escapados com barra, como \*
        const kept = [];
        let s = text.replace(/\\([\\*_~#>`-])/g, (_, c) => `\u0000${kept.push(c) - 1}\u0000`);
        s = this.escape(s)
            .replace(/\*\*\*(?=\S)(.+?\S)\*\*\*/g, '<strong><em>$1</em></strong>')
            .replace(/\*\*(?=\S)(.+?\S|\S)\*\*/g, '<strong>$1</strong>')
            .replace(/(^|[^\p{L}\p{N}_])__(?=\S)(.+?\S|\S)__(?![\p{L}\p{N}_])/gu, '$1<strong>$2</strong>')
            .replace(/\*(?=\S)([^*]*?[^\s*])\*/g, '<em>$1</em>')
            .replace(/(^|[^\p{L}\p{N}_])_(?=\S)([^_]*?[^\s_])_(?![\p{L}\p{N}_])/gu, '$1<em>$2</em>')
            .replace(/~~(?=\S)(.+?\S|\S)~~/g, '<s>$1</s>');
        return s.replace(/\u0000(\d+)\u0000/g, (_, i) => this.escape(kept[i]));
    },

    // Linhas iniciadas com "-" continuam como texto, pois podem ser falas
    fromMarkdown(markdown) {
        return markdown.replace(/^\uFEFF/, '').split(/\r?\n/).map(raw => {
            const line = raw.trim();
            if (!line) return '';
            if (/^([*\-_]\s*){3,}$/.test(line) || line === '⁂') return '<hr>';
            let m;
            if ((m = line.match(/^(#{1,6})\s+(.*)$/))) {
                const tag = m[1].length < 3 ? 'h2' : 'h3';
                return `<${tag}>${this.inline(m[2])}</${tag}>`;
            }
            if ((m = line.match(/^>\s?(.*)$/))) return `<blockquote>${this.inline(m[1])}</blockquote>`;
            return `<p>${this.inline(line)}</p>`;
        }).join('');
    },

    // Aceita apenas formatação de texto; descarta scripts, links e estilos
    sanitize(html) {
        const doc = new DOMParser().parseFromString(html || '', 'text/html');
        const map = { P: 'p', DIV: 'p', BR: 'br', HR: 'hr', STRONG: 'strong', B: 'strong', EM: 'em', I: 'em',
            U: 'u', S: 's', STRIKE: 's', DEL: 's', H1: 'h2', H2: 'h2', H3: 'h3', H4: 'h3',
            BLOCKQUOTE: 'blockquote', UL: 'ul', OL: 'ol', LI: 'li' };
        const blocks = 'p,div,h1,h2,h3,h4,blockquote,ul,ol,li,hr';

        const walk = node => {
            if (node.nodeType === Node.TEXT_NODE) return this.escape(node.nodeValue);
            if (node.nodeType !== Node.ELEMENT_NODE) return '';
            const name = node.tagName;
            if (['SCRIPT', 'STYLE', 'META', 'TITLE', 'TEMPLATE', 'IFRAME', 'OBJECT'].includes(name)) return '';

            let inner = [...node.childNodes].map(walk).join('');
            const style = node.style;
            const weight = style.fontWeight;
            let tag = map[name];

            // Google Docs envolve tudo em <b style="font-weight:normal">
            if (tag === 'strong' && (weight === 'normal' || weight === '400')) tag = null;
            if (tag === 'p' && name === 'DIV' && node.querySelector(blocks)) tag = null;

            if (name === 'SPAN') {
                if (weight === 'bold' || parseInt(weight, 10) >= 600) inner = `<strong>${inner}</strong>`;
                if (style.fontStyle === 'italic') inner = `<em>${inner}</em>`;
                if (style.textDecoration.includes('underline')) inner = `<u>${inner}</u>`;
            }

            if (!tag) return inner;
            if (tag === 'br' || tag === 'hr') return `<${tag}>`;
            const center = (style.textAlign === 'center' || node.getAttribute('align') === 'center')
                ? ' style="text-align:center"' : '';
            return `<${tag}${center}>${inner}</${tag}>`;
        };

        return [...doc.body.childNodes].map(walk).join('');
    },

    toPlain(html) {
        const doc = new DOMParser().parseFromString(html || '', 'text/html');
        doc.querySelectorAll('br').forEach(el => el.replaceWith('\n'));
        doc.querySelectorAll('hr').forEach(el => el.replaceWith('\n\n* * *\n\n'));
        doc.querySelectorAll('p,h2,h3,blockquote,li').forEach(el => el.append('\n\n'));
        return doc.body.textContent.replace(/\n{3,}/g, '\n\n').trim();
    },

    toMarkdown(html) {
        const doc = new DOMParser().parseFromString(html || '', 'text/html');
        const walk = node => {
            if (node.nodeType === Node.TEXT_NODE) return node.nodeValue.replace(/([\\*_~])/g, '\\$1');
            const inner = [...node.childNodes].map(walk).join('');
            const wrap = mark => inner.trim()
                ? inner.replace(/^(\s*)([\s\S]*?)(\s*)$/, `$1${mark}$2${mark}$3`)
                : inner;
            switch (node.tagName) {
                case 'STRONG': return wrap('**');
                case 'EM': return wrap('*');
                case 'S': return wrap('~~');
                case 'BR': return '\n';
                case 'HR': return '* * *\n\n';
                case 'H2': return `## ${inner}\n\n`;
                case 'H3': return `### ${inner}\n\n`;
                case 'BLOCKQUOTE': return `> ${inner.trim()}\n\n`;
                case 'LI': return `- ${inner.trim()}\n`;
                case 'P': return `${inner}\n\n`;
                default: return inner;
            }
        };
        return walk(doc.body).replace(/\n{3,}/g, '\n\n').trim() + '\n';
    },

    async copy() {
        const html = this.sanitize(this.editor.innerHTML);
        const plain = this.toPlain(html);
        if (!plain) return App.showToast('Não há texto para copiar.', 'info');

        try {
            await navigator.clipboard.write([new ClipboardItem({
                'text/html': new Blob([html], { type: 'text/html' }),
                'text/plain': new Blob([plain], { type: 'text/plain' })
            })]);
            App.showToast('Copiado com itálico e negrito ✨', 'success');
        } catch {
            const onCopy = e => {
                e.preventDefault();
                e.clipboardData.setData('text/html', html);
                e.clipboardData.setData('text/plain', plain);
            };
            document.addEventListener('copy', onCopy, { once: true });
            const ok = document.execCommand('copy');
            document.removeEventListener('copy', onCopy);
            App.showToast(ok ? 'Copiado ✨' : 'Não consegui copiar. Selecione o texto e copie.', ok ? 'success' : 'error');
        }
    },

    async importFile(event) {
        const file = event.target.files[0];
        event.target.value = '';
        if (!file || !this.chapter) return;
        const target = this.chapter.id;

        const text = await file.text();
        if (this.chapter?.id !== target) return;
        if (this.editor.textContent.trim() &&
            !confirm('Substituir o texto deste capítulo pelo arquivo?')) return;

        this.editor.innerHTML = this.fromMarkdown(text);
        this.onInput();
    },

    exportMd() {
        if (!this.chapter) return;
        const name = Storage.getChapterDisplayName(this.chapter).replace(/[\\/:*?"<>|]/g, '').trim();
        const url = URL.createObjectURL(new Blob([this.toMarkdown(this.editor.innerHTML)], { type: 'text/markdown' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = `${name}.md`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
};
