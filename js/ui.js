// ========================================
// UI - SELETOR, COR DO LIVRO E PAGINAÇÃO
// ========================================

const UI = {
    PAGE_SIZE: 10,
    pages: {},

    init() {
        this.setupSelects();
        this.setupColorPicker();
    },

    // ---------- Seletor próprio (substitui o menu nativo do celular) ----------
    setupSelects() {
        const sheet = document.createElement('div');
        sheet.className = 'sheet';
        sheet.innerHTML = `
            <div class="sheet-overlay"></div>
            <div class="sheet-panel" role="listbox">
                <span class="sheet-handle"></span>
                <h3 class="sheet-title"></h3>
                <div class="sheet-options"></div>
            </div>`;
        document.body.appendChild(sheet);
        this.sheet = sheet;
        sheet.querySelector('.sheet-overlay').addEventListener('click', () => this.closeSheet());
        document.addEventListener('keydown', e => { if (e.key === 'Escape') this.closeSheet(); });

        document.querySelectorAll('select').forEach(select => {
            const wrap = document.createElement('span');
            wrap.className = 'ui-select';
            select.parentNode.insertBefore(wrap, select);
            wrap.appendChild(select);
            wrap.insertAdjacentHTML('beforeend', '<i data-lucide="chevron-down"></i>');
            // o toque cai no invólucro, então o menu nativo não abre
            wrap.addEventListener('click', e => {
                e.preventDefault();
                this.openSheet(select);
            });
            select.addEventListener('keydown', e => {
                if (['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(e.key)) {
                    e.preventDefault();
                    this.openSheet(select);
                }
            });
        });
        lucide.createIcons();
    },

    openSheet(select) {
        const label = select.closest('.form-group, .filter-group, .expenses-filter, .royalties-filter')
            ?.querySelector('label')?.textContent || select.getAttribute('aria-label') || 'Escolha';
        this.sheet.querySelector('.sheet-title').textContent = label.replace(/[:*]/g, '').trim();

        const list = this.sheet.querySelector('.sheet-options');
        list.innerHTML = '';
        [...select.options].forEach(option => {
            const item = document.createElement('button');
            item.type = 'button';
            item.className = 'sheet-option' + (option.selected ? ' selected' : '');
            item.setAttribute('role', 'option');
            item.setAttribute('aria-selected', option.selected);
            item.innerHTML = `<i data-lucide="${option.dataset.icon || 'sparkle'}"></i><span></span><i data-lucide="check" class="sheet-check"></i>`;
            item.querySelector('span').textContent = option.textContent;
            item.addEventListener('click', () => {
                select.value = option.value;
                select.dispatchEvent(new Event('change', { bubbles: true }));
                this.closeSheet();
            });
            list.appendChild(item);
        });
        this.sheet.classList.add('active');
        lucide.createIcons();
    },

    closeSheet() { this.sheet.classList.remove('active'); },

    // ---------- Cor personalizada ----------
    setupColorPicker() {
        const hue = document.getElementById('colorHue');
        const sat = document.getElementById('colorSat');
        const light = document.getElementById('colorLight');
        const hex = document.getElementById('colorHex');

        [hue, sat, light].forEach(input => input.addEventListener('input', () => {
            this.setColor(this.hslToHex(+hue.value, +sat.value, +light.value), 'sliders');
        }));
        hex.addEventListener('input', () => {
            const value = '#' + hex.value.replace(/[^0-9a-f]/gi, '').slice(0, 6);
            if (value.length === 7) this.setColor(value, 'hex');
        });
        hex.addEventListener('blur', () => { hex.value = document.getElementById('bookColor').value; });
        document.querySelectorAll('#formBook .color-option').forEach(btn => {
            btn.addEventListener('click', () => this.setColor(btn.dataset.color));
        });
    },

    setColor(color, source) {
        const value = /^#[0-9a-f]{6}$/i.test(color) ? color.toLowerCase() : '#6ea8fe';
        document.getElementById('bookColor').value = value;
        document.getElementById('colorPreview').style.background = value;
        if (source !== 'hex') document.getElementById('colorHex').value = value;
        document.querySelectorAll('#formBook .color-option').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.color === value);
        });

        const [h, s, l] = this.hexToHsl(value);
        if (source !== 'sliders') {
            document.getElementById('colorHue').value = h;
            document.getElementById('colorSat').value = s;
            document.getElementById('colorLight').value = l;
        }
        const nowH = document.getElementById('colorHue').value;
        const nowS = document.getElementById('colorSat').value;
        document.getElementById('colorSat').style.background =
            `linear-gradient(90deg, hsl(${nowH},0%,55%), hsl(${nowH},100%,55%))`;
        document.getElementById('colorLight').style.background =
            `linear-gradient(90deg, #000, hsl(${nowH},${nowS}%,50%), #fff)`;
    },

    hslToHex(h, s, l) {
        const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
        const channel = n => {
            const k = (n + h / 30) % 12;
            const c = l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
            return Math.round(c * 255).toString(16).padStart(2, '0');
        };
        return `#${channel(0)}${channel(8)}${channel(4)}`;
    },

    hexToHsl(hex) {
        const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.substr(i, 2), 16) / 255);
        const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
        const l = (max + min) / 2;
        let h = 0;
        if (d) {
            if (max === r) h = ((g - b) / d + 6) % 6;
            else if (max === g) h = (b - r) / d + 2;
            else h = (r - g) / d + 4;
        }
        const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
        return [Math.round(h * 60), Math.round(s * 100), Math.round(l * 100)];
    },

    // ---------- Paginação ----------
    paginate(key, list, container, rerender) {
        const total = Math.max(1, Math.ceil(list.length / this.PAGE_SIZE));
        const page = Math.min(Math.max(this.pages[key] || 1, 1), total);
        this.pages[key] = page;

        let pager = container.parentNode.querySelector(`.pager[data-key="${key}"]`);
        if (!pager) {
            pager = document.createElement('nav');
            pager.className = 'pager';
            pager.dataset.key = key;
            container.after(pager);
        }
        pager.style.display = total > 1 ? 'flex' : 'none';
        pager.innerHTML = `
            <button type="button" aria-label="Página anterior" ${page === 1 ? 'disabled' : ''}><i data-lucide="chevron-left"></i></button>
            <span>${page} de ${total}</span>
            <button type="button" aria-label="Próxima página" ${page === total ? 'disabled' : ''}><i data-lucide="chevron-right"></i></button>`;
        const [prev, next] = pager.querySelectorAll('button');
        const go = step => {
            this.pages[key] = page + step;
            rerender();
            container.scrollIntoView({ block: 'start', behavior: 'smooth' });
        };
        prev.addEventListener('click', () => go(-1));
        next.addEventListener('click', () => go(1));

        return list.slice((page - 1) * this.PAGE_SIZE, page * this.PAGE_SIZE);
    }
};
