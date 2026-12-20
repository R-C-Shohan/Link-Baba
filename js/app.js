// ========== APP STATE ==========
let currentRole = null;       // 'user' | 'admin'
let currentFilter = 'all';
let searchQuery = '';
let allLinks = [];
let pendingSuggestions = [];
let currentUser = null;
let currentUserTab = 'links';
let userViewMode = 'all';     // 'all' | 'private' | 'public'

console.log("App.js loaded");

// ========== ROLE SELECTION ==========
window.selectRole = async function(role) {
    console.log("Role selected:", role);

    if (role === 'admin') {
        const email = prompt('Admin email:');
        if (!email) return;

        if (confirm('Send a password reset email to this address instead of logging in?')) {
            try {
                await auth.sendPasswordResetEmail(email);
                alert('✅ Password reset email sent to ' + email + '. Check your inbox and spam folder.');
            } catch (error) {
                alert('Error: ' + error.message);
            }
            return;
        }

        const password = prompt('Admin password:');
        if (!password) return;

        try {
            await auth.signInWithEmailAndPassword(email, password);
            currentUser = auth.currentUser;
        } catch (error) {
            alert('Admin login failed: ' + error.message);
            return;
        }

        currentRole = 'admin';
        hideScreens();
        showAppContainer();
        updateRoleBadge('admin');
        document.getElementById('tabsContainer').style.display = 'none';

        try {
            await loadAdminInterface();
        } catch (error) {
            console.error("Error loading admin interface:", error);
        }
    } else {
        // User mode -> show auth screen
        document.getElementById('roleScreen').classList.add('hide');
        document.getElementById('userAuthScreen').classList.remove('hide');
    }
};

function hideScreens() {
    document.getElementById('roleScreen').classList.add('hide');
    document.getElementById('userAuthScreen').classList.add('hide');
}

function showAppContainer() {
    document.getElementById('appContainer').classList.add('show');
}

function updateRoleBadge(role) {
    const badge = document.getElementById('roleBadge');
    if (!badge) return;
    badge.innerHTML = role === 'admin' ? '👑 Admin' : '👤 User';
    badge.className = `role-badge ${role}`;
    const status = document.getElementById('userStatus');
    if (status) {
        status.textContent = currentUser ? `✉️ ${currentUser.email}` : '👤 Guest';
    }
}

// ========== USER AUTH ==========
window.userLogin = async function() {
    const email = document.getElementById('userEmail').value.trim();
    const password = document.getElementById('userPassword').value;
    if (!email || !password) { alert('Enter email and password'); return; }

    try {
        await auth.signInWithEmailAndPassword(email, password);
        currentUser = auth.currentUser;
        currentRole = 'user';
        hideScreens();
        showAppContainer();
        updateRoleBadge('user');
        document.getElementById('tabsContainer').style.display = 'block';
        await loadUserInterface();
    } catch (error) {
        alert('Login failed: ' + error.message);
    }
};

window.userSignup = async function() {
    const email = document.getElementById('userEmail').value.trim();
    const password = document.getElementById('userPassword').value;
    if (!email || !password) { alert('Enter email and password'); return; }
    if (password.length < 6) { alert('Password must be at least 6 characters'); return; }

    try {
        await auth.createUserWithEmailAndPassword(email, password);
        currentUser = auth.currentUser;
        currentRole = 'user';
        hideScreens();
        showAppContainer();
        updateRoleBadge('user');
        document.getElementById('tabsContainer').style.display = 'block';
        await loadUserInterface();
    } catch (error) {
        alert('Signup failed: ' + error.message);
    }
};

window.forgotPassword = async function() {
    const email = document.getElementById('userEmail').value.trim();
    if (!email) {
        alert('Enter your email address first, then click Forgot password.');
        return;
    }

    try {
        await auth.sendPasswordResetEmail(email);
        alert('✅ Password reset email sent to ' + email + '. Check your inbox (and spam folder).');
    } catch (error) {
        alert('Error: ' + error.message);
    }
};

