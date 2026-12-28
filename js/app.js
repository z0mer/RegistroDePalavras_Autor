// ========================================
// APP - MAIN APPLICATION LOGIC
// ========================================

const App = {
    // State
    books: [],
    records: [],
    currentBookId: null,
    currentBook: null,
    currentDeleteTarget: null,
    allChapters: [],
    recordChapters: [],

    // Book detail data
    characters: [],
    scenarios: [],
    chapters: [],
    royalties: [],
    expenses: [],

    // ========================================
    // INITIALIZATION
    // ========================================

    async init() {
        console.log('🚀 Inicializando aplicação...');
        
        Chart.defaults.font.family = 'Nunito, sans-serif';

        // Load saved theme first (before auth check)
        this.loadTheme();
        
        // Initialize Lucide icons for login screen
        lucide.createIcons();
        
        // Setup login button
        document.getElementById('btnGoogleLogin')?.addEventListener('click', () => this.handleLogin());
        
        // Wait for auth state
        const user = await Auth.init();
        
        if (!user) {
            console.log('⏳ Aguardando login...');
            return;
        }
        
        // User is logged in, initialize app
        await this.initApp();
    },

    async initApp() {
        if (this.started) return;
        this.started = true;

        console.log('📱 Inicializando interface...');
        
        // Setup theme toggle
        document.getElementById('btnToggleThemeMobile')?.addEventListener('click', () => this.toggleTheme());
        
        // Setup logout
        document.getElementById('btnLogout')?.addEventListener('click', () => this.handleLogout());
        
        // Setup app
        this.setupNavigation();
        this.setupModals();
        this.setupForms();
        this.setupTabs();
        Writer.init();
        UI.init();
        document.getElementById('btnAccount').addEventListener('click', () => this.openAccount());
        document.getElementById('userName').addEventListener('click', () => this.openAccount());
        document.getElementById('formProfile').addEventListener('submit', e => {
            e.preventDefault();
            this.saveProfile();
        });
        const profileFile = document.getElementById('profilePhotoFile');
        document.getElementById('btnEditProfile').addEventListener('click', () => this.openProfile());
        document.getElementById('btnProfilePick').addEventListener('click', () => profileFile.click());
        document.getElementById('btnProfileAdjust').addEventListener('click', () => this.adjustProfilePhoto());
        document.getElementById('btnProfileRemove').addEventListener('click', () => this.setProfilePhoto(''));
        profileFile.addEventListener('change', () => {
            this.pickProfilePhoto(profileFile.files[0]);
            profileFile.value = '';
        });
        document.getElementById('btnLogoutMobile').addEventListener('click', () => this.handleLogout());

        // ao abrir o app, sempre começa na tela inicial
        history.replaceState(null, '', window.location.pathname + window.location.search);
        localStorage.removeItem('lastPage');
        localStorage.removeItem('lastBookId');

        await this.loadData();

        document.getElementById('recordDate').value = Storage.getDateString();
        
        // Initialize Lucide icons
        lucide.createIcons();
        
        console.log('✅ Aplicação inicializada!');
    },

    async handleLogin() {
        const btn = document.getElementById('btnGoogleLogin');
        const originalText = btn.innerHTML;
        
        try {
            btn.innerHTML = '<span class="loading-spinner"></span> Entrando...';
            btn.disabled = true;
            
            const user = await Auth.signInWithGoogle();
            Storage.setUserId(user.uid);
            
            // Auth state listener will handle the rest
            await this.initApp();
            
        } catch (error) {
            console.error('Erro no login:', error);
            this.showToast(error.message, 'error');
            btn.innerHTML = originalText;
            btn.disabled = false;
        }
    },

    profile: {},
    profileDraft: null,

    openAccount() {
        this.openModal('modalAccount');
    },

    async loadProfile() {
        try {
            this.profile = await Storage.getProfile();
        } catch (error) {
            console.error('Erro ao buscar o perfil:', error);
            this.profile = {};
        }
        this.applyProfile();
    },

    // a foto escolhida no app vale mais que a do e-mail
    applyProfile() {
        const photo = this.profile.photo || auth.currentUser?.photoURL || '';
        ['userAvatar', 'userAvatarMobile'].forEach(id => {
            const img = document.getElementById(id);
            img.style.display = photo ? 'block' : 'none';
            if (photo) img.src = photo;
        });
        const button = document.getElementById('btnAccount');
        button.style.backgroundImage = photo ? `url("${photo}")` : '';
        button.classList.toggle('has-photo', !!photo);
    },

    openProfile() {
        this.closeAllModals();
        this.profileDraft = {
            photo: this.profile.photo || '',
            photoFull: this.profile.photoFull || '',
            photoCrop: this.profile.photoCrop || null,
            changed: false
        };
        document.getElementById('accountName').value = auth.currentUser?.displayName || '';
        this.showProfilePhoto();
        this.openModal('modalProfile');
        lucide.createIcons();
    },

    showProfilePhoto() {
        const own = this.profileDraft.photo;
        const photo = own || auth.currentUser?.photoURL || '';
        const preview = document.getElementById('profilePreview');
        preview.style.backgroundImage = photo ? `url("${photo}")` : '';
        preview.classList.toggle('has-photo', !!photo);
        document.getElementById('btnProfileAdjust').style.display = own ? '' : 'none';
        document.getElementById('btnProfileRemove').style.display = own ? '' : 'none';
    },

    setProfilePhoto(photo, photoFull = '', photoCrop = null) {
        this.profileDraft = { photo, photoFull, photoCrop, changed: true };
        this.showProfilePhoto();
    },

    async pickProfilePhoto(file) {
        if (!file) return;
        try {
            const canvas = await this.readPhoto(file);
            const full = canvas.toDataURL('image/jpeg', 0.8);
            PhotoCrop.open(canvas, null, (photo, crop) => this.setProfilePhoto(photo, full, crop));
        } catch (error) {
            console.error('Erro ao ler a foto:', error);
            this.showToast('Não consegui abrir essa imagem.', 'error');
        }
    },

    adjustProfilePhoto() {
        const { photo, photoFull, photoCrop } = this.profileDraft;
        const image = new Image();
        image.onload = () => PhotoCrop.open(image, photoCrop,
            (result, crop) => this.setProfilePhoto(result, photoFull || photo, crop));
        image.src = photoFull || photo;
    },

    async saveProfile() {
        const displayName = document.getElementById('accountName').value.trim();
        if (!displayName) return this.showToast('Escreva um nome.', 'info');
        try {
            await auth.currentUser.updateProfile({ displayName });
            Auth.updateUserInfo(auth.currentUser);
            this.applyProfile();
            this.renderGreeting();
        } catch (error) {
            console.error('Erro ao salvar nome:', error);
            return this.showToast('Não consegui salvar o nome.', 'error');
        }

        if (this.profileDraft.changed) {
            try {
                const { photo, photoFull, photoCrop } = this.profileDraft;
                await Storage.saveProfile({ photo, photoFull, photoCrop });
                this.profile = { photo, photoFull, photoCrop };
                this.applyProfile();
            } catch (error) {
                console.error('Erro ao salvar a foto:', error);
                return this.showToast('Nome salvo, mas não consegui salvar a foto.', 'error');
            }
        }
        this.closeAllModals();
        this.showToast('Perfil atualizado!', 'success');
    },

    async handleLogout() {
        if (confirm('Tem certeza que deseja sair?')) {
            try {
                Writer.flush();
                await Auth.signOut();
                // Auth state listener will show login screen
                window.location.reload();
            } catch (error) {
                this.showToast('Erro ao sair. Tente novamente.', 'error');
            }
        }
    },

    loadTheme() {
        const savedTheme = localStorage.getItem('theme') || 'light';
        document.documentElement.setAttribute('data-theme', savedTheme);
        this.updateThemeIcon(savedTheme);
    },

    toggleTheme() {
        const currentTheme = document.documentElement.getAttribute('data-theme') || 'light';
        const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
        document.documentElement.setAttribute('data-theme', newTheme);
        localStorage.setItem('theme', newTheme);
        this.updateThemeIcon(newTheme);
    },
    
    updateThemeIcon(theme) {
        document.querySelector('meta[name="theme-color"]')
            ?.setAttribute('content', theme === 'dark' ? '#0b1a33' : '#eef6ff');
        const iconElementMobile = document.querySelector('#btnToggleThemeMobile i');
        const iconName = theme === 'dark' ? 'moon' : 'sun';
        
        if (iconElementMobile) {
            iconElementMobile.setAttribute('data-lucide', iconName);
        }
        lucide.createIcons();
    },

    // ========================================
    // DATA LOADING
    // ========================================

    async loadData() {
        try {
            [this.books, this.records, this.allChapters] = await Promise.all([
                Storage.getBooks(),
                Storage.getRecords(),
                Storage.getAllChapters().catch(error => {
                    console.error('Erro ao buscar capítulos:', error);
                    return [];
                })
            ]);

            this.updateDashboard();
            this.renderBooks();
            this.updateBookSelect();
            await Notes.load();
            await this.loadProfile();
            
            // Restore last page after data is loaded
            this.restoreLastPage();
        } catch (error) {
            console.error('Erro ao carregar dados:', error);
            this.showToast('Erro ao carregar dados. Verifique sua conexão.', 'error');
        }
    },

    async loadBookDetails(bookId) {
        try {
            [this.characters, this.scenarios, this.chapters, this.royalties, this.expenses] = await Promise.all([
                Storage.getCharactersByBook(bookId),
                Storage.getScenariosByBook(bookId),
                Storage.getChaptersByBook(bookId),
                Storage.getRoyaltiesByBook(bookId),
                Storage.getExpensesByBook(bookId)
            ]);
        } catch (error) {
            console.error('Erro ao carregar detalhes do livro:', error);
        }
    },

    // ========================================
    // NAVIGATION
    // ========================================

    setupNavigation() {
        document.querySelectorAll('.nav-item').forEach(btn => {
            btn.addEventListener('click', () => this.navigateTo(btn.dataset.page));
        });

        document.querySelectorAll('.mobile-nav-item[data-page]').forEach(btn => {
            btn.addEventListener('click', () => this.navigateTo(btn.dataset.page));
        });

        document.getElementById('btnBackToBooks').addEventListener('click', () => {
            this.navigateTo('books');
        });

        // Handle browser back/forward buttons
        window.addEventListener('hashchange', () => {
            // o livro já está aberto: não recarregar, senão a aba volta para o começo
            const onBook = document.getElementById('bookDetailsPage').classList.contains('active');
            if (onBook && window.location.hash === `#book/${this.currentBookId}`) return;
            this.restoreLastPage();
        });
    },

    navigateTo(page, bookId = null) {
        // dentro de um livro, o menu continua marcando "Livros"
        const section = page === 'bookDetails' ? 'books' : page;
        document.querySelectorAll('.nav-item, .mobile-nav-item').forEach(item => {
            item.classList.toggle('active', item.dataset.page === section);
        });

        document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
        
        if (page === 'dashboard') {
            document.getElementById('dashboardPage').classList.add('active');
            this.positionShelf();
            window.location.hash = 'dashboard';
            localStorage.setItem('lastPage', 'dashboard');
            localStorage.removeItem('lastBookId');
        } else if (page === 'books') {
            document.getElementById('booksPage').classList.add('active');
            window.location.hash = 'books';
            localStorage.setItem('lastPage', 'books');
            localStorage.removeItem('lastBookId');
        } else if (page === 'bookDetails') {
            document.getElementById('bookDetailsPage').classList.add('active');
            if (this.currentBookId) {
                window.location.hash = `book/${this.currentBookId}`;
                localStorage.setItem('lastPage', 'bookDetails');
                localStorage.setItem('lastBookId', this.currentBookId);
            }
        } else if (page === 'notes') {
            document.getElementById('notesPage').classList.add('active');
            Notes.render();
            window.location.hash = 'notes';
            localStorage.setItem('lastPage', 'notes');
            localStorage.removeItem('lastBookId');
        } else if (page === 'comparison') {
            document.getElementById('comparisonPage').classList.add('active');
            this.loadComparisonData();
            window.location.hash = 'comparison';
            localStorage.setItem('lastPage', 'comparison');
            localStorage.removeItem('lastBookId');
        }
    },

    restoreLastPage() {
        // Check URL hash first, then localStorage
        const hash = window.location.hash.slice(1);
        
        if (hash) {
            if (hash === 'dashboard') {
                this.navigateTo('dashboard');
            } else if (hash === 'books') {
                this.navigateTo('books');
            } else if (hash === 'notes') {
                this.navigateTo('notes');
            } else if (hash === 'comparison') {
                this.navigateTo('comparison');
            } else if (hash.startsWith('book/')) {
                const bookId = hash.split('/')[1];
                if (bookId && this.books.find(b => b.id === bookId)) {
                    this.openBookDetails(bookId);
                } else {
                    this.navigateTo('books');
                }
            }
        } else {
            // Fallback to localStorage
            const lastPage = localStorage.getItem('lastPage');
            const lastBookId = localStorage.getItem('lastBookId');
            
            if (lastPage === 'bookDetails' && lastBookId && this.books.find(b => b.id === lastBookId)) {
                this.openBookDetails(lastBookId);
            } else if (lastPage === 'books') {
                this.navigateTo('books');
            } else if (lastPage === 'notes') {
                this.navigateTo('notes');
            } else if (lastPage === 'comparison') {
                this.navigateTo('comparison');
            } else {
                this.navigateTo('dashboard');
            }
        }
    },

    // ========================================
    // TABS
    // ========================================

    setupTabs() {
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
                document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
                
                Writer.flush();
                if (btn.dataset.tab === 'chapters') this.renderChapters();
                btn.classList.add('active');
                // leva o menu do livro até a aba escolhida
                const nav = btn.parentElement;
                const offset = btn.getBoundingClientRect().left - nav.getBoundingClientRect().left;
                nav.scrollLeft += offset - (nav.clientWidth - btn.offsetWidth) / 2;
                const tabId = 'tab' + btn.dataset.tab.charAt(0).toUpperCase() + btn.dataset.tab.slice(1);
                document.getElementById(tabId).classList.add('active');
            });
        });
    },

    // ========================================
    // DASHBOARD
    // ========================================

    // Lista única: capítulo com palavras vale mais que os registros antigos dele
    feed(bookId = null) {
        const toTime = value => Date.parse(value) || 0;
        const covered = new Set();
        const entries = [];

        this.allChapters.forEach(chapter => {
            const { words } = this.getChapterWords(chapter);
            if (!words && !chapter.wordsUpdatedAt) return; // nunca mudou: ficam os registros antigos
            covered.add(chapter.id);
            if (!words || !this.books.some(b => b.id === chapter.bookId)) return;

            const lastRecord = Math.max(0, ...this.records.filter(r => r.chapterId === chapter.id).map(r => toTime(r.date)));
            entries.push({
                id: chapter.id,
                bookId: chapter.bookId,
                chapterId: chapter.id,
                words,
                time: chapter.wordsUpdatedAt || lastRecord || chapter.createdAt?.toMillis?.() || 0,
                fromChapter: true
            });
        });

        this.records
            .filter(record => !covered.has(record.chapterId))
            .forEach(record => entries.push({ ...record, time: toTime(record.date) }));

        return entries
            .filter(entry => !bookId || entry.bookId === bookId)
            .sort((a, b) => b.time - a.time);
    },

    renderGreeting() {
        const name = (auth.currentUser?.displayName || '').trim(); // o nome inteiro, como ela escreveu
        document.getElementById('greeting').textContent = name ? `Oii, ${name}!` : 'Oii!';
    },

    // A capa é reduzida no aparelho e guardada junto do livro
    async pickCover(file) {
        if (!file) return;
        try {
            const image = await createImageBitmap(file);
            const scale = Math.min(1, 480 / image.width, 720 / image.height);
            const canvas = document.createElement('canvas');
            canvas.width = Math.round(image.width * scale);
            canvas.height = Math.round(image.height * scale);
            canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
            this.setCover(canvas.toDataURL('image/jpeg', 0.8));
        } catch (error) {
            console.error('Erro ao ler a capa:', error);
            this.showToast('Não consegui abrir essa imagem.', 'error');
        }
    },

    setCover(data, changed = true) {
        this.pendingCover = changed ? data : undefined;
        const preview = document.getElementById('coverPreview');
        preview.style.backgroundImage = data ? `url("${data}")` : '';
        preview.classList.toggle('has-cover', !!data);
        document.getElementById('btnCoverRemove').style.display = data ? '' : 'none';
    },

    // reduz a imagem escolhida antes de guardar
    async readPhoto(file) {
        const image = await createImageBitmap(file);
        const scale = Math.min(1, 900 / Math.max(image.width, image.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(image.width * scale);
        canvas.height = Math.round(image.height * scale);
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#e9e0f7';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        return canvas;
    },

    // guarda a foto inteira (reduzida) para poder reajustar depois, e abre o enquadramento
    async pickPhoto(file) {
        if (!file) return;
        try {
            const canvas = await this.readPhoto(file);
            const full = canvas.toDataURL('image/jpeg', 0.8);
            PhotoCrop.open(canvas, null, (photo, crop) => this.setPhoto(photo, true, full, crop));
        } catch (error) {
            console.error('Erro ao ler a foto:', error);
            this.showToast('Não consegui abrir essa imagem.', 'error');
        }
    },

    // reajusta a foto atual (usa a imagem inteira quando ela existe)
    adjustPhoto() {
        const { photo, full, crop } = this.photoState;
        if (!photo) return;
        const image = new Image();
        image.onload = () => PhotoCrop.open(image, full ? crop : null,
            (result, newCrop) => this.setPhoto(result, true, full || photo, newCrop));
        image.src = full || photo;
    },

    setPhoto(data, changed = true, full = '', crop = null) {
        this.photoState = { photo: data, full, crop };
        this.pendingPhoto = changed ? { photo: data, photoFull: full, photoCrop: crop } : undefined;
        const preview = document.getElementById('photoPreview');
        preview.style.backgroundImage = data ? `url("${data}")` : '';
        preview.classList.toggle('has-photo', !!data);
        document.getElementById('btnPhotoAdjust').style.display = data ? '' : 'none';
        document.getElementById('btnPhotoRemove').style.display = data ? '' : 'none';
    },

    updateDashboard() {
        this.renderGreeting();
        this.renderShelf();
        this.renderRecentRecords(); // sempre com todos os livros
    },

    isWritten(chapter) {
        return chapter.status === 'written' || chapter.status === 'revised';
    },

    // Livros em andamento, o mais mexido primeiro
    writingBooks() {
        const entries = this.feed();
        const position = book => {
            const index = entries.findIndex(e => e.bookId === book.id);
            return index === -1 ? entries.length : index;
        };
        return this.books.filter(b => !b.isLaunched).sort((a, b) => position(a) - position(b));
    },

    renderShelf() {
        const carousel = document.getElementById('nowCarousel');
        const books = this.writingBooks();

        const saved = localStorage.getItem('dashboardBook');
        this.dashboardBookId = books.some(b => b.id === saved) ? saved : books[0]?.id || null;

        carousel.classList.toggle('single', books.length <= 1);
        // sem livro em andamento, o cartão mostra os números gerais
        carousel.innerHTML = books.length ? books.map(book => this.nowCard(book)).join('') : this.summaryCard();
        document.getElementById('nowDots').innerHTML = books.length > 1
            ? books.map(b => `<button type="button" data-book="${b.id}" aria-label="Ver ${this.escapeHtml(b.title)}"></button>`).join('') : '';

        carousel.querySelectorAll('.now-cover').forEach(el =>
            el.onclick = () => this.openBookModal(el.dataset.book));
        carousel.querySelectorAll('[data-continue]').forEach(el =>
            el.onclick = () => this.continueWriting(el.dataset.continue));
        carousel.querySelectorAll('[data-share]').forEach(el =>
            el.onclick = () => Share.open(el.dataset.share));
        document.querySelectorAll('#nowDots button').forEach(dot =>
            dot.onclick = () => { this.selectBook(dot.dataset.book); this.positionShelf(true); });
        carousel.onscroll = () => {
            clearTimeout(this.shelfTimer);
            this.shelfTimer = setTimeout(() => this.onShelfScroll(), 80);
        };

        this.selectBook(this.dashboardBookId);
        this.positionShelf();
        lucide.createIcons();
    },

    // Enfeite e os três números (de um livro, ou de todos se não houver um)
    nowStats(bookId) {
        const entries = this.feed(bookId);
        const perChapter = {};
        entries.forEach(e => {
            if (e.chapterId) perChapter[e.chapterId] = (perChapter[e.chapterId] || 0) + (e.words || 0);
        });
        const written = this.allChapters.filter(c => (!bookId || c.bookId === bookId) && this.isWritten(c)).length;

        return `
            <svg class="hero-flourish" viewBox="0 0 200 24" aria-hidden="true">
                <path d="M88 12C70 12 66 3 50 4s-18 13-8 13 6-11-6-9S18 14 6 12M112 12c18 0 22-9 38-8s18 13 8 13-6-11 6-9 18 6 30 4"/>
                <path class="gem" d="M100 3l3 6 7 3-7 3-3 6-3-6-7-3 7-3z"/>
            </svg>
            <div class="now-stats">
                <div><strong>${Storage.calculateTotalWords(entries).toLocaleString('pt-BR')}</strong><span>palavras</span></div>
                <div><strong>${written}</strong><span>capítulos</span></div>
                <div><strong>${Storage.formatWords(Math.max(0, ...Object.values(perChapter)))}</strong><span>maior capítulo</span></div>
            </div>
        `;
    },

    summaryCard() {
        return `<article class="now-card">${this.nowStats(null)}</article>`;
    },

    nowCard(book) {
        const chapters = this.allChapters.filter(c => c.bookId === book.id);
        const done = chapters.filter(c => this.isWritten(c)).length;
        const percent = chapters.length ? Math.round(done / chapters.length * 100) : 0;
        const cover = book.cover
            ? `<img src="${book.cover}" alt="">`
            : `<span class="now-placeholder"><small>${this.escapeHtml(book.title)}</small>${book.emoji || '📖'}</span>`;

        return `
            <article class="now-card" data-book="${book.id}">
                <div class="now-book">
                    <button type="button" class="now-cover" data-book="${book.id}" aria-label="Editar capa"
                        style="background: ${book.color || '#8a63d2'}">${cover}</button>
                    <div class="now-info">
                        <h3>${this.escapeHtml(book.title)}</h3>
                        <div class="now-progress"><div style="width: ${percent}%"><i data-lucide="feather"></i></div></div>
                        <div class="now-numbers">
                            <span>${chapters.length ? `${done} de ${chapters.length} capítulos` : 'Sem capítulos ainda'}</span>
                            <strong>${percent}%</strong>
                        </div>
                    </div>
                </div>
                ${this.nowStats(book.id)}
                <div class="now-actions">
                    <button type="button" class="btn-primary" data-continue="${book.id}">Continuar escrevendo</button>
                    <button type="button" class="now-share" data-share="${book.id}" aria-label="Compartilhar"><i data-lucide="share-2"></i></button>
                </div>
            </article>
        `;
    },

    // Marca o livro que está à mostra no carrossel
    selectBook(bookId) {
        this.dashboardBookId = bookId;
        if (bookId) localStorage.setItem('dashboardBook', bookId);
        document.querySelectorAll('#nowDots button').forEach(dot =>
            dot.classList.toggle('active', dot.dataset.book === bookId));
    },

    onShelfScroll() {
        const carousel = document.getElementById('nowCarousel');
        const center = carousel.scrollLeft + carousel.clientWidth / 2;
        const distance = card => Math.abs(card.offsetLeft + card.offsetWidth / 2 - center);
        const card = [...carousel.children].sort((a, b) => distance(a) - distance(b))[0];
        if (card && carousel.clientWidth && card.dataset.book !== this.dashboardBookId) {
            this.selectBook(card.dataset.book);
        }
    },

    positionShelf(smooth = false) {
        const carousel = document.getElementById('nowCarousel');
        const card = carousel.querySelector(`.now-card[data-book="${this.dashboardBookId}"]`);
        if (!card) return;
        carousel.scrollTo({
            left: card.offsetLeft - (carousel.clientWidth - card.offsetWidth) / 2,
            behavior: smooth ? 'smooth' : 'auto'
        });
    },

    async continueWriting(bookId) {
        const chapters = this.allChapters.filter(c => c.bookId === bookId);
        const next = [...chapters].sort((a, b) => (b.wordsUpdatedAt || 0) - (a.wordsUpdatedAt || 0)
            || this.isWritten(a) - this.isWritten(b) || (a.number || 0) - (b.number || 0))[0];
        await this.openBookDetails(bookId);
        if (next) Writer.openChapter(next.id);
        else document.querySelector('.tab-btn[data-tab="writing"]').click();
    },

    // chamado quando a contagem de um capítulo muda
    refreshWords() {
        this.updateDashboard();
        this.renderBooks();
        if (!this.currentBookId) return;
        const entries = this.feed(this.currentBookId);
        document.getElementById('bookTotalWords').textContent = Storage.formatWords(Storage.calculateTotalWords(entries));
        document.getElementById('bookTotalRecords').textContent = entries.length;
        this.renderBookRecords();
        lucide.createIcons();
    },

    renderRecentRecords() {
        const container = document.getElementById('recentRecords');
        const recentRecords = UI.paginate('recent', this.feed(), container, () => this.renderRecentRecords(), this.isWide() ? 10 : 5);

        if (recentRecords.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <i data-lucide="file-text" class="empty-icon"></i>
                    <p>Nenhum registro ainda. Comece a escrever!</p>
                </div>
            `;
            lucide.createIcons();
            return;
        }

        container.innerHTML = recentRecords.map(record => this.recordCard(record, this.allChapters, false)).join('');
        lucide.createIcons();
    },

    // Nome do livro, capítulo, status e palavras
    recordCard(record, chapters, editable = true) {
        const book = this.books.find(b => b.id === record.bookId);
        const chapter = chapters.find(c => c.id === record.chapterId);
        const status = chapter?.status
            ? `<span class="status-badge status-${chapter.status}">${Storage.getStatusLabel(chapter.status)}</span>` : '';

        return `
            <div class="record-item" data-id="${record.id}">
                <div class="record-info">
                    <div class="record-color" style="background: ${book?.color || '#5b9cf0'}"></div>
                    <div class="record-details">
                        <h4>${this.escapeHtml(book?.title || 'Livro removido')}</h4>
                        <p>${this.escapeHtml(chapter ? Storage.getChapterDisplayName(chapter) : 'Sem capítulo')}</p>
                        ${status}
                    </div>
                </div>
                <div class="record-words">${record.words.toLocaleString('pt-BR')}<small>palavras</small></div>
                ${editable && record.fromChapter ? `<div class="record-actions">
                    <button class="btn-icon" onclick="App.openChapterModal('${record.id}')" title="Editar capítulo"><i data-lucide="pencil"></i></button>
                </div>` : editable ? `<div class="record-actions">
                    <button class="btn-icon" onclick="App.editRecord('${record.id}')" title="Editar"><i data-lucide="pencil"></i></button>
                    <button class="btn-icon" onclick="App.deleteRecord('${record.id}')" title="Excluir"><i data-lucide="trash-2"></i></button>
                </div>` : ''}
            </div>
        `;
    },

    // ========================================
    // BOOKS
    // ========================================

    renderBooks() {
        const container = document.getElementById('booksGrid');

        if (this.books.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <i data-lucide="library" class="empty-icon"></i>
                    <p>Nenhum livro cadastrado ainda.</p>
                    <button class="btn-primary" onclick="App.openBookModal()">Criar Primeiro Livro</button>
                </div>
            `;
            lucide.createIcons();
            return;
        }

        // Sort books alphabetically by title
        const sortedBooks = [...this.books].sort((a, b) => 
            a.title.localeCompare(b.title, 'pt-BR', { sensitivity: 'base' })
        );

        container.innerHTML = sortedBooks.map(book => {
            const launched = book.isLaunched
                ? '<span class="launched-badge">Lançado</span>' : '';
            const title = this.escapeHtml(book.title);
            const art = book.cover
                ? `<img class="book-cover-img" src="${book.cover}" alt="${title}">`
                : `<div class="book-placeholder">
                        <span class="book-placeholder-title">${title}</span>
                        <span class="book-emoji">${book.emoji || '📖'}</span>
                    </div>`;

            return `
                <button type="button" class="book-card" onclick="App.openBookDetails('${book.id}')" aria-label="${title}">
                    <div class="book-cover" style="background: linear-gradient(160deg, ${book.color} 0%, ${this.darkenColor(book.color)} 100%)">
                        ${art}
                        ${launched}
                    </div>
                </button>
            `;
        }).join('');
        lucide.createIcons();
    },

    async openBookDetails(bookId) {
        this.currentBookId = bookId;
        this.currentBook = this.books.find(b => b.id === bookId);
        
        if (!this.currentBook) {
            this.showToast('Livro não encontrado', 'error');
            return;
        }

        // Update header
        document.getElementById('bookDetailTitle').textContent = this.currentBook.title;
        document.getElementById('bookDetailAuthor').textContent = `por ${this.currentBook.author}`;

        // Load book details
        await this.loadBookDetails(bookId);

        // Get book records
        const bookRecords = this.records.filter(r => r.bookId === bookId);
        
        // Count written chapters (status = 'written' or 'revised')
        const writtenChapters = this.chapters.filter(c => c.status === 'written' || c.status === 'revised').length;
        
        // Update stats
        document.getElementById('bookTotalWords').textContent = Storage.formatWords(Storage.calculateTotalWords(this.feed(bookId)));
        document.getElementById('bookTotalRecords').textContent = this.feed(bookId).length;
        document.getElementById('bookWrittenChapters').textContent = writtenChapters;

        // Show/hide royalties tab based on book launched status
        const tabBtnRoyalties = document.getElementById('tabBtnRoyalties');
        if (tabBtnRoyalties) {
            tabBtnRoyalties.style.display = this.currentBook.isLaunched ? '' : 'none';
        }

        // Disable/enable tabs based on launched status
        const disabledTabs = ['progress', 'characters', 'summary', 'settings', 'chapters', 'writing', 'notes'];
        disabledTabs.forEach(tabName => {
            const tabBtn = document.querySelector(`.tab-btn[data-tab="${tabName}"]`);
            const tabContent = document.getElementById(`tab${tabName.charAt(0).toUpperCase() + tabName.slice(1)}`);
            if (tabBtn) {
                if (this.currentBook.isLaunched) {
                    tabBtn.classList.add('tab-disabled');
                    tabBtn.disabled = true;
                } else {
                    tabBtn.classList.remove('tab-disabled');
                    tabBtn.disabled = false;
                }
            }
        });

        UI.pages = {};
        document.getElementById('expensesTypeFilter').value = 'all';
        document.getElementById('royaltiesMonthFilter').value = 'all';

        // Render all tabs
        this.renderBookRecords(bookRecords);
        this.renderCharacters();
        this.renderSummary();
        this.renderScenarios();
        this.renderChapters();
        this.renderExpenses();
        Notes.renderBook();
        
        // Render royalties if book is launched
        if (this.currentBook.isLaunched) {
            this.renderRoyalties();
        }


        // Reset to appropriate tab (royalties for launched, progress for others)
        if (this.currentBook.isLaunched) {
            document.querySelectorAll('.tab-btn').forEach(b => {
                b.classList.toggle('active', b.dataset.tab === 'royalties');
            });
            document.querySelectorAll('.tab-content').forEach(c => {
                c.classList.toggle('active', c.id === 'tabRoyalties');
            });
        } else {
            document.querySelectorAll('.tab-btn').forEach((b, i) => b.classList.toggle('active', i === 0));
            document.querySelectorAll('.tab-content').forEach((c, i) => c.classList.toggle('active', i === 0));
        }

        this.navigateTo('bookDetails');
        lucide.createIcons();
    },

    isWide() {
        return window.matchMedia('(min-width: 769px)').matches;
    },

    renderBookRecords() {
        const container = document.getElementById('bookRecordsList');
        const records = this.feed(this.currentBookId);

        // no computador/tablet: 10 por página; no celular segue a lista inteira
        const pageItems = UI.paginate('history-' + this.currentBookId, records, container,
            () => this.renderBookRecords(), this.isWide() ? 10 : records.length || 1);
        container.parentNode.querySelectorAll('.pager[data-key^="history-"]').forEach(pager => {
            if (pager.dataset.key !== 'history-' + this.currentBookId) pager.remove();
        });

        if (records.length === 0) {
            container.innerHTML = `<div class="empty-state"><p>Nenhum registro para este livro.</p></div>`;
            return;
        }

        container.innerHTML = pageItems.map(record => this.recordCard(record, this.chapters)).join('');
        lucide.createIcons();
    },

    // ========================================
    // CHARACTERS
    // ========================================

    renderCharacters() {
        const container = document.getElementById('charactersGrid');

        if (this.characters.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <i data-lucide="users" class="empty-icon"></i>
                    <p>Nenhum personagem cadastrado.</p>
                </div>
            `;
            lucide.createIcons();
            return;
        }

        container.innerHTML = this.characters.map(char => `
            <div class="character-card tipo-${char.type || 'principal'}" data-id="${char.id}">
                <div class="character-header">
                    <div class="character-avatar">
                        ${char.photo ? `<img src="${char.photo}" alt="">` : char.emoji || '👤'}
                    </div>
                    <div class="character-info">
                        <h4>${this.escapeHtml(char.name)}</h4>
                        <span class="character-type type-${char.type || 'principal'}">${this.getCharacterTypeLabel(char.type)}</span>
                        ${char.avatarName ? `<span class="avatar-name">${this.escapeHtml(char.avatarName)}</span>` : ''}
                        ${char.age || char.gender ? `<span>${[char.age, char.gender].filter(Boolean).join(' • ')}</span>` : ''}
                        ${char.profession ? `<span class="profession">${this.escapeHtml(char.profession)}</span>` : ''}
                    </div>
                    <div class="character-actions">
                        <button class="btn-icon" onclick="App.editCharacter('${char.id}')" title="Editar">
                            <i data-lucide="pencil"></i>
                        </button>
                        <button class="btn-icon" onclick="App.deleteCharacter('${char.id}')" title="Excluir">
                            <i data-lucide="trash-2"></i>
                        </button>
                        <button class="btn-icon btn-expand" onclick="App.toggleCharacterExpand('${char.id}')" title="Expandir">
                            <i data-lucide="chevron-down"></i>
                        </button>
                    </div>
                </div>
                <div class="character-traits collapsed">
                    ${char.appearance ? `<div class="trait"><strong>Aparência</strong><p>${this.escapeHtml(char.appearance)}</p></div>` : ''}
                    ${char.personality ? `<div class="trait"><strong>Personalidade</strong><p>${this.escapeHtml(char.personality)}</p></div>` : ''}
                    ${char.qualities ? `<div class="trait"><strong>Qualidades</strong><p>${this.escapeHtml(char.qualities)}</p></div>` : ''}
                    ${char.flaws ? `<div class="trait"><strong>Defeitos</strong><p>${this.escapeHtml(char.flaws)}</p></div>` : ''}
                </div>
            </div>
        `).join('');
        lucide.createIcons();
    },

    // ========================================
    // SUMMARY
    // ========================================

    renderSummary() {
        const container = document.getElementById('summaryContent');
        const btnEdit = document.getElementById('btnEditSummary');

        if (!this.currentBook?.summary) {
            container.innerHTML = `
                <div class="empty-state">
                    <i data-lucide="file-text" class="empty-icon"></i>
                    <p>Nenhum resumo adicionado.</p>
                    <button class="btn-primary" onclick="App.openSummaryModal()">Adicionar Resumo</button>
                </div>
            `;
            btnEdit.style.display = 'none';
            lucide.createIcons();
            return;
        }

        btnEdit.style.display = 'inline-flex';
        container.innerHTML = `<div class="summary-text">${this.escapeHtml(this.currentBook.summary)}</div>`;
    },

    // ========================================
    // SCENARIOS
    // ========================================

    renderScenarios() {
        const container = document.getElementById('scenariosList');

        if (this.scenarios.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <i data-lucide="map-pin" class="empty-icon"></i>
                    <p>Nenhum cenário cadastrado.</p>
                </div>
            `;
            lucide.createIcons();
            return;
        }

        container.innerHTML = this.scenarios.map(scenario => `
            <div class="scenario-card">
                <div class="scenario-header">
                    <h4><i data-lucide="map-pin"></i> ${this.escapeHtml(scenario.name)}</h4>
                    <div class="character-actions">
                        <button class="btn-icon" onclick="App.editScenario('${scenario.id}')" title="Editar">
                            <i data-lucide="pencil"></i>
                        </button>
                        <button class="btn-icon" onclick="App.deleteScenario('${scenario.id}')" title="Excluir">
                            <i data-lucide="trash-2"></i>
                        </button>
                    </div>
                </div>
                ${scenario.description ? `<p class="scenario-description">${this.escapeHtml(scenario.description)}</p>` : ''}
            </div>
        `).join('');
        lucide.createIcons();
    },

    // ========================================
    // CHAPTERS
    // ========================================

    // Manual, ou contado na Escrita; sem texto, soma os registros diários
    getChapterWords(chapter) {
        if (chapter.wordSource === 'manual') {
            return { words: chapter.manualWords || 0, source: 'manual' };
        }
        return { words: Writer.textWords(chapter), source: 'da escrita' };
    },

    renderChapters() {
        const tbody = document.getElementById('chaptersBody');
        const emptyState = document.getElementById('chaptersEmpty');
        const table = document.querySelector('.chapters-table');

        Writer.refresh();

        this.allChapters = this.allChapters
            .filter(c => c.bookId !== this.currentBookId)
            .concat(this.chapters);
        this.refreshWords();

        if (this.chapters.length === 0) {
            table.style.display = 'none';
            emptyState.style.display = 'block';
            return;
        }

        table.style.display = '';
        emptyState.style.display = 'none';

        // Calculate words per chapter from records
        const bookRecords = this.records.filter(r => r.bookId === this.currentBookId);

        tbody.innerHTML = this.chapters.map(chapter => {
            const { words, source } = this.getChapterWords(chapter);

            // Display name based on type
            const displayNumber = Storage.getChapterDisplayNumber(chapter);
            
            return `
                <tr>
                    <td class="chapter-number">${displayNumber}</td>
                    <td class="chapter-title">${chapter.title ? this.escapeHtml(chapter.title) : '-'}</td>
                    <td class="chapter-words">
                        ${words > 0 ? `${words.toLocaleString('pt-BR')} palavras <small>${source}</small>` : '<small>sem palavras ainda</small>'}
                    </td>
                    <td class="chapter-status">
                        <span class="status-badge status-${chapter.status}">
                            ${Storage.getStatusIcon(chapter.status)} ${Storage.getStatusLabel(chapter.status)}
                        </span>
                    </td>
                    <td class="chapter-actions">
                        <button class="btn-icon" onclick="Writer.openChapter('${chapter.id}')" title="Escrever">
                            <i data-lucide="feather"></i>
                        </button>
                        <button class="btn-icon" onclick="App.editChapter('${chapter.id}')" title="Editar">
                            <i data-lucide="pencil"></i>
                        </button>
                        <button class="btn-icon" onclick="App.deleteChapter('${chapter.id}')" title="Excluir">
                            <i data-lucide="trash-2"></i>
                        </button>
                    </td>
                </tr>
            `;
        }).join('');
        lucide.createIcons();
    },

    renderRoyalties() {
        const tbody = document.getElementById('royaltiesBody');
        const emptyState = document.getElementById('royaltiesEmpty');
        const table = document.querySelector('.royalties-table');
        const filterSelect = document.getElementById('royaltiesMonthFilter');

        // Populate month filter options
        const months = new Set();
        this.royalties.forEach(r => {
            const [year, month] = r.date.split('-');
            months.add(`${year}-${month}`);
        });

        const currentFilter = filterSelect.value;
        const sortedMonths = Array.from(months).sort().reverse();
        
        filterSelect.innerHTML = '<option value="all">Todos os meses</option>' +
            sortedMonths.map(m => {
                const [year, month] = m.split('-');
                const label = new Date(year, parseInt(month) - 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
                return `<option value="${m}">${label.charAt(0).toUpperCase() + label.slice(1)}</option>`;
            }).join('');
        
        filterSelect.value = currentFilter || 'all';

        // Setup filter change listener (only once)
        if (!filterSelect.hasAttribute('data-listener')) {
            filterSelect.setAttribute('data-listener', 'true');
            filterSelect.addEventListener('change', () => { UI.pages.royalties = 1; this.renderRoyalties(); });
        }

        // Filter royalties based on selection
        const selectedMonth = filterSelect.value;
        let filteredRoyalties = this.royalties;
        
        if (selectedMonth !== 'all') {
            filteredRoyalties = this.royalties.filter(r => {
                return r.date.startsWith(selectedMonth);
            });
        }

        // Update stats based on filtered data
        const totalKenps = filteredRoyalties.reduce((sum, r) => sum + (r.kenps || 0), 0);
        const totalOrders = filteredRoyalties.reduce((sum, r) => sum + (r.orders || 0), 0);
        const totalValue = filteredRoyalties.reduce((sum, r) => sum + (r.value || 0), 0);

        document.getElementById('royaltiesTotalKenps').textContent = totalKenps.toLocaleString('pt-BR');
        document.getElementById('royaltiesTotalOrders').textContent = totalOrders.toLocaleString('pt-BR');
        document.getElementById('royaltiesTotalValue').textContent = `R$ ${totalValue.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

        const pageItems = UI.paginate('royalties', filteredRoyalties, table.parentElement, () => this.renderRoyalties());

        if (filteredRoyalties.length === 0) {
            table.style.display = 'none';
            emptyState.style.display = 'block';
            return;
        }

        table.style.display = 'table';
        emptyState.style.display = 'none';

        tbody.innerHTML = pageItems.map(royalty => {
            const formattedDate = new Date(royalty.date + 'T00:00:00').toLocaleDateString('pt-BR');
            const formattedValue = `R$ ${(royalty.value || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

            return `
                <tr>
                    <td class="royalty-date" data-label="Data">${formattedDate}</td>
                    <td class="royalty-kenps" data-label="KENPs">${(royalty.kenps || 0).toLocaleString('pt-BR')}</td>
                    <td class="royalty-orders" data-label="Pedidos">${royalty.orders || 0}</td>
                    <td class="royalty-value" data-label="Valor">${formattedValue}</td>
                    <td class="royalty-actions" data-label="">
                        <button class="btn-icon" onclick="App.editRoyalty('${royalty.id}')" title="Editar">
                            <i data-lucide="pencil"></i>
                        </button>
                        <button class="btn-icon" onclick="App.deleteRoyalty('${royalty.id}')" title="Excluir">
                            <i data-lucide="trash-2"></i>
                        </button>
                    </td>
                </tr>
            `;
        }).join('');
        lucide.createIcons();
    },

    renderExpenses() {
        const tbody = document.getElementById('expensesBody');
        const emptyState = document.getElementById('expensesEmpty');
        const table = document.querySelector('.expenses-table');
        const filterSelect = document.getElementById('expensesTypeFilter');

        // Setup filter change listener (only once)
        if (!filterSelect.hasAttribute('data-listener')) {
            filterSelect.setAttribute('data-listener', 'true');
            filterSelect.addEventListener('change', () => { UI.pages.expenses = 1; this.renderExpenses(); });
        }

        // Filter expenses based on type selection
        const selectedType = filterSelect.value;
        let filteredExpenses = this.expenses;
        
        if (selectedType !== 'all') {
            filteredExpenses = this.expenses.filter(e => e.type === selectedType);
        }

        // Sort alphabetically by type
        filteredExpenses = [...filteredExpenses].sort((a, b) => 
            (a.type || '').localeCompare(b.type || '', 'pt-BR', { sensitivity: 'base' })
        );

        // Update stats based on filtered data
        const totalValue = filteredExpenses.reduce((sum, e) => sum + (e.value || 0), 0);
        const paidValue = filteredExpenses.reduce((sum, e) => {
            const paidPercent = e.paidPercent || 0;
            return sum + ((e.value || 0) * paidPercent / 100);
        }, 0);
        const pendingValue = totalValue - paidValue;

        document.getElementById('expensesTotalValue').textContent = `R$ ${totalValue.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        document.getElementById('expensesPaidValue').textContent = `R$ ${paidValue.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        document.getElementById('expensesPendingValue').textContent = `R$ ${pendingValue.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

        const pageItems = UI.paginate('expenses', filteredExpenses, table.parentElement, () => this.renderExpenses());

        if (filteredExpenses.length === 0) {
            table.style.display = 'none';
            emptyState.style.display = 'block';
            return;
        }

        table.style.display = 'table';
        emptyState.style.display = 'none';

        tbody.innerHTML = pageItems.map(expense => {
            const typeColor = Storage.getExpenseTypeColor(expense.type);
            const formattedValue = `R$ ${(expense.value || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
            const paidPercent = expense.paidPercent || 0;
            const paidLabel = paidPercent === 0 ? 'Pendente' : paidPercent === 50 ? '50% Pago' : 'Pago';
            
            // Show month for Divulgação and Publicidade
            let itemDisplay = this.escapeHtml(expense.item || '-');
            if ((expense.type === 'Divulgação' || expense.type === 'Publicidade') && expense.month) {
                const [year, month] = expense.month.split('-');
                const monthName = new Date(year, parseInt(month) - 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
                itemDisplay += ` <span class="expense-month">(${monthName})</span>`;
            }

            return `
                <tr>
                    <td class="expense-type" data-label="Tipo">
                        <span class="expense-type-badge" style="--tipo: ${typeColor}"><i data-lucide="${Storage.getExpenseTypeIcon(expense.type)}"></i>${this.escapeHtml(expense.type || '-')}</span>
                    </td>
                    <td class="expense-item" data-label="Item">${itemDisplay}</td>
                    <td class="expense-professional" data-label="Profissional">${this.escapeHtml(expense.professional || '-')}</td>
                    <td class="expense-value" data-label="Valor">${formattedValue}</td>
                    <td class="expense-paid" data-label="Status">
                        <span class="paid-badge paid-${paidPercent}">${paidLabel}</span>
                    </td>
                    <td class="expense-actions" data-label="">
                        <button class="btn-icon" onclick="App.editExpense('${expense.id}')" title="Editar">
                            <i data-lucide="pencil"></i>
                        </button>
                        <button class="btn-icon" onclick="App.deleteExpense('${expense.id}')" title="Excluir">
                            <i data-lucide="trash-2"></i>
                        </button>
                    </td>
                </tr>
            `;
        }).join('');
        lucide.createIcons();
    },

    // ========================================
    // MODALS
    // ========================================

    setupModals() {
        document.getElementById('btnPhotoPick').addEventListener('click', () => document.getElementById('characterPhotoFile').click());
        document.getElementById('btnPhotoAdjust').addEventListener('click', () => this.adjustPhoto());
        document.getElementById('btnPhotoRemove').addEventListener('click', () => this.setPhoto(''));
        document.getElementById('characterPhotoFile').addEventListener('change', e => {
            this.pickPhoto(e.target.files[0]);
            e.target.value = '';
        });

        // Book
        document.getElementById('btnCoverPick').addEventListener('click', () => document.getElementById('bookCoverFile').click());
        document.getElementById('btnCoverRemove').addEventListener('click', () => this.setCover(''));
        document.getElementById('bookCoverFile').addEventListener('change', e => {
            this.pickCover(e.target.files[0]);
            e.target.value = '';
        });
        document.getElementById('btnNewBook').addEventListener('click', () => this.openBookModal());
        document.getElementById('btnNewBookEmpty')?.addEventListener('click', () => this.openBookModal());
        document.getElementById('btnEditBook').addEventListener('click', () => this.openBookModal(this.currentBookId));

        // Record
        document.getElementById('btnNewRecord').addEventListener('click', () => this.openQuickMenu());
        document.getElementById('btnNewRecordMobile').addEventListener('click', () => this.openQuickMenu());
        document.getElementById('btnNewRecordBook').addEventListener('click', () => this.openQuickMenu(this.currentBookId));
        document.querySelectorAll('[data-quick]').forEach(button =>
            button.addEventListener('click', () => this.openQuick(button.dataset.quick)));
        document.getElementById('quickChapterBook').addEventListener('change', () => this.suggestChapterNumber());

        // Character
        document.getElementById('btnAddCharacter').addEventListener('click', () => this.openCharacterModal());

        // Summary
        document.getElementById('btnEditSummary').addEventListener('click', () => this.openSummaryModal());

        // Scenario
        document.getElementById('btnAddScenario').addEventListener('click', () => this.openScenarioModal());

        // Chapter
        document.getElementById('recordChapter').addEventListener('change', () => this.updateRecordStatus());
        document.getElementById('btnAddChapter').addEventListener('click', () => this.openChapterModal());
        document.getElementById('chapterWordSource').addEventListener('change', () => this.updateChapterWordFields());

        // Royalty
        document.getElementById('btnAddRoyalty').addEventListener('click', () => this.openRoyaltyModal());

        // Expense
        document.getElementById('btnAddExpense').addEventListener('click', () => this.openExpenseModal());

        // Delete
        document.getElementById('btnDeleteBook').addEventListener('click', () => this.confirmDeleteBook());
        document.getElementById('btnConfirmDelete').addEventListener('click', () => this.executeDelete());

        // Color picker
        document.querySelectorAll('.color-option').forEach(btn => {
            btn.addEventListener('click', () => {
                const parent = btn.closest('form');
                parent.querySelectorAll('.color-option').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                parent.querySelector('input[id$="Color"]').value = btn.dataset.color;
            });
        });

        // Close modals
        document.querySelectorAll('.modal-close, .modal-overlay').forEach(el => {
            el.addEventListener('click', () => this.closeAllModals());
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') this.closeAllModals();
        });
    },

    openModal(modalId) {
        document.getElementById(modalId).classList.add('active');
    },

    closeAllModals() {
        document.querySelectorAll('.modal').forEach(m => m.classList.remove('active'));
    },

    openBookModal(bookId = null) {
        const form = document.getElementById('formBook');
        const title = document.getElementById('modalBookTitle');

        form.reset();
        document.getElementById('bookId').value = '';
        document.getElementById('bookLaunched').checked = false;

        if (bookId) {
            const book = this.books.find(b => b.id === bookId);
            if (book) {
                title.textContent = 'Editar Livro';
                document.getElementById('bookId').value = book.id;
                document.getElementById('bookTitle').value = book.title;
                document.getElementById('bookAuthor').value = book.author;
                document.getElementById('bookColor').value = book.color;
                document.getElementById('bookEmoji').value = book.emoji || '📖';
                document.getElementById('bookLaunched').checked = book.isLaunched || false;

                document.querySelectorAll('#formBook .color-option').forEach(btn => {
                    btn.classList.toggle('active', btn.dataset.color === book.color);
                });
            }
        } else {
            title.textContent = 'Novo Livro';
                        document.getElementById('bookColor').value = '#6ea8fe';
            document.getElementById('bookEmoji').value = '📖';
        }

        this.setCover(this.books.find(b => b.id === bookId)?.cover || '', false);
        UI.setColor(document.getElementById('bookColor').value);
        this.openModal('modalNewBook');
        lucide.createIcons();
    },

    openRecordModal(bookId = null, recordId = null) {
        const form = document.getElementById('formRecord');
        form.reset();
        document.getElementById('recordId').value = '';
        document.getElementById('recordDate').value = Storage.getDateString();

        document.querySelector('#modalNewRecord h2').textContent = recordId ? 'Editar Registro' : 'Novo Registro';
        this.updateBookSelect();

        // Add event listener for book change to update chapters
        document.getElementById('recordBook').onchange = (e) => {
            this.updateChapterSelect(e.target.value);
        };

        if (recordId) {
            // Edit mode
            const record = this.records.find(r => r.id === recordId);
            if (record) {
                document.getElementById('recordId').value = record.id;
                document.getElementById('recordBook').value = record.bookId;
                document.getElementById('recordDate').value = record.date;
                document.getElementById('recordWords').value = record.words;
                document.getElementById('recordNotes').value = record.notes || '';
                
                // Load chapters and set the selected one
                this.updateChapterSelect(record.bookId).then(() => {
                    if (record.chapterId) {
                        document.getElementById('recordChapter').value = record.chapterId;
                        this.updateRecordStatus();
                    }
                });
            }
        } else if (bookId) {
            document.getElementById('recordBook').value = bookId;
            this.updateChapterSelect(bookId);
        }
        
        this.openModal('modalNewRecord');
    },

    editRecord(recordId) {
        const record = this.records.find(r => r.id === recordId);
        if (record) {
            this.openRecordModal(record.bookId, recordId);
        }
    },

    updateRecordStatus() {
        const id = document.getElementById('recordChapter').value;
        const chapter = this.recordChapters.find(c => c.id === id);
        const group = document.getElementById('recordStatusGroup');
        if (!group) return;
        group.style.display = chapter ? 'block' : 'none';
        if (chapter) document.getElementById('recordStatus').value = chapter.status || 'writing';
    },

    async updateChapterSelect(bookId) {
        const select = document.getElementById('recordChapter');
        select.innerHTML = '<option value="">Nenhum capítulo específico</option>';
        this.recordChapters = [];
        this.updateRecordStatus();
        
        if (!bookId) return;
        
        try {
            const chapters = await Storage.getChaptersByBook(bookId);
            // Sort chapters: prologue, chapters, epilogue, extras
            chapters.sort((a, b) => {
                const order = { prologue: 0, chapter: 1, epilogue: 2, extra: 3 };
                const typeA = order[a.type || 'chapter'];
                const typeB = order[b.type || 'chapter'];
                if (typeA !== typeB) return typeA - typeB;
                return (a.number || 0) - (b.number || 0);
            });
            
            this.recordChapters = chapters;
            chapters.forEach(chapter => {
                const option = document.createElement('option');
                option.value = chapter.id;
                option.textContent = Storage.getChapterDisplayName(chapter);
                select.appendChild(option);
            });
        } catch (error) {
            console.error('Erro ao carregar capítulos:', error);
        }
    },

    openCharacterModal(characterId = null) {
        const form = document.getElementById('formCharacter');
        const title = document.getElementById('modalCharacterTitle');

        form.reset();
        document.getElementById('characterId').value = '';
        document.getElementById('characterEmoji').value = '👤';
        document.getElementById('characterType').value = 'principal';
        this.setPhoto('', false);

        if (characterId) {
            const char = this.characters.find(c => c.id === characterId);
            if (char) {
                title.textContent = 'Editar Personagem';
                document.getElementById('characterId').value = char.id;
                document.getElementById('characterName').value = char.name;
                document.getElementById('characterType').value = char.type || 'principal';
                document.getElementById('characterAge').value = char.age || '';
                document.getElementById('characterGender').value = char.gender || '';
                document.getElementById('characterProfession').value = char.profession || '';
                document.getElementById('characterAvatarName').value = char.avatarName || '';
                document.getElementById('characterEmoji').value = char.emoji || '👤';
                document.getElementById('characterAppearance').value = char.appearance || '';
                document.getElementById('characterPersonality').value = char.personality || '';
                document.getElementById('characterQualities').value = char.qualities || '';
                document.getElementById('characterFlaws').value = char.flaws || '';
                this.setPhoto(char.photo || '', false, char.photoFull || '', char.photoCrop || null);
            }
        } else {
            title.textContent = 'Novo Personagem';
        }

        this.openModal('modalCharacter');
        lucide.createIcons();
    },

    openSummaryModal() {
        document.getElementById('summaryText').value = this.currentBook?.summary || '';
        this.openModal('modalSummary');
    },

    openScenarioModal(scenarioId = null) {
        const form = document.getElementById('formScenario');
        const title = document.getElementById('modalScenarioTitle');

        form.reset();
        document.getElementById('scenarioId').value = '';

        if (scenarioId) {
            const scenario = this.scenarios.find(s => s.id === scenarioId);
            if (scenario) {
                title.textContent = 'Editar Cenário';
                document.getElementById('scenarioId').value = scenario.id;
                document.getElementById('scenarioName').value = scenario.name;
                document.getElementById('scenarioDescription').value = scenario.description || '';
            }
        } else {
            title.textContent = 'Novo Cenário';
        }

        this.openModal('modalScenario');
    },

    updateChapterWordFields() {
        const manual = document.getElementById('chapterWordSource').value === 'manual';
        const chapter = this.chapters.find(c => c.id === document.getElementById('chapterId').value);
        const written = chapter ? Writer.textWords(chapter) : 0;

        document.getElementById('chapterManualGroup').style.display = manual ? 'block' : 'none';
        const hint = document.getElementById('chapterWordHint');
        hint.style.display = manual ? 'none' : 'block';
        hint.textContent = written > 0
            ? `${written.toLocaleString('pt-BR')} palavras na tela de Escrita.`
            : 'Sem texto na Escrita ainda: este capítulo conta 0 palavras.';
    },

    // ---------- Atalho do botão + ----------
    openQuickMenu(bookId = null) {
        this.quickBookId = bookId;
        this.openModal('modalQuick');
        lucide.createIcons();
    },

    openQuick(kind) {
        // capítulo não se aplica a livro lançado
        const books = this.books
            .filter(book => kind !== 'Chapter' || !book.isLaunched)
            .sort((a, b) => a.title.localeCompare(b.title, 'pt-BR', { sensitivity: 'base' }));
        if (books.length === 0) {
            this.showToast(kind === 'Chapter' ? 'Crie um livro não lançado primeiro.' : 'Crie um livro primeiro.', 'error');
            return;
        }

        this.closeAllModals();
        this[`open${kind}Modal`]();
        this.quickMode = true;

        const select = document.getElementById(`quick${kind}Book`);
        select.innerHTML = books.map(book => `<option value="${book.id}">${this.escapeHtml(book.title)}</option>`).join('');
        if (books.some(book => book.id === this.quickBookId)) select.value = this.quickBookId;
        this.setQuickFields(`modal${kind}`, true);
        if (kind === 'Chapter') this.suggestChapterNumber();
    },

    // mostra o campo de livro e, no capítulo, esconde status e palavras
    setQuickFields(modalId, quick) {
        const modal = document.getElementById(modalId);
        modal.querySelector('.quick-book').style.display = quick ? 'block' : 'none';
        if (modalId !== 'modalChapter') return;
        ['chapterStatus', 'chapterWordSource'].forEach(id => {
            document.getElementById(id).closest('.form-group').style.display = quick ? 'none' : 'block';
        });
        if (quick) document.getElementById('chapterManualGroup').style.display = 'none';
    },

    suggestChapterNumber() {
        const bookId = document.getElementById('quickChapterBook').value;
        const count = this.allChapters.filter(c => c.bookId === bookId && (!c.type || c.type === 'chapter')).length;
        document.getElementById('chapterNumber').value = count + 1;
    },

    async saveQuick(kind, data) {
        const labels = { Chapter: 'Capítulo registrado!', Expense: 'Gasto registrado!', Royalty: 'Royalty registrado!' };
        data.bookId = document.getElementById(`quick${kind}Book`).value;

        try {
            const created = await Storage[`create${kind}`](data);
            if (kind === 'Chapter') this.allChapters.push(created);
            this.quickMode = false;
            this.closeAllModals();
            this.showToast(labels[kind], 'success');

            // se o livro está aberto, atualiza a tela dele
            const viewingBook = document.getElementById('bookRecordsList').offsetParent
                || document.querySelector('.tab-content.active')?.offsetParent;
            if (viewingBook && data.bookId === this.currentBookId) {
                const tab = document.querySelector('.tab-btn.active')?.dataset.tab;
                await this.openBookDetails(data.bookId);
                document.querySelector(`.tab-btn[data-tab="${tab}"]`)?.click();
            }
        } catch (error) {
            this.showToast('Erro ao salvar. Tente de novo.', 'error');
        }
    },

    openChapterModal(chapterId = null) {
        this.quickMode = false;
        this.setQuickFields('modalChapter', false);
        const form = document.getElementById('formChapter');
        const title = document.getElementById('modalChapterTitle');
        const numberRow = document.getElementById('chapterNumberRow');
        const typeSelect = document.getElementById('chapterType');

        form.reset();
        document.getElementById('chapterId').value = '';
        
        // Setup type change handler
        typeSelect.onchange = () => {
            const isChapter = typeSelect.value === 'chapter';
            numberRow.querySelector('div:first-child').style.display = isChapter ? 'block' : 'none';
        };

        if (chapterId) {
            const chapter = this.chapters.find(c => c.id === chapterId);
            if (chapter) {
                title.textContent = 'Editar Capítulo';
                document.getElementById('chapterId').value = chapter.id;
                document.getElementById('chapterType').value = chapter.type || 'chapter';
                document.getElementById('chapterNumber').value = chapter.number || '';
                document.getElementById('chapterTitle').value = chapter.title || '';
                document.getElementById('chapterStatus').value = chapter.status;
                document.getElementById('chapterWordSource').value = chapter.wordSource || 'text';
                document.getElementById('chapterManualWords').value = chapter.manualWords ?? '';
                
                // Show/hide number based on type
                const isChapter = (chapter.type || 'chapter') === 'chapter';
                numberRow.querySelector('div:first-child').style.display = isChapter ? 'block' : 'none';
            }
        } else {
            title.textContent = 'Novo Capítulo';
            document.getElementById('chapterType').value = 'chapter';
            // Count existing chapters of type 'chapter' to suggest next number
            const chapterCount = this.chapters.filter(c => !c.type || c.type === 'chapter').length;
            document.getElementById('chapterNumber').value = chapterCount + 1;
            document.getElementById('chapterStatus').value = 'not_written';
            numberRow.querySelector('div:first-child').style.display = 'block';
        }

        this.updateChapterWordFields();
        this.openModal('modalChapter');
        lucide.createIcons();
    },

    editCharacter(id) { this.openCharacterModal(id); },
    
    toggleCharacterExpand(id) {
        const card = document.querySelector(`.character-card[data-id="${id}"]`);
        if (card) {
            const traits = card.querySelector('.character-traits');
            const expandBtn = card.querySelector('.btn-expand');
            traits.classList.toggle('collapsed');
            
            // Rotate the chevron icon
            if (traits.classList.contains('collapsed')) {
                expandBtn.style.transform = 'rotate(0deg)';
            } else {
                expandBtn.style.transform = 'rotate(180deg)';
            }
        }
    },

    editScenario(id) { this.openScenarioModal(id); },
    editChapter(id) { this.openChapterModal(id); },
    editRoyalty(id) { this.openRoyaltyModal(id); },
    editExpense(id) { this.openExpenseModal(id); },

    openExpenseModal(expenseId = null) {
        this.quickMode = false;
        this.setQuickFields('modalExpense', false);
        const form = document.getElementById('formExpense');
        const title = document.getElementById('modalExpenseTitle');
        const monthGroup = document.getElementById('expenseMonthGroup');
        const typeSelect = document.getElementById('expenseType');

        form.reset();
        document.getElementById('expenseId').value = '';
        document.getElementById('expenseType').value = '';
        document.getElementById('expensePaidPercent').value = '0';
        document.getElementById('expenseMonth').value = '';
        monthGroup.style.display = 'none';

        // Setup type change listener for showing/hiding month field
        if (!typeSelect.hasAttribute('data-expense-listener')) {
            typeSelect.setAttribute('data-expense-listener', 'true');
            typeSelect.addEventListener('change', () => {
                const monthGroup = document.getElementById('expenseMonthGroup');
                monthGroup.style.display = (typeSelect.value === 'Divulgação' || typeSelect.value === 'Publicidade') ? 'block' : 'none';
            });
        }

        if (expenseId) {
            const expense = this.expenses.find(e => e.id === expenseId);
            if (expense) {
                title.textContent = 'Editar Gasto';
                document.getElementById('expenseId').value = expense.id;
                document.getElementById('expenseType').value = expense.type || '';
                document.getElementById('expenseItem').value = expense.item || '';
                document.getElementById('expenseProfessional').value = expense.professional || '';
                document.getElementById('expenseValue').value = expense.value || '';
                document.getElementById('expensePaidPercent').value = expense.paidPercent || '0';
                document.getElementById('expenseMonth').value = expense.month || '';
                monthGroup.style.display = (expense.type === 'Divulgação' || expense.type === 'Publicidade') ? 'block' : 'none';
            }
        } else {
            title.textContent = 'Novo Gasto';
        }

        this.openModal('modalExpense');
        lucide.createIcons();
    },

    openRoyaltyModal(royaltyId = null) {
        this.quickMode = false;
        this.setQuickFields('modalRoyalty', false);
        const form = document.getElementById('formRoyalty');
        const title = document.getElementById('modalRoyaltyTitle');

        form.reset();
        document.getElementById('royaltyId').value = '';
        document.getElementById('royaltyDate').value = Storage.getDateString();

        if (royaltyId) {
            const royalty = this.royalties.find(r => r.id === royaltyId);
            if (royalty) {
                title.textContent = 'Editar Royalty';
                document.getElementById('royaltyId').value = royalty.id;
                document.getElementById('royaltyDate').value = royalty.date;
                document.getElementById('royaltyKenps').value = royalty.kenps || '';
                document.getElementById('royaltyOrders').value = royalty.orders || '';
                document.getElementById('royaltyValue').value = royalty.value || '';
            }
        } else {
            title.textContent = 'Novo Registro de Royalty';
        }

        this.openModal('modalRoyalty');
        lucide.createIcons();
    },

    updateBookSelect() {
        const select = document.getElementById('recordBook');
        const currentValue = select.value;

        // Filter out launched books - they shouldn't have word records
        const availableBooks = this.books.filter(book => !book.isLaunched);

        select.innerHTML = '<option value="">Selecione um livro</option>' +
            availableBooks.map(book => `<option value="${book.id}">${this.escapeHtml(book.title)}</option>`).join('');

        if (currentValue) select.value = currentValue;
    },

    // ========================================
    // DELETE CONFIRMATIONS
    // ========================================

    confirmDeleteBook() {
        this.currentDeleteTarget = { type: 'book', id: this.currentBookId };
        document.getElementById('confirmMessage').textContent = 
            `Tem certeza que deseja excluir "${this.currentBook?.title}"? Todos os dados serão perdidos.`;
        this.openModal('modalConfirm');
    },

    deleteRecord(recordId) {
        this.currentDeleteTarget = { type: 'record', id: recordId };
        document.getElementById('confirmMessage').textContent = 'Tem certeza que deseja excluir este registro?';
        this.openModal('modalConfirm');
    },

    deleteCharacter(characterId) {
        this.currentDeleteTarget = { type: 'character', id: characterId };
        document.getElementById('confirmMessage').textContent = 'Tem certeza que deseja excluir este personagem?';
        this.openModal('modalConfirm');
    },

    deleteScenario(scenarioId) {
        this.currentDeleteTarget = { type: 'scenario', id: scenarioId };
        document.getElementById('confirmMessage').textContent = 'Tem certeza que deseja excluir este cenário?';
        this.openModal('modalConfirm');
    },

    deleteChapter(chapterId) {
        this.currentDeleteTarget = { type: 'chapter', id: chapterId };
        document.getElementById('confirmMessage').textContent = 'Tem certeza que deseja excluir este capítulo?';
        this.openModal('modalConfirm');
    },

    deleteRoyalty(royaltyId) {
        this.currentDeleteTarget = { type: 'royalty', id: royaltyId };
        document.getElementById('confirmMessage').textContent = 'Tem certeza que deseja excluir este registro de royalty?';
        this.openModal('modalConfirm');
    },

    deleteExpense(expenseId) {
        this.currentDeleteTarget = { type: 'expense', id: expenseId };
        document.getElementById('confirmMessage').textContent = 'Tem certeza que deseja excluir este gasto?';
        this.openModal('modalConfirm');
    },

    async executeDelete() {
        if (!this.currentDeleteTarget) return;

        try {
            const { type, id } = this.currentDeleteTarget;

            if (type === 'book') {
                await Storage.deleteBook(id);
                this.showToast('Livro excluído com sucesso!', 'success');
                this.navigateTo('books');
                await this.loadData();
            } else if (type === 'record') {
                await Storage.deleteRecord(id);
                this.showToast('Registro excluído!', 'success');
                await this.loadData();
                if (this.currentBookId) this.openBookDetails(this.currentBookId);
            } else if (type === 'character') {
                await Storage.deleteCharacter(id);
                this.characters = this.characters.filter(c => c.id !== id);
                this.renderCharacters();
                this.showToast('Personagem excluído!', 'success');
            } else if (type === 'scenario') {
                await Storage.deleteScenario(id);
                this.scenarios = this.scenarios.filter(s => s.id !== id);
                this.renderScenarios();
                this.showToast('Cenário excluído!', 'success');
            } else if (type === 'chapter') {
                Writer.cancel(id);
                await Storage.deleteChapter(id);
                this.chapters = this.chapters.filter(c => c.id !== id);
                this.renderChapters();
                this.showToast('Capítulo excluído!', 'success');
            } else if (type === 'royalty') {
                await Storage.deleteRoyalty(id);
                this.royalties = this.royalties.filter(r => r.id !== id);
                this.renderRoyalties();
                this.showToast('Royalty excluído!', 'success');
            } else if (type === 'expense') {
                await Storage.deleteExpense(id);
                this.expenses = this.expenses.filter(e => e.id !== id);
                this.renderExpenses();
                this.showToast('Gasto excluído!', 'success');
            }

        } catch (error) {
            this.showToast('Erro ao excluir. Tente novamente.', 'error');
        }

        this.closeAllModals();
        this.currentDeleteTarget = null;
    },

    // ========================================
    // FORMS
    // ========================================

    setupForms() {
        document.getElementById('formBook').addEventListener('submit', async (e) => {
            e.preventDefault();
            await this.saveBook();
        });

        document.getElementById('formRecord').addEventListener('submit', async (e) => {
            e.preventDefault();
            await this.saveRecord();
        });

        document.getElementById('formCharacter').addEventListener('submit', async (e) => {
            e.preventDefault();
            await this.saveCharacter();
        });

        document.getElementById('formSummary').addEventListener('submit', async (e) => {
            e.preventDefault();
            await this.saveSummary();
        });

        document.getElementById('formScenario').addEventListener('submit', async (e) => {
            e.preventDefault();
            await this.saveScenario();
        });

        document.getElementById('formChapter').addEventListener('submit', async (e) => {
            e.preventDefault();
            await this.saveChapter();
        });

        document.getElementById('formRoyalty').addEventListener('submit', async (e) => {
            e.preventDefault();
            await this.saveRoyalty();
        });

        document.getElementById('formExpense').addEventListener('submit', async (e) => {
            e.preventDefault();
            await this.saveExpense();
        });
    },

    async saveBook() {
        const bookId = document.getElementById('bookId').value;
        const bookData = {
            title: document.getElementById('bookTitle').value.trim(),
            author: document.getElementById('bookAuthor').value.trim(),
            color: document.getElementById('bookColor').value,
            emoji: document.getElementById('bookEmoji').value || '📖',
            isLaunched: document.getElementById('bookLaunched').checked
        };

        if (this.pendingCover !== undefined) bookData.cover = this.pendingCover;

        try {
            if (bookId) {
                await Storage.updateBook(bookId, bookData);
                this.showToast('Livro atualizado!', 'success');
            } else {
                await Storage.createBook(bookData);
                this.showToast('Livro criado!', 'success');
            }

            this.closeAllModals();
            await this.loadData();
            if (bookId && document.getElementById('bookDetailsPage').classList.contains('active')) {
                this.openBookDetails(bookId);
            }
        } catch (error) {
            this.showToast('Erro ao salvar livro.', 'error');
        }
    },

    async saveRecord() {
        const recordId = document.getElementById('recordId').value;
        const recordData = {
            bookId: document.getElementById('recordBook').value,
            date: document.getElementById('recordDate').value,
            words: parseInt(document.getElementById('recordWords').value),
            chapterId: document.getElementById('recordChapter').value || null,
            notes: document.getElementById('recordNotes').value.trim()
        };

        if (!recordData.bookId) {
            this.showToast('Selecione um livro', 'error');
            return;
        }

        try {
            if (recordId) {
                await Storage.updateRecord(recordId, recordData);
                this.showToast('Registro atualizado!', 'success');
            } else {
                await Storage.createRecord(recordData);
                this.showToast('Registro salvo!', 'success');
            }
            // o status pertence ao capítulo
            const chapter = this.recordChapters.find(c => c.id === recordData.chapterId);
            const status = document.getElementById('recordStatus')?.value;
            if (chapter && status && chapter.status !== status) {
                await Storage.updateChapter(chapter.id, { status });
            }
            this.closeAllModals();
            await this.loadData();
            if (this.currentBookId === recordData.bookId) this.openBookDetails(this.currentBookId);
        } catch (error) {
            this.showToast('Erro ao salvar registro.', 'error');
        }
    },

    async saveCharacter() {
        const characterId = document.getElementById('characterId').value;
        const characterData = {
            bookId: this.currentBookId,
            name: document.getElementById('characterName').value.trim(),
            type: document.getElementById('characterType').value,
            age: document.getElementById('characterAge').value.trim(),
            gender: document.getElementById('characterGender').value,
            profession: document.getElementById('characterProfession').value.trim(),
            avatarName: document.getElementById('characterAvatarName').value.trim(),
            emoji: document.getElementById('characterEmoji').value || '👤',
            appearance: document.getElementById('characterAppearance').value.trim(),
            personality: document.getElementById('characterPersonality').value.trim(),
            qualities: document.getElementById('characterQualities').value.trim(),
            flaws: document.getElementById('characterFlaws').value.trim()
        };

        // só mexe na foto se ela foi trocada ou removida
        if (this.pendingPhoto !== undefined) Object.assign(characterData, this.pendingPhoto);

        try {
            if (characterId) {
                await Storage.updateCharacter(characterId, characterData);
                const index = this.characters.findIndex(c => c.id === characterId);
                if (index !== -1) this.characters[index] = { ...this.characters[index], ...characterData };
                this.showToast('Personagem atualizado!', 'success');
            } else {
                const newChar = await Storage.createCharacter(characterData);
                this.characters.push(newChar);
                this.showToast('Personagem criado!', 'success');
            }

            this.renderCharacters();
            this.closeAllModals();
        } catch (error) {
            this.showToast('Erro ao salvar personagem.', 'error');
        }
    },

    async saveSummary() {
        const summary = document.getElementById('summaryText').value.trim();

        try {
            await Storage.updateBook(this.currentBookId, { summary });
            this.currentBook.summary = summary;
            
            const bookIndex = this.books.findIndex(b => b.id === this.currentBookId);
            if (bookIndex !== -1) this.books[bookIndex].summary = summary;

            this.renderSummary();
            this.closeAllModals();
            this.showToast('Resumo salvo!', 'success');
        } catch (error) {
            this.showToast('Erro ao salvar resumo.', 'error');
        }
    },

    async saveScenario() {
        const scenarioId = document.getElementById('scenarioId').value;
        const scenarioData = {
            bookId: this.currentBookId,
            name: document.getElementById('scenarioName').value.trim(),
            description: document.getElementById('scenarioDescription').value.trim()
        };

        try {
            if (scenarioId) {
                await Storage.updateScenario(scenarioId, scenarioData);
                const index = this.scenarios.findIndex(s => s.id === scenarioId);
                if (index !== -1) this.scenarios[index] = { id: scenarioId, ...scenarioData };
                this.showToast('Cenário atualizado!', 'success');
            } else {
                const newScenario = await Storage.createScenario(scenarioData);
                this.scenarios.push(newScenario);
                this.showToast('Cenário criado!', 'success');
            }

            this.renderScenarios();
            this.closeAllModals();
        } catch (error) {
            this.showToast('Erro ao salvar cenário.', 'error');
        }
    },

    async saveChapter() {
        const chapterId = document.getElementById('chapterId').value;
        const chapterType = document.getElementById('chapterType').value;
        const chapterData = {
            bookId: this.currentBookId,
            type: chapterType,
            number: chapterType === 'chapter' ? parseInt(document.getElementById('chapterNumber').value) || null : null,
            title: document.getElementById('chapterTitle').value.trim(),
            status: document.getElementById('chapterStatus').value,
            wordSource: document.getElementById('chapterWordSource').value,
            manualWords: parseInt(document.getElementById('chapterManualWords').value, 10) || 0
        };

        const before = this.chapters.find(c => c.id === chapterId);
        const wordsBefore = before ? this.getChapterWords(before).words : 0;
        const wordsAfter = this.getChapterWords({ ...before, ...chapterData, id: chapterId }).words;
        if (!this.quickMode && wordsBefore !== wordsAfter) chapterData.wordsUpdatedAt = Date.now();

        if (this.quickMode) return this.saveQuick('Chapter', chapterData);

        try {
            if (chapterId) {
                await Storage.updateChapter(chapterId, chapterData);
                const index = this.chapters.findIndex(c => c.id === chapterId);
                if (index !== -1) Object.assign(this.chapters[index], chapterData);
                this.showToast('Capítulo atualizado!', 'success');
            } else {
                const newChapter = await Storage.createChapter(chapterData);
                this.chapters.push(newChapter);
                // Sort: prologue first, then chapters by number, then epilogue, then extras
                this.chapters.sort((a, b) => {
                    const order = { prologue: 0, chapter: 1, epilogue: 2, extra: 3 };
                    const typeA = order[a.type || 'chapter'];
                    const typeB = order[b.type || 'chapter'];
                    if (typeA !== typeB) return typeA - typeB;
                    return (a.number || 0) - (b.number || 0);
                });
                this.showToast('Capítulo criado!', 'success');
            }

            this.renderChapters();
            this.closeAllModals();
            
            // Update written chapters count
            const writtenChapters = this.chapters.filter(c => c.status === 'written' || c.status === 'revised').length;
            document.getElementById('bookWrittenChapters').textContent = writtenChapters;
        } catch (error) {
            this.showToast('Erro ao salvar capítulo.', 'error');
        }
    },

    async saveRoyalty() {
        const royaltyId = document.getElementById('royaltyId').value;
        const royaltyData = {
            bookId: this.currentBookId,
            date: document.getElementById('royaltyDate').value,
            kenps: parseInt(document.getElementById('royaltyKenps').value) || 0,
            orders: parseInt(document.getElementById('royaltyOrders').value) || 0,
            value: parseFloat(document.getElementById('royaltyValue').value) || 0
        };

        if (this.quickMode) return this.saveQuick('Royalty', royaltyData);

        try {
            if (royaltyId) {
                await Storage.updateRoyalty(royaltyId, royaltyData);
                const index = this.royalties.findIndex(r => r.id === royaltyId);
                if (index !== -1) this.royalties[index] = { id: royaltyId, ...royaltyData };
                this.showToast('Royalty atualizado!', 'success');
            } else {
                const newRoyalty = await Storage.createRoyalty(royaltyData);
                this.royalties.push(newRoyalty);
                // Sort by date descending
                this.royalties.sort((a, b) => new Date(b.date) - new Date(a.date));
                this.showToast('Royalty registrado!', 'success');
            }

            this.renderRoyalties();
            this.closeAllModals();
        } catch (error) {
            this.showToast('Erro ao salvar royalty.', 'error');
        }
    },

    async saveExpense() {
        const expenseId = document.getElementById('expenseId').value;
        const expenseType = document.getElementById('expenseType').value;
        const expenseData = {
            bookId: this.currentBookId,
            type: expenseType,
            item: document.getElementById('expenseItem').value.trim(),
            professional: document.getElementById('expenseProfessional').value.trim(),
            value: parseFloat(document.getElementById('expenseValue').value) || 0,
            paidPercent: parseInt(document.getElementById('expensePaidPercent').value) || 0
        };

        // Add month field for Divulgação and Publicidade
        if (expenseType === 'Divulgação' || expenseType === 'Publicidade') {
            expenseData.month = document.getElementById('expenseMonth').value || '';
        }

        if (this.quickMode) return this.saveQuick('Expense', expenseData);

        try {
            if (expenseId) {
                await Storage.updateExpense(expenseId, expenseData);
                const index = this.expenses.findIndex(e => e.id === expenseId);
                if (index !== -1) this.expenses[index] = { id: expenseId, ...expenseData };
                this.showToast('Gasto atualizado!', 'success');
            } else {
                const newExpense = await Storage.createExpense(expenseData);
                this.expenses.unshift(newExpense);
                this.showToast('Gasto registrado!', 'success');
            }

            this.renderExpenses();
            this.closeAllModals();
        } catch (error) {
            this.showToast('Erro ao salvar gasto.', 'error');
        }
    },

    // ========================================
    // COMPARISON PAGE
    // ========================================

    comparisonChart: null,

    async loadComparisonData() {
        // Get launched books with royalties
        const launchedBooks = this.books.filter(b => b.isLaunched);
        
        if (launchedBooks.length === 0) {
            document.getElementById('comparisonSummary').innerHTML = `
                <div class="empty-state">
                    <i data-lucide="bar-chart-3" class="empty-icon"></i>
                    <p>Nenhum livro lançado com royalties registrados.</p>
                </div>
            `;
            if (this.comparisonChart) {
                this.comparisonChart.destroy();
                this.comparisonChart = null;
            }
            lucide.createIcons();
            return;
        }

        // Load royalties for all launched books
        const booksWithRoyalties = await Promise.all(
            launchedBooks.map(async (book) => {
                const royalties = await Storage.getRoyaltiesByBook(book.id);
                return { ...book, royalties };
            })
        );

        this.renderComparisonSummary(booksWithRoyalties);
        this.updateComparisonChart(booksWithRoyalties);

        // Setup filter listeners
        document.getElementById('comparisonType').onchange = () => this.updateComparisonChart(booksWithRoyalties);
        document.getElementById('comparisonPeriod').onchange = () => this.updateComparisonChart(booksWithRoyalties);
    },

    renderComparisonSummary(booksWithRoyalties) {
        const container = document.getElementById('comparisonSummary');

        if (booksWithRoyalties.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <i data-lucide="bar-chart-3" class="empty-icon"></i>
                    <p>Nenhum livro lançado com royalties registrados.</p>
                </div>
            `;
            return;
        }

        container.innerHTML = booksWithRoyalties.map(book => {
            const totalKenps = book.royalties.reduce((sum, r) => sum + (r.kenps || 0), 0);
            const totalOrders = book.royalties.reduce((sum, r) => sum + (r.orders || 0), 0);
            const totalValue = book.royalties.reduce((sum, r) => sum + (r.value || 0), 0);

            return `
                <div class="comparison-book-card">
                    <div class="book-header">
                        ${book.cover
                            ? `<img class="mini-cover" src="${book.cover}" alt="">`
                            : `<div class="book-emoji" style="background: ${book.color}20;">${book.emoji || '📖'}</div>`}
                        <div class="book-info">
                            <h3>${this.escapeHtml(book.title)}</h3>
                            <p>${book.royalties.length} registros</p>
                        </div>
                    </div>
                    <div class="book-stats">
                        <div class="stat">
                            <span class="value">${totalKenps.toLocaleString('pt-BR')}</span>
                            <span class="label">KENPs</span>
                        </div>
                        <div class="stat">
                            <span class="value">${totalOrders}</span>
                            <span class="label">Pedidos</span>
                        </div>
                        <div class="stat">
                            <span class="value">R$ ${totalValue.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                            <span class="label">Total</span>
                        </div>
                    </div>
                </div>
            `;
        }).join('');
    },

    updateComparisonChart(booksWithRoyalties) {
        const type = document.getElementById('comparisonType').value;
        const period = document.getElementById('comparisonPeriod').value;

        // Filter by period
        const now = new Date();
        const filterDate = (dateStr) => {
            const d = new Date(dateStr + 'T00:00:00');
            if (period === 'all') return true;
            if (period === 'month') return d >= new Date(now.getFullYear(), now.getMonth() - 1, now.getDate());
            if (period === '3months') return d >= new Date(now.getFullYear(), now.getMonth() - 3, now.getDate());
            if (period === '6months') return d >= new Date(now.getFullYear(), now.getMonth() - 6, now.getDate());
            if (period === 'year') return d >= new Date(now.getFullYear() - 1, now.getMonth(), now.getDate());
            return true;
        };

        // Get all months in the period (using date string directly)
        const allDates = new Set();
        booksWithRoyalties.forEach(book => {
            book.royalties.filter(r => filterDate(r.date)).forEach(r => {
                // Extract year-month from date string (YYYY-MM-DD)
                const [year, month] = r.date.split('-');
                allDates.add(`${year}-${month}`);
            });
        });

        const months = Array.from(allDates).sort();
        const labels = months.map(m => {
            const [year, month] = m.split('-');
            return new Date(parseInt(year), parseInt(month) - 1).toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' });
        });

        // Prepare datasets - use book colors
        const datasets = booksWithRoyalties.map((book) => {
            const data = months.map(month => {
                const monthRoyalties = book.royalties.filter(r => r.date.startsWith(month));
                
                if (type === 'kenps') return monthRoyalties.reduce((sum, r) => sum + (r.kenps || 0), 0);
                if (type === 'orders') return monthRoyalties.reduce((sum, r) => sum + (r.orders || 0), 0);
                if (type === 'value') return monthRoyalties.reduce((sum, r) => sum + (r.value || 0), 0);
                return 0;
            });

            const bookColor = book.color || '#5b9cf0';

            return {
                label: book.title,
                data,
                backgroundColor: bookColor + 'CC',
                borderColor: bookColor,
                borderWidth: 2
            };
        });

        const ctx = document.getElementById('comparisonChart').getContext('2d');

        if (this.comparisonChart) {
            this.comparisonChart.destroy();
        }

        const typeLabels = { kenps: 'KENPs lidas', orders: 'Pedidos', value: 'Valor (R$)' };
        document.getElementById('comparisonTitle').textContent = `${typeLabels[type]} por mês`;

        this.comparisonChart = new Chart(ctx, {
            type: 'bar',
            data: { labels, datasets },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        position: 'bottom',
                        labels: { color: '#7f97bd', usePointStyle: true, pointStyle: 'circle', boxWidth: 8, padding: 14 }
                    }
                },
                datasets: { bar: { borderRadius: 8, maxBarThickness: 22 } },
                scales: {
                    x: {
                        ticks: { color: '#7f97bd' },
                        grid: { color: 'rgba(110, 160, 220, 0.14)' }
                    },
                    y: {
                        beginAtZero: true,
                        ticks: { color: '#7f97bd' },
                        grid: { color: 'rgba(110, 160, 220, 0.14)' }
                    }
                }
            }
        });
    },

    // ========================================
    // UTILITIES
    // ========================================

    showToast(message, type = 'info') {
        const container = document.getElementById('toastContainer');
        const icons = { success: 'sparkles', error: 'circle-alert', info: 'info' };

        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.innerHTML = `
            <span class="toast-icon"><i data-lucide="${icons[type]}"></i></span>
            <span class="toast-message">${message}</span>
            <button class="toast-close" onclick="this.parentElement.remove()">×</button>
        `;

        container.appendChild(toast);
        lucide.createIcons();
        setTimeout(() => toast.remove(), 4000);
    },

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    },

    getCharacterTypeLabel(type) {
        const labels = {
            'principal': 'Principal',
            'secundario': 'Secundário',
            'animal': 'Animal',
            'figurante': 'Figurante'
        };
        return labels[type] || 'Principal';
    },

    darkenColor(color) {
        const hex = color.replace('#', '');
        const r = Math.max(0, parseInt(hex.substr(0, 2), 16) - 40);
        const g = Math.max(0, parseInt(hex.substr(2, 2), 16) - 40);
        const b = Math.max(0, parseInt(hex.substr(4, 2), 16) - 40);
        return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
    }
};

document.addEventListener('DOMContentLoaded', () => App.init());
