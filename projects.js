const galleryControls = document.getElementById('gallery-controls');
const projectSearch = document.getElementById('project-search');
const filterButtons = [...document.querySelectorAll('[data-filter]')];
const projectCards = [...document.querySelectorAll('.project-card')];
const projectCount = document.getElementById('project-count');
const emptyState = document.getElementById('gallery-empty');
const resetButton = document.getElementById('reset-filters');
const searchableProjects = projectCards.map(card => ({
    card,
    text: card.textContent.toLowerCase(),
    category: card.dataset.category
}));
let activeFilter = 'all';

function updateProjects() {
    const terms = projectSearch.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    let visibleCount = 0;

    for (const { card, text, category } of searchableProjects) {
        const matchesCategory = activeFilter === 'all' || category === activeFilter;
        const matchesSearch = terms.every(term => text.includes(term));
        card.hidden = !matchesCategory || !matchesSearch;
        if (!card.hidden) visibleCount++;
    }

    for (const button of filterButtons) {
        button.setAttribute('aria-pressed', String(button.dataset.filter === activeFilter));
    }

    projectCount.textContent = activeFilter === 'all' && terms.length === 0
        ? `${visibleCount} projects to explore`
        : `${visibleCount} of ${projectCards.length} projects`;
    emptyState.hidden = visibleCount !== 0;
}

for (const button of filterButtons) {
    const count = projectCards.filter(card => button.dataset.filter === 'all'
        || card.dataset.category === button.dataset.filter).length;
    button.querySelector('span').textContent = count;
    button.addEventListener('click', () => {
        activeFilter = button.dataset.filter;
        updateProjects();
    });
}

projectSearch.addEventListener('input', updateProjects);
resetButton.addEventListener('click', () => {
    activeFilter = 'all';
    projectSearch.value = '';
    updateProjects();
    projectSearch.focus();
});

galleryControls.hidden = false;
updateProjects();