window.guestBrowse = async function() {
    currentUser = null;
    currentRole = 'user';
    hideScreens();
    showAppContainer();
    updateRoleBadge('user');
    document.getElementById('tabsContainer').style.display = 'block';
    await loadUserInterface();
};

// ========== SWITCH ROLE ==========
window.switchRole = async function() {
    if (!confirm('Switch to different role?')) return;

    if (currentRole === 'admin') {
        await auth.signOut();
    }

    currentUser = null;
    currentRole = null;
    searchQuery = '';
    currentFilter = 'all';
    userViewMode = 'all';

    document.getElementById('appContainer').classList.remove('show');
    document.getElementById('userAuthScreen').classList.add('hide');
    const roleScreen = document.getElementById('roleScreen');
    roleScreen.style.display = 'flex';
    roleScreen.classList.remove('hide');

    const existingBar = document.querySelector('.stats-fixed-bottom');
    if (existingBar) existingBar.remove();
};

// ========== USER INTERFACE ==========
async function loadUserInterface() {
    console.log("Loading user interface...");
    await loadAllLinks();

    currentUserTab = 'links';
    searchQuery = '';
    currentFilter = 'all';
    userViewMode = 'all';

    const tabButtons = document.querySelectorAll('.tab-btn');
    tabButtons.forEach(btn => {
        btn.classList.remove('active');
        if (btn.textContent.includes('All Links')) btn.classList.add('active');
    });

    renderUserLinksView();
    const categories = [...new Set(allLinks.map(link => link.category || 'Uncategorized'))];
    addFixedStatsBar(categories.length, 0);
}

async function loadAllLinks() {
    try {
        const publicSnap = await db.collection('approvedLinks')
            .orderBy('timestamp', 'desc').get();
        const publicLinks = [];
        publicSnap.forEach(doc => {
            publicLinks.push({ id: doc.id, ...doc.data(), isPrivate: false });
        });

        let privateLinks = [];
        if (currentUser) {
            const privSnap = await db.collection('privateLinks')
                .where('ownerId', '==', currentUser.uid)
                .get();
            privSnap.forEach(doc => {
                privateLinks.push({ id: doc.id, ...doc.data(), isPrivate: true });
            });
        }

        allLinks = [...privateLinks, ...publicLinks];
        console.log(`Loaded ${allLinks.length} links (${privateLinks.length} private, ${publicLinks.length} public)`);
    } catch (error) {
        console.error('Error loading links:', error);
    }
}

window.switchUserTab = function(tab, clickedButton) {
    currentUserTab = tab;
    document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
    if (clickedButton) clickedButton.classList.add('active');

    if (tab === 'links') {
        renderUserLinksView();
    } else {
        renderUserSuggestView();
    }

    const categories = [...new Set(allLinks.map(link => link.category || 'Uncategorized'))];
    addFixedStatsBar(categories.length, 0);
};

function getFilteredLinks() {
    let filtered = allLinks;

    if (userViewMode === 'private') {
        filtered = filtered.filter(l => l.isPrivate);
    } else if (userViewMode === 'public') {
        filtered = filtered.filter(l => !l.isPrivate);
    }

    if (currentFilter !== 'all') {
        filtered = filtered.filter(l => l.category === currentFilter);
    }

    if (searchQuery) {
        const q = searchQuery.toLowerCase();
        filtered = filtered.filter(l =>
            (l.title || '').toLowerCase().includes(q) ||
            (l.description && l.description.toLowerCase().includes(q))
        );
    }

    return filtered;
}

function getLinksGridHtml(filteredLinks, highlight = false) {
    if (filteredLinks.length === 0) {
        return `
            <div class="empty-state">
                <div class="empty-state-icon">🔍</div>
                <p>No links found</p>
            </div>
        `;
    }

    return filteredLinks.map(link => `
        <div class="link-card">
            <div class="link-category">
                🏷️ ${escapeHtml(link.category || 'Uncategorized')}
                ${link.isPrivate ? '<span style="background:#fde68a;color:#92400e;padding:1px 6px;border-radius:6px;font-size:9px;margin-left:4px;">PRIVATE</span>' : ''}
            </div>
            <div class="link-title">${highlight ? highlightText(link.title, searchQuery) : escapeHtml(link.title)}</div>
            ${link.description ? `<div class="link-description">${highlight ? highlightText(link.description, searchQuery) : escapeHtml(link.description)}</div>` : ''}
            <div class="link-url">
                <a href="${link.url}" target="_blank">${escapeHtml(link.url.substring(0, 50))}${link.url.length > 50 ? '...' : ''}</a>
            </div>
            <div class="link-meta">
                <span>👤 ${escapeHtml(link.suggestedBy || 'Anonymous')}</span>
                <span>📅 ${formatDate(link.timestamp)}</span>
            </div>
            <div class="admin-actions">
                ${link.isPrivate ? `
                    <button class="admin-btn delete-btn" onclick="window.deletePrivateLink('${link.id}')">🗑️ Delete</button>
                ` : (currentUser ? `
                    <button class="admin-btn edit-btn" onclick="window.savePublicAsPrivate('${link.id}')">🔒 Save Private</button>
                ` : '')}
            </div>
        </div>
    `).join('');
}

function renderUserLinksView() {
    const container = document.getElementById('mainContent');
    if (!container) return;

    const filteredLinks = getFilteredLinks();
    const categories = ['all', ...new Set(allLinks.map(link => link.category || 'Uncategorized'))];
    const canFilterView = !!currentUser;

    const html = `
        <div class="search-section">
            <input type="text" class="search-input" placeholder="🔍 Search links..."
                   oninput="window.searchLinks(this.value)" value="${escapeHtml(searchQuery)}">
        </div>

        ${canFilterView ? `
            <div class="category-filters" style="margin-bottom:12px;">
                <div class="filter-chip ${userViewMode === 'all' ? 'active' : ''}" onclick="window.setViewMode('all')">📌 All</div>
                <div class="filter-chip ${userViewMode === 'public' ? 'active' : ''}" onclick="window.setViewMode('public')">🌐 Public</div>
                <div class="filter-chip ${userViewMode === 'private' ? 'active' : ''}" onclick="window.setViewMode('private')">🔒 Private</div>
            </div>
        ` : ''}

        <div class="category-filters">
            ${categories.map(cat => `
                <div class="filter-chip ${currentFilter === cat ? 'active' : ''}"
                     onclick="window.filterByCategory('${escapeHtml(cat).replace(/'/g, "\\'")}')">
                    ${cat === 'all' ? '📌 All Categories' : escapeHtml(cat)}
                </div>
            `).join('')}
        </div>

        <div class="links-grid">
            ${getLinksGridHtml(filteredLinks, Boolean(searchQuery))}
        </div>
    `;
    container.innerHTML = html;
}

window.setViewMode = function(mode) {
    userViewMode = mode;
    renderUserLinksView();
};

function renderUserSuggestView() {
    const container = document.getElementById('mainContent');
    const isLoggedIn = !!currentUser;

    container.innerHTML = `
        <div class="suggest-form">
            <h3>💡 Add a New Link</h3>
            <p>${isLoggedIn
                ? 'Save a private link for yourself, or submit a public link for admin approval.'
                : 'Login to save private links. As a guest, you can still submit public suggestions.'}</p>

            <div class="form-group">
                <label>🔖 Title *</label>
                <input type="text" id="suggestTitle">
            </div>
            <div class="form-group">
                <label>🔗 URL *</label>
                <input type="url" id="suggestUrl">
            </div>
            <div class="form-group">
                <label>📝 Description</label>
                <textarea id="suggestDescription" rows="3"></textarea>
            </div>
            <div class="form-group">
                <label>🏷️ Category</label>
                <input type="text" id="suggestCategory">
            </div>

            ${isLoggedIn ? `
                <div class="form-group">
                    <label>Visibility</label>
                    <select id="suggestVisibility">
                        <option value="public">🌐 Public (needs admin approval)</option>
                        <option value="private">🔒 Private (only me)</option>
                    </select>
                </div>
            ` : ''}

            <button class="suggest-btn" onclick="window.submitSuggestion()">
                ${isLoggedIn ? '📨 Submit' : '📨 Submit as Public Suggestion'}
            </button>
        </div>
    `;
}

