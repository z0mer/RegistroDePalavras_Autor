// ========================================
// AUTH - GOOGLE AUTHENTICATION
// ========================================

const Auth = {
    currentUser: null,

    // Initialize auth state listener
    init() {
        return new Promise((resolve) => {
            auth.onAuthStateChanged((user) => {
                this.currentUser = user;
                
                if (user) {
                    console.log('👤 Usuário logado:', user.displayName);
                    Storage.setUserId(user.uid);
                    this.showApp();
                    this.updateUserInfo(user);
                } else {
                    console.log('👤 Usuário não logado');
                    Storage.setUserId(null);
                    this.showLogin();
                }
                
                resolve(user);
            });
        });
    },

    // Sign in with Google
    // Sempre por popup: o redirect falha em navegadores que bloqueiam
    // armazenamento de terceiros quando o app não está no Firebase Hosting.
    async signInWithGoogle() {
        try {
            const result = await auth.signInWithPopup(googleProvider);
            console.log('✅ Login realizado:', result.user.displayName);
            return result.user;
        } catch (error) {
            console.error('❌ Erro no login:', error);
            const messages = {
                'auth/popup-closed-by-user': 'Login cancelado.',
                'auth/cancelled-popup-request': 'Login cancelado.',
                'auth/popup-blocked': 'O navegador bloqueou a janela de login. Libere pop-ups e tente de novo.',
                'auth/unauthorized-domain': `Autorize o domínio ${window.location.hostname} no Firebase (Authentication > Configurações).`,
                'auth/network-request-failed': 'Sem conexão. Verifique sua internet.',
                'auth/web-storage-unsupported': 'Este navegador está bloqueando o armazenamento. Abra no Safari ou Chrome.',
                'auth/operation-not-supported-in-this-environment': 'Abra o app no Safari ou Chrome para entrar.'
            };
            throw new Error(messages[error.code] || `Erro ao fazer login (${error.code || 'desconhecido'}).`);
        }
    },

    // Sign out
    async signOut() {
        try {
            await auth.signOut();
            console.log('👋 Logout realizado');
        } catch (error) {
            console.error('❌ Erro no logout:', error);
            throw error;
        }
    },

    // Show login screen
    showLogin() {
        document.getElementById('loginScreen').style.display = 'flex';
        document.getElementById('appContainer').style.display = 'none';
    },

    // Show app
    showApp() {
        document.getElementById('loginScreen').style.display = 'none';
        document.getElementById('appContainer').style.display = 'flex';
    },

    // Update user info in UI
    updateUserInfo(user) {
        const userNameEl = document.getElementById('userName');
        const userAvatarEl = document.getElementById('userAvatar');
        const userNameMobileEl = document.getElementById('userNameMobile');
        const userAvatarMobileEl = document.getElementById('userAvatarMobile');
        
        if (userNameEl) {
            userNameEl.textContent = user.displayName?.split(' ')[0] || 'Usuário';
        }
        
        if (userAvatarEl && user.photoURL) {
            userAvatarEl.src = user.photoURL;
            userAvatarEl.style.display = 'block';
        }

        if (userNameMobileEl) {
            userNameMobileEl.textContent = user.displayName?.split(' ')[0] || 'Usuário';
        }
        
        if (userAvatarMobileEl && user.photoURL) {
            userAvatarMobileEl.src = user.photoURL;
            userAvatarMobileEl.style.display = 'block';
        }
    },

    // Get current user
    getUser() {
        return this.currentUser;
    },

    // Check if logged in
    isLoggedIn() {
        return !!this.currentUser;
    }
};

console.log('🔐 Auth module carregado!');
