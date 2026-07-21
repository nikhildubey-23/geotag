const i18n = { lang: 'en', translations: {} };

async function loadLanguage(lang) {
    try {
        const res = await fetch(`/lang/${lang}.json`);
        i18n.translations = await res.json();
        i18n.lang = lang;
        localStorage.setItem('geotag_lang', lang);
    } catch (e) {
        i18n.translations = {};
    }
    document.querySelectorAll('[data-i18n]').forEach(el => {
        const key = el.dataset.i18n;
        if (i18n.translations[key]) {
            if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
                el.placeholder = i18n.translations[key];
            } else {
                el.textContent = i18n.translations[key];
            }
        }
    });
}

function t(key) {
    return i18n.translations[key] || key;
}

document.addEventListener('DOMContentLoaded', async () => {
    const saved = localStorage.getItem('geotag_lang') || 'en';
    await loadLanguage(saved);
    const switcher = document.getElementById('langSwitcher');
    if (switcher) {
        switcher.value = saved;
        switcher.addEventListener('change', () => loadLanguage(switcher.value));
    }
});