window.submitSuggestion = async function() {
    const title = document.getElementById('suggestTitle').value.trim();
    const url = document.getElementById('suggestUrl').value.trim();
    const description = document.getElementById('suggestDescription').value.trim();
    const category = document.getElementById('suggestCategory').value.trim();

    if (!title || !url) {
        alert('Please fill in both title and URL');
        return;
    }

    // Normalize URL for duplicate check
    const normalizedUrl = url.toLowerCase().replace(/\/+$/, '');
    const alreadyExists = allLinks.some(link =>
        (link.url || '').toLowerCase().replace(/\/+$/, '') === normalizedUrl
    );

    if (alreadyExists) {
        alert('⚠️ This link already exists in your list or in public links.');
        return;
    }

    try {
        if (currentUser) {
            const visibility = document.getElementById('suggestVisibility')?.value || 'public';

            if (visibility === 'private') {
                await db.collection('privateLinks').add({
                    title,
                    url,
                    description,
                    category: category || 'Uncategorized',
                    ownerId: currentUser.uid,
                    suggestedBy: currentUser.email,
                    timestamp: firebase.firestore.FieldValue.serverTimestamp()
                });
                alert('✅ Private link saved!');
            } else {
                await db.collection('suggestions').add({
                    title,
                    url,
                    description,
                    category: category || 'Uncategorized',
                    status: 'pending',
                    suggestedBy: currentUser.email,
                    submittedBy: currentUser.uid,
                    timestamp: firebase.firestore.FieldValue.serverTimestamp()
                });
                alert('✅ Public suggestion submitted! Admin will review it.');
            }
        } else {
            await db.collection('suggestions').add({
                title,
                url,
                description,
                category: category || 'Uncategorized',
                status: 'pending',
                suggestedBy: 'Community Member',
                timestamp: firebase.firestore.FieldValue.serverTimestamp()
            });
            alert('✅ Suggestion submitted! Admin will review it.');
        }

        document.getElementById('suggestTitle').value = '';
        document.getElementById('suggestUrl').value = '';
        document.getElementById('suggestDescription').value = '';
        document.getElementById('suggestCategory').value = '';

        await loadAllLinks();
        window.switchUserTab('links', document.querySelector('.tab-btn:first-child'));
    } catch (error) {
        alert('Error: ' + error.message);
    }
};

window.deletePrivateLink = async function(linkId) {
    if (!confirm('Delete this private link?')) return;
    try {
        await db.collection('privateLinks').doc(linkId).delete();
        alert('✅ Private link deleted!');
        await loadAllLinks();
        renderUserLinksView();
        const categories = [...new Set(allLinks.map(link => link.category || 'Uncategorized'))];
        addFixedStatsBar(categories.length, 0);
    } catch (error) {
        alert('Error: ' + error.message);
    }
};

window.savePublicAsPrivate = async function(linkId) {
    if (!currentUser) {
        alert('Login first to save private links.');
        return;
    }

    const publicLink = allLinks.find(l => l.id === linkId && !l.isPrivate);
    if (!publicLink) return;

    const normalizedUrl = (publicLink.url || '').toLowerCase().replace(/\/+$/, '');
    const alreadyPrivate = allLinks.some(l =>
        l.isPrivate && (l.url || '').toLowerCase().replace(/\/+$/, '') === normalizedUrl
    );

    if (alreadyPrivate) {
        alert('⚠️ You already saved this link privately.');
        return;
    }

    try {
        await db.collection('privateLinks').add({
            title: publicLink.title,
            url: publicLink.url,
            description: publicLink.description || '',
            category: publicLink.category || 'Uncategorized',
            ownerId: currentUser.uid,
            suggestedBy: currentUser.email,
            timestamp: firebase.firestore.FieldValue.serverTimestamp()
        });
        alert('✅ Saved to your private links!');
        await loadAllLinks();
        renderUserLinksView();
        const categories = [...new Set(allLinks.map(link => link.category || 'Uncategorized'))];
        addFixedStatsBar(categories.length, 0);
    } catch (error) {
        alert('Error: ' + error.message);
    }
};

// ========== ADMIN INTERFACE ==========
async function loadAdminInterface() {
    await loadAllLinks();
    await loadPendingSuggestions();
    renderAdminInterface();
}

async function loadPendingSuggestions() {
    try {
        const snapshot = await db.collection('suggestions').get();
        pendingSuggestions = [];
        snapshot.forEach(doc => {
            if (doc.data().status === 'pending') {
                pendingSuggestions.push({ id: doc.id, ...doc.data() });
            }
        });
        console.log(`Found ${pendingSuggestions.length} pending suggestions`);
    } catch (error) {
        pendingSuggestions = [];
    }
}

function renderAdminInterface() {
    const container = document.getElementById('mainContent');
    const categories = [...new Set(allLinks.map(link => link.category || 'Uncategorized'))];

    const html = `
        <div class="action-buttons">
            <button class="action-btn add" onclick="window.openAddLinkModal()">➕ Add New Link</button>
            <button class="action-btn pending" onclick="window.openPendingModal()">
                ⏳ Pending Suggestions
                ${pendingSuggestions.length > 0 ? `<span class="badge">${pendingSuggestions.length}</span>` : ''}
            </button>
        </div>

        <h3 style="margin: 0 0 15px 0;">📖 Manage Existing Links</h3>
        <div class="links-grid">
            ${allLinks.length === 0 ?
                '<div class="empty-state"><div class="empty-state-icon">📭</div><p>No links yet. Click "Add New Link" to get started!</p></div>' :
                allLinks.map(link => `
                    <div class="link-card">
                        <div class="link-category">🏷️ ${escapeHtml(link.category || 'Uncategorized')}</div>
                        <div class="link-title">${escapeHtml(link.title)}</div>
                        ${link.description ? `<div class="link-description">${escapeHtml(link.description)}</div>` : ''}
                        <div class="link-url"><a href="${link.url}" target="_blank">${escapeHtml(link.url.substring(0, 50))}${link.url.length > 50 ? '...' : ''}</a></div>
                        <div class="link-meta"><span>👤 ${escapeHtml(link.suggestedBy || 'Anonymous')}</span><span>📅 ${formatDate(link.timestamp)}</span></div>
                        <div class="admin-actions">
                            <button class="admin-btn edit-btn" onclick="window.editLink('${link.id}')">✏️ Edit</button>
                            <button class="admin-btn delete-btn" onclick="window.deleteLink('${link.id}')">🗑️ Delete</button>
                        </div>
                    </div>
                `).join('')}
        </div>
    `;
    container.innerHTML = html;
    addFixedStatsBar(categories.length, pendingSuggestions.length);
}

