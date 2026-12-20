// ========== APP STATE ==========
let currentRole = null;
let currentFilter = 'all';
let searchQuery = '';
let allLinks = [];
let pendingSuggestions = [];
let currentUserTab = 'links';

// ========== DEBUGGING ==========
console.log("App.js loaded");

// ========== ROLE SELECTION ==========
window.selectRole = async function(role) {
    console.log("Role selected:", role);
    
        if (role === 'admin') {
        const email = prompt('Admin email:');
        if (!email) return;
        const password = prompt('Admin password:');
        if (!password) return;

        try {
            await auth.signInWithEmailAndPassword(email, password);
        } catch (error) {
            alert('Login failed: ' + error.message);
            return;
        }
    }
    
    currentRole = role;
    
    const roleScreen = document.getElementById('roleScreen');
    roleScreen.classList.add('hide');
    setTimeout(() => {
        roleScreen.style.display = 'none';
    }, 500);
    
    const appContainer = document.getElementById('appContainer');
    appContainer.classList.add('show');
    
    const roleBadge = document.getElementById('roleBadge');
    roleBadge.innerHTML = role === 'admin' ? '👑 Admin Mode' : '👤 User Mode';
    roleBadge.className = `role-badge ${role}`;
    
    const tabsContainer = document.getElementById('tabsContainer');
    if (role === 'user') {
        tabsContainer.style.display = 'block';
    } else {
        tabsContainer.style.display = 'none';
    }
    
    try {
        if (role === 'admin') {
            await loadAdminInterface();
        } else {
            await loadUserInterface();
        }
    } catch (error) {
        console.error("Error loading interface:", error);
        document.getElementById('mainContent').innerHTML = `
            <div class="empty-state">
                <div class="empty-state-icon">⚠️</div>
                <p>Error loading: ${error.message}</p>
            </div>
        `;
    }
};

// ========== SWITCH ROLE ==========
window.switchRole = async function() {
    if (confirm('Switch to different role?')) {
        if (currentRole === 'admin') {
            await auth.signOut();
        }
        currentRole = null;
        const appContainer = document.getElementById('appContainer');
        const roleScreen = document.getElementById('roleScreen');
        
        appContainer.classList.remove('show');
        roleScreen.style.display = 'flex';
        roleScreen.classList.remove('hide');
        
        const existingBar = document.querySelector('.stats-fixed-bottom');
        if (existingBar) existingBar.remove();
    }
};

// ========== USER INTERFACE ==========
async function loadUserInterface() {
    console.log("Loading user interface...");
    await loadAllLinks();
    
    currentUserTab = 'links';
    const tabButtons = document.querySelectorAll('.tab-btn');
    tabButtons.forEach(btn => {
        btn.classList.remove('active');
        if (btn.textContent.includes('All Links')) {
            btn.classList.add('active');
        }
    });
    
    renderUserLinksView();
    const categories = [...new Set(allLinks.map(link => link.category || 'Uncategorized'))];
    addFixedStatsBar(categories.length, 0);
}

async function loadAllLinks() {
    try {
        const snapshot = await db.collection('approvedLinks')
            .orderBy('timestamp', 'desc')
            .get();
        
        allLinks = [];
        snapshot.forEach(doc => {
            allLinks.push({ id: doc.id, ...doc.data() });
        });
        console.log(`Loaded ${allLinks.length} links`);
    } catch (error) {
        console.error('Error loading links:', error);
    }
}

window.switchUserTab = function(tab, clickedButton) {
    currentUserTab = tab;
    const tabButtons = document.querySelectorAll('.tab-btn');
    tabButtons.forEach(btn => btn.classList.remove('active'));
    if (clickedButton) clickedButton.classList.add('active');
    
    if (tab === 'links') {
        renderUserLinksView();
    } else {
        renderUserSuggestView();
    }
    const categories = [...new Set(allLinks.map(link => link.category || 'Uncategorized'))];
    addFixedStatsBar(categories.length, 0);
};

