// ========================================
// IDEIAS (bloco de notas)
// ========================================
const Notes = {
    items: [],
    filter: 'all',

    init() {
        document.getElementById('btnNewNote').addEventListener('click', () => this.open());
        document.getElementById('btnNewBookNote').addEventListener('click', () => this.open(null, App.currentBookId));
        document.getElementById('btnQuickNote').addEventListener('click', () => {
            const onBook = document.getElementById('bookDetailsPage').classList.contains('active');
            App.closeAllModals();
            this.open(null, onBook ? App.currentBookId : '');
        });
        document.getElementById('formNote').addEventListener('submit', e => {
            e.preventDefault();
            this.save();
        });
        document.getElementById('btnNoteDelete').addEventListener('click', () => this.remove());

        ['notesList', 'bookNotesList'].forEach(id =>
            document.getElementById(id).addEventListener('click', e => {
                const card = e.target.closest('.note-card');
                if (card) this.open(card.dataset.id);
            }));
        document.getElementById('notesFilters').addEventListener('click', e => {
            const chip = e.target.closest('button');
            if (!chip) return;
            this.filter = chip.dataset.filter;
            this.render();
        });
    },

    async load() {
        try {
            this.items = await Storage.getNotes();
        } catch (error) {
            console.error('Erro ao buscar ideias:', error);
            this.items = [];
        }
        this.render();
    },

    escape(text) {
        const div = document.createElement('div');
        div.textContent = text || '';
        return div.innerHTML.replace(/"/g, '&quot;');
    },

    bookName(bookId) {
        return App.books.find(b => b.id === bookId)?.title || '';
    },

    card(note) {
        const book = this.bookName(note.bookId);
        const date = new Date(note.updatedOn).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
        return `<button type="button" class="note-card${book ? ' of-book' : ''}" data-id="${note.id}">
            ${note.title ? `<strong>${this.escape(note.title)}</strong>` : ''}
            <span class="note-text">${this.escape(note.text)}</span>
            <span class="note-foot"><span class="note-tag">${this.escape(book || 'Ideia nova')}</span><time>${date}</time></span>
        </button>`;
    },

    empty(message) {
        return `<div class="empty-state"><p>${message}</p></div>`;
    },

    render() {
        const withNotes = App.books.filter(b => this.items.some(n => n.bookId === b.id));
        const filters = [['all', 'Todas'], ['new', 'Ideias novas'], ...withNotes.map(b => [b.id, b.title])];
        if (!filters.some(([id]) => id === this.filter)) this.filter = 'all';

        document.getElementById('notesFilters').innerHTML = filters.map(([id, label]) =>
            `<button type="button" class="note-chip${id === this.filter ? ' active' : ''}" data-filter="${id}">${this.escape(label)}</button>`).join('');

        const list = this.items.filter(n => this.filter === 'all'
            || (this.filter === 'new' ? !this.bookName(n.bookId) : n.bookId === this.filter));
        document.getElementById('notesList').innerHTML = list.length
            ? list.map(n => this.card(n)).join('')
            : this.empty('Nenhuma ideia por aqui ainda.');
        this.renderBook();
    },

    renderBook() {
        const list = this.items.filter(n => n.bookId === App.currentBookId);
        document.getElementById('bookNotesList').innerHTML = list.length
            ? list.map(n => this.card(n)).join('')
            : this.empty('Nenhuma anotação deste livro.');
    },

    open(noteId = null, bookId = '') {
        const note = this.items.find(n => n.id === noteId);
        document.getElementById('modalNoteTitle').textContent = note ? 'Editar anotação' : 'Nova ideia';
        document.getElementById('noteId').value = note?.id || '';
        document.getElementById('noteTitle').value = note?.title || '';
        document.getElementById('noteText').value = note?.text || '';
        const select = document.getElementById('noteBook');
        select.innerHTML = '<option value="">Ideia nova (sem livro)</option>' +
            App.books.map(b => `<option value="${b.id}">${this.escape(b.title)}</option>`).join('');
        select.value = (note ? note.bookId : bookId) || '';
        document.getElementById('btnNoteDelete').style.display = note ? '' : 'none';
        App.openModal('modalNote');
        if (!note) document.getElementById('noteText').focus();
    },

    async save() {
        const id = document.getElementById('noteId').value;
        const data = {
            title: document.getElementById('noteTitle').value.trim(),
            text: document.getElementById('noteText').value.trim(),
            bookId: document.getElementById('noteBook').value,
            updatedOn: Date.now()
        };
        if (!data.text) return App.showToast('Escreva a sua ideia.', 'info');

        try {
            if (id) {
                await Storage.updateNote(id, data);
                this.items = this.items.map(n => n.id === id ? { ...n, ...data } : n);
            } else {
                this.items.push(await Storage.createNote(data));
            }
            this.items.sort((a, b) => b.updatedOn - a.updatedOn);
            this.render();
            App.closeAllModals();
            App.showToast('Ideia guardada!', 'success');
        } catch (error) {
            console.error('Erro ao salvar ideia:', error);
            App.showToast('Não consegui salvar a ideia.', 'error');
        }
    },

    async remove() {
        const id = document.getElementById('noteId').value;
        if (!id || !confirm('Excluir esta anotação?')) return;
        try {
            await Storage.deleteNote(id);
            this.items = this.items.filter(n => n.id !== id);
            this.render();
            App.closeAllModals();
        } catch (error) {
            console.error('Erro ao excluir ideia:', error);
            App.showToast('Não consegui excluir.', 'error');
        }
    }
};

document.addEventListener('DOMContentLoaded', () => Notes.init());