// ========== ADD LINK MODAL ==========
window.openAddLinkModal = function() {
    const categories = [...new Set(allLinks.map(link => link.category || 'Uncategorized'))];

    const modalHtml = `
        <div id="addLinkModal" class="modal-overlay">
            <div class="modal-content">
                <div class="modal-header">
                    <h3>➕ Add New Link</h3>
                    <button class="close-btn" onclick="window.closeAddLinkModal()">✕</button>
                </div>
                <div class="form-group">
                    <label>Title *</label>
                    <input type="text" id="modalTitle" placeholder="e.g., Google Docs Tips">
                </div>
                <div class="form-group">
                    <label>URL *</label>
                    <input type="url" id="modalUrl" placeholder="https://...">
                </div>
                <div class="form-group">
                    <label>Description</label>
                    <textarea id="modalDescription" rows="3" placeholder="Brief description..."></textarea>
                </div>
                <div class="form-group">
                    <label>Category</label>
                    <input type="text" id="modalCategory" placeholder="e.g., Productivity, Design" list="modalCategories">
                    <datalist id="modalCategories">
                        ${categories.map(cat => `<option value="${escapeHtml(cat)}">`).join('')}
                    </datalist>
                </div>
                <button class="submit-btn" onclick="window.addLinkFromModal()">✨ Add Link</button>
            </div>
        </div>
    `;
    document.body.insertAdjacentHTML('beforeend', modalHtml);
};

window.closeAddLinkModal = function() {
    const modal = document.getElementById('addLinkModal');
    if (modal) modal.remove();
};

window.addLinkFromModal = async function() {
    const title = document.getElementById('modalTitle').value.trim();
    const url = document.getElementById('modalUrl').value.trim();
    const description = document.getElementById('modalDescription').value.trim();
    const category = document.getElementById('modalCategory').value.trim();

    if (!title || !url) {
        alert('Please fill in both title and URL');
        return;
    }

    const normalizedUrl = url.toLowerCase().replace(/\/+$/, '');
    const alreadyExists = allLinks.some(link =>
        (link.url || '').toLowerCase().replace(/\/+$/, '') === normalizedUrl
    );

    if (alreadyExists) {
        alert('⚠️ This link already exists.');
        return;
    }

    try {
        await db.collection('approvedLinks').add({
            title,
            url,
            description,
            category: category || 'Uncategorized',
            suggestedBy: 'Admin',
            timestamp: firebase.firestore.FieldValue.serverTimestamp()
        });
        alert('✅ Link added successfully!');
        window.closeAddLinkModal();
        await loadAdminInterface();
    } catch (error) {
        alert('Error: ' + error.message);
    }
};

// ========== PENDING SUGGESTIONS MODAL ==========
window.openPendingModal = function() {
    if (pendingSuggestions.length === 0) {
        alert('No pending suggestions!');
        return;
    }

    const modalHtml = `
        <div id="pendingModal" class="modal-overlay">
            <div class="modal-content" style="max-width: 600px;">
                <div class="modal-header">
                    <h3>⏳ Pending Suggestions (${pendingSuggestions.length})</h3>
                    <button class="close-btn" onclick="window.closePendingModal()">✕</button>
                </div>
                ${pendingSuggestions.map(suggestion => `
                    <div class="suggestion-card">
                        <div class="link-title">${escapeHtml(suggestion.title)}</div>
                        <div class="link-description">${escapeHtml(suggestion.description || 'No description')}</div>
                        <div class="link-url"><a href="${suggestion.url}" target="_blank">${escapeHtml(suggestion.url.substring(0, 60))}${suggestion.url.length > 60 ? '...' : ''}</a></div>
                        <div class="link-meta">🏷️ ${escapeHtml(suggestion.category || 'Uncategorized')} | 👤 ${escapeHtml(suggestion.suggestedBy || 'Anonymous')}</div>
                        <div class="suggestion-actions">
                            <button class="approve-suggestion" onclick="window.approveSuggestion('${suggestion.id}')">✅ Approve</button>
                            <button class="reject-suggestion" onclick="window.rejectSuggestion('${suggestion.id}')">❌ Reject</button>
                        </div>
                    </div>
                `).join('')}
                <button class="submit-btn" onclick="window.closePendingModal()" style="margin-top: 15px;">Close</button>
            </div>
        </div>
    `;
    document.body.insertAdjacentHTML('beforeend', modalHtml);
};