function renderUserLinksView() {
    const container = document.getElementById('mainContent');
    if (!container) return;
    
    let filteredLinks = allLinks;
    if (currentFilter !== 'all') {
        filteredLinks = filteredLinks.filter(link => link.category === currentFilter);
    }
    if (searchQuery) {
        filteredLinks = filteredLinks.filter(link => 
            link.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
            (link.description && link.description.toLowerCase().includes(searchQuery.toLowerCase()))
        );
    }
    
    const categories = ['all', ...new Set(allLinks.map(link => link.category || 'Uncategorized'))];
    
    const html = `
        <div class="search-section">
            <input type="text" class="search-input" placeholder="🔍 Search links..." 
                   onkeyup="window.searchLinks(this.value)" value="${escapeHtml(searchQuery)}">
        </div>
        
        <div class="category-filters">
            ${categories.map(cat => `
                <div class="filter-chip ${currentFilter === cat ? 'active' : ''}" 
                     onclick="window.filterByCategory('${cat}')">
                    ${cat === 'all' ? '📌 All' : escapeHtml(cat)}
                </div>
            `).join('')}
        </div>
        
        <div class="links-grid">
            ${filteredLinks.length === 0 ? `
                <div class="empty-state">
                    <div class="empty-state-icon">🔍</div>
                    <p>No links found</p>
                </div>
            ` : filteredLinks.map(link => `
                <div class="link-card">
                    <div class="link-category">🏷️ ${escapeHtml(link.category || 'Uncategorized')}</div>
                    <div class="link-title">${escapeHtml(link.title)}</div>
                    ${link.description ? `<div class="link-description">${escapeHtml(link.description)}</div>` : ''}
                    <div class="link-url">
                        <a href="${link.url}" target="_blank">${escapeHtml(link.url.substring(0, 50))}${link.url.length > 50 ? '...' : ''}</a>
                    </div>
                    <div class="link-meta">
                        <span>👤 ${escapeHtml(link.suggestedBy || 'Anonymous')}</span>
                        <span>📅 ${formatDate(link.timestamp)}</span>
                    </div>
                </div>
            `).join('')}
        </div>
    `;
    container.innerHTML = html;
}

function renderUserSuggestView() {
    const container = document.getElementById('mainContent');
    container.innerHTML = `
        <div class="suggest-form">
            <h3>💡 Suggest a New Link</h3>
            <p>Help grow our community by suggesting useful links!</p>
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
            <button class="suggest-btn" onclick="window.submitSuggestion()">📨 Submit Suggestion</button>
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
    
    try {
        await db.collection('suggestions').add({
            title, url, description, category: category || 'Uncategorized',
            status: 'pending', suggestedBy: 'Community Member',
            timestamp: firebase.firestore.FieldValue.serverTimestamp()
        });
        
        document.getElementById('suggestTitle').value = '';
        document.getElementById('suggestUrl').value = '';
        document.getElementById('suggestDescription').value = '';
        document.getElementById('suggestCategory').value = '';
        
        alert('✅ Suggestion submitted!');
        window.switchUserTab('links', document.querySelector('.tab-btn:first-child'));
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
    
    try {
        await db.collection('approvedLinks').add({
            title, url, description, category: category || 'Uncategorized',
            suggestedBy: 'Admin', timestamp: firebase.firestore.FieldValue.serverTimestamp()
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
            title: newTitle, url: newUrl, description: newDescription, category: newCategory || 'Uncategorized'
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
            title: suggestion.title, url: suggestion.url,
            description: suggestion.description || '', category: suggestion.category || 'Uncategorized',
            suggestedBy: suggestion.suggestedBy || 'Community Member',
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

// ========== USER FILTERS ==========
window.filterByCategory = function(category) {
    currentFilter = category;
    renderUserLinksView();
};

window.searchLinks = function(query) {
    searchQuery = query;

    const grid = document.querySelector('.links-grid');
    if (!grid) return;

    let filteredLinks = allLinks;
    if (currentFilter !== 'all') {
        filteredLinks = filteredLinks.filter(link => link.category === currentFilter);
    }
    if (searchQuery) {
        filteredLinks = filteredLinks.filter(link =>
            link.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
            (link.description && link.description.toLowerCase().includes(searchQuery.toLowerCase()))
        );
    }

    grid.innerHTML = filteredLinks.length === 0 ? `
        <div class="empty-state">
            <div class="empty-state-icon">🔍</div>
            <p>No links found</p>
        </div>
    ` : filteredLinks.map(link => `
        <div class="link-card">
            <div class="link-category">🏷️ ${escapeHtml(link.category || 'Uncategorized')}</div>
            <div class="link-title">${escapeHtml(link.title)}</div>
            ${link.description ? `<div class="link-description">${escapeHtml(link.description)}</div>` : ''}
            <div class="link-url">
                <a href="${link.url}" target="_blank">${escapeHtml(link.url.substring(0, 50))}${link.url.length > 50 ? '...' : ''}</a>
            </div>
            <div class="link-meta">
                <span>👤 ${escapeHtml(link.suggestedBy || 'Anonymous')}</span>
                <span>📅 ${formatDate(link.timestamp)}</span>
            </div>
        </div>
    `).join('');
};

// ========== REFRESH FUNCTION ==========
window.refreshApp = async function() {
    if (currentRole === 'admin') {
        await loadAdminInterface();
    } else if (currentRole === 'user') {
        await loadUserInterface();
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