window.closePendingModal = function() {
    const modal = document.getElementById('pendingModal');
    if (modal) modal.remove();
};

// ========== EDIT LINK ==========
window.editLink = async function(linkId) {
    const linkDoc = await db.collection('approvedLinks').doc(linkId).get();
    const link = linkDoc.data();

    const modalHtml = `
        <div id="editModal" class="modal-overlay">
            <div class="modal-content">
                <div class="modal-header">
                    <h3>✏️ Edit Link</h3>
                    <button class="close-btn" onclick="window.closeEditModal()">✕</button>
                </div>
                <div class="form-group"><label>Title *</label><input type="text" id="editTitle" value="${escapeHtml(link.title)}"></div>
                <div class="form-group"><label>URL *</label><input type="url" id="editUrl" value="${escapeHtml(link.url)}"></div>
                <div class="form-group"><label>Description</label><textarea id="editDescription" rows="3">${escapeHtml(link.description || '')}</textarea></div>
                <div class="form-group"><label>Category</label><input type="text" id="editCategory" value="${escapeHtml(link.category || 'Uncategorized')}"></div>
                <button class="submit-btn" onclick="window.saveEdit('${linkId}')">💾 Save Changes</button>
            </div>
        </div>
    `;
    document.body.insertAdjacentHTML('beforeend', modalHtml);
};

window.saveEdit = async function(linkId) {
    const newTitle = document.getElementById('editTitle').value.trim();
    const newUrl = document.getElementById('editUrl').value.trim();
    const newDescription = document.getElementById('editDescription').value.trim();
    const newCategory = document.getElementById('editCategory').value.trim();

    if (!newTitle || !newUrl) {
        alert('Title and URL are required!');
        return;
    }

    try {
        await db.collection('approvedLinks').doc(linkId).update({
            title: newTitle,
            url: newUrl,
            description: newDescription,
            category: newCategory || 'Uncategorized'
        });
        alert('✅ Link updated!');
        window.closeEditModal();
        await loadAdminInterface();
    } catch (error) {
        alert('Error: ' + error.message);
    }
};

window.closeEditModal = function() {
    const modal = document.getElementById('editModal');
    if (modal) modal.remove();
};

// ========== ADMIN ACTIONS ==========
window.deleteLink = async function(linkId) {
    if (confirm('Permanently delete this link?')) {
        try {
            await db.collection('approvedLinks').doc(linkId).delete();
            alert('✅ Link deleted!');
            await loadAdminInterface();
        } catch (error) {
            alert('Error: ' + error.message);
        }
    }
};

window.approveSuggestion = async function(suggestionId) {
    try {
        const suggestionDoc = await db.collection('suggestions').doc(suggestionId).get();
        const suggestion = suggestionDoc.data();

        await db.collection('approvedLinks').add({
            title: suggestion.title,
            url: suggestion.url,
            description: suggestion.description || '',
            category: suggestion.category || 'Uncategorized',
            suggestedBy: suggestion.suggestedBy || 'Community Member',
            submittedBy: suggestion.submittedBy || null,
            timestamp: firebase.firestore.FieldValue.serverTimestamp()
        });

        await db.collection('suggestions').doc(suggestionId).delete();
        alert('✅ Suggestion approved!');
        window.closePendingModal();
        await loadAdminInterface();
    } catch (error) {
        alert('Error: ' + error.message);
    }
};

window.rejectSuggestion = async function(suggestionId) {
    if (confirm('Reject this suggestion?')) {
        try {
            await db.collection('suggestions').doc(suggestionId).delete();
            alert('❌ Suggestion rejected');
            window.closePendingModal();
            await loadAdminInterface();
        } catch (error) {
            alert('Error: ' + error.message);
        }
    }
};

// ========== USER FILTERS & SEARCH ==========
window.filterByCategory = function(category) {
    currentFilter = category;
    renderUserLinksView();
};

window.searchLinks = function(query) {
    searchQuery = query;

    const grid = document.querySelector('.links-grid');
    if (!grid) return;

    const filteredLinks = getFilteredLinks();
    grid.innerHTML = getLinksGridHtml(filteredLinks, Boolean(searchQuery));
};

// ========== REFRESH FUNCTION ==========
window.refreshApp = async function() {
    if (currentRole === 'admin') {
        await loadAdminInterface();
    } else if (currentRole === 'user') {
        await loadAllLinks();
        renderUserLinksView();
        const categories = [...new Set(allLinks.map(link => link.category || 'Uncategorized'))];
        addFixedStatsBar(categories.length, 0);
    }
};

// ========== FIXED STATS BAR ==========
function addFixedStatsBar(totalCategories, pendingCount = 0) {
    const existingBar = document.querySelector('.stats-fixed-bottom');
    if (existingBar) existingBar.remove();

    const now = new Date();
    const dateString = now.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const timeString = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

    let topCategory = 'None', topCategoryCount = 0;
    if (allLinks.length > 0) {
        const categoryCount = {};
        allLinks.forEach(link => {
            const cat = link.category || 'Uncategorized';
            categoryCount[cat] = (categoryCount[cat] || 0) + 1;
            if (categoryCount[cat] > topCategoryCount) {
                topCategoryCount = categoryCount[cat];
                topCategory = cat;
            }
        });
    }

    let daysSinceLast = 'No links';
    if (allLinks.length > 0 && allLinks[0]?.timestamp) {
        const diffDays = Math.floor((new Date() - allLinks[0].timestamp.toDate()) / (1000 * 60 * 60 * 24));
        daysSinceLast = diffDays === 0 ? 'Today' : `${diffDays}d ago`;
    }

    const statsHtml = `
        <div class="stats-fixed-bottom">
            <div class="stats-grid">
                <div class="stat-card"><div class="stat-icon">📚</div><div class="stat-number">${allLinks.length}</div><div class="stat-label">Total</div></div>
                ${currentRole === 'admin' ?
                    `<div class="stat-card" onclick="window.openPendingModal()" style="${pendingCount > 0 ? 'background: linear-gradient(135deg, #ef4444 0%, #dc2626 100%); color: white; cursor: pointer;' : ''}">
                        <div class="stat-icon">⏳</div><div class="stat-number">${pendingCount}</div><div class="stat-label">Pending</div>
                    </div>` :
                    `<div class="stat-card"><div class="stat-icon">🏆</div><div class="stat-number">${topCategory.length > 10 ? topCategory.substring(0, 8) + '..' : topCategory}</div><div class="stat-label">Top (${topCategoryCount})</div></div>`
                }
                <div class="stat-card"><div class="stat-icon">🕐</div><div class="stat-number">${daysSinceLast}</div><div class="stat-label">Latest</div></div>
                <div class="stat-card" onclick="window.refreshApp()"><div class="stat-icon">🔄</div><div class="stat-number">Refresh</div><div class="stat-label">${dateString} ${timeString}</div></div>
            </div>
        </div>
    `;
    document.body.insertAdjacentHTML('beforeend', statsHtml);
}

// ========== HELPER FUNCTIONS ==========
function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function highlightText(text, query) {
    const safe = escapeHtml(text || '');
    if (!query) return safe;

    const escapedQuery = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(${escapedQuery})`, 'gi');

    return safe.replace(regex, '<mark class="search-highlight">$1</mark>');
}

function formatDate(timestamp) {
    if (!timestamp || !timestamp.toDate) return 'Recent';
    const date = timestamp.toDate();
    const diffDays = Math.floor((new Date() - date) / (1000 * 60 * 60 * 24));
    if (diffDays === 0) return 'Today';
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
}

// ========== INITIALIZATION ==========
document.addEventListener('DOMContentLoaded', () => {
    console.log("LinkHub App Ready");
});