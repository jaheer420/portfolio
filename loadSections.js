/**
 * LOADSECTIONS.JS
 * Stable, Tailwind-safe, memory-clean, script-isolated version
 */

// ================= CONFIG =================
const SECTIONS_CONFIG = [
    { path: 'hero.html', type: 'CUSTOM_HERO' },
    { path: 'newab1.html', type: 'FIXED' },
    { path: 'about_me.html', type: 'FIXED' },
    { path: 'nsk1.html', type: 'FIXED' },
    { path: 'skills_creative.html', type: 'FIXED' },
    { path: 'gskill.html', type: 'FIXED' },
    { path: 'skills_module.html', type: 'FIXED' },
    { path: 'projects.html', type: 'SCROLLABLE' },
    { path: 'c.html', type: 'FIXED' }
];

// ================= EVENT TRACKER =================
const OriginalAddEventListener = Window.prototype.addEventListener;
const OriginalRemoveEventListener = Window.prototype.removeEventListener;

class EventTracker {
    constructor() {
        this.listeners = new Map();
        this.active = true;

        window.addEventListener = (type, handler, options) => {
            if (this.active) {
                if (!this.listeners.has(type)) {
                    this.listeners.set(type, new Set());
                }
                this.listeners.get(type).add({ handler, options });
            }
            OriginalAddEventListener.call(window, type, handler, options);
        };

        window.removeEventListener = (type, handler, options) => {
            if (this.listeners.has(type)) {
                this.listeners.get(type).forEach(l => {
                    if (l.handler === handler) {
                        this.listeners.get(type).delete(l);
                    }
                });
            }
            OriginalRemoveEventListener.call(window, type, handler, options);
        };
    }

    cleanup() {
        this.active = false;
        this.listeners.forEach((set, type) => {
            set.forEach(({ handler, options }) => {
                OriginalRemoveEventListener.call(window, type, handler, options);
            });
        });
        this.listeners.clear();
        this.active = true;
    }
}

const GlobalEventTracker = new EventTracker();

// ================= SECTION MANAGER =================
class SectionManager {
    constructor(config) {
        this.config = config;
        this.currentIndex = -1;
        this.isAnimating = false;
        this.container = document.getElementById('app-container');
        this.loadingOverlay = document.getElementById('loading-overlay');
        this.activeStyleTags = [];

        this.loadSection(0, 'init');
    }

    async loadSection(index, direction) {
        if (index < 0 || index >= this.config.length) return;
        if (this.isAnimating) return;

        this.isAnimating = true;
        this.loadingOverlay.classList.remove('hidden');

        const sectionData = this.config[index];

        try {
            const res = await fetch(sectionData.path);
            const html = await res.text();
            const doc = new DOMParser().parseFromString(html, 'text/html');

            const wrapper = document.createElement('div');
            wrapper.className = `section-wrapper ${sectionData.type === 'SCROLLABLE' ? 'scrollable' : ''}`;
            wrapper.id = `section-${index}`;
            wrapper.innerHTML = doc.body.innerHTML;

            // ---------- STYLES ----------
            const newStyleTags = [];
            doc.querySelectorAll('style').forEach(style => {
                const s = document.createElement('style');
                s.textContent = style.textContent;
                document.head.appendChild(s);
                newStyleTags.push(s);
            });

            doc.querySelectorAll('link[rel="stylesheet"], link[rel="preconnect"]').forEach(link => {
                if (!document.head.querySelector(`link[href="${link.href}"]`)) {
                    document.head.appendChild(link.cloneNode(true));
                }
            });

            // ---------- ANIMATION ----------
            if (direction === 'next') wrapper.classList.add('slide-in-up');
            if (direction === 'prev') wrapper.classList.add('slide-in-down');

            const oldWrapper = this.container.firstElementChild;
            this.container.appendChild(wrapper);

            if (direction === 'init') {
                await this.executeScripts(wrapper, doc);
                this.finishLoad(index, newStyleTags);
                return;
            }

            if (oldWrapper) {
                oldWrapper.classList.add(direction === 'next' ? 'slide-out-up' : 'slide-out-down');
            }

            setTimeout(async () => {
                if (oldWrapper) {
                    GlobalEventTracker.cleanup();
                    oldWrapper.remove();
                    this.activeStyleTags.forEach(s => s.remove());
                }

                this.activeStyleTags = newStyleTags;
                wrapper.classList.remove('slide-in-up', 'slide-in-down');

                await this.executeScripts(wrapper, doc);
                this.finishLoad(index);
            }, 1000);

        } catch (err) {
            console.error(err);
            this.isAnimating = false;
        }
    }

    finishLoad(index, styles = []) {
        this.currentIndex = index;
        this.activeStyleTags = styles;
        this.isAnimating = false;
        this.loadingOverlay.classList.add('hidden');
    }

    // ================= SCRIPT ISOLATION FIX =================
    async executeScripts(wrapper, doc) {
        const scripts = Array.from(doc.querySelectorAll('script'));

        for (const old of scripts) {
            await new Promise(resolve => {
                const s = document.createElement('script');
                [...old.attributes].forEach(a => s.setAttribute(a.name, a.value));

                if (old.src) {
                    // External scripts: load normally
                    s.onload = resolve;
                    s.onerror = resolve;
                    wrapper.appendChild(s);
                } else {
                    // Inline scripts: isolate scope
                    s.textContent = `(function(){\n${old.textContent}\n})();`;
                    wrapper.appendChild(s);
                    resolve();
                }
            });
        }
    }

    getCurrentType() {
        return this.config[this.currentIndex]?.type;
    }
}

// ================= SCROLL CONTROLLER =================
document.addEventListener('DOMContentLoaded', () => {
    const manager = new SectionManager(SECTIONS_CONFIG);

    OriginalAddEventListener.call(window, 'wheel', (e) => {
        if (manager.isAnimating) return;

        const delta = e.deltaY;
        const wrapper = document.getElementById(`section-${manager.currentIndex}`);
        const type = manager.getCurrentType();

        if (Math.abs(delta) < 30) return;

        if (delta > 0) {
            if (type === 'FIXED' || type === 'CUSTOM_HERO') {
                manager.loadSection(manager.currentIndex + 1, 'next');
            } else if (type === 'SCROLLABLE') {
                if (wrapper.scrollTop + wrapper.clientHeight >= wrapper.scrollHeight - 5) {
                    manager.loadSection(manager.currentIndex + 1, 'next');
                }
            }
        } else {
            if (manager.currentIndex === 0) return;

            if (type === 'FIXED' || type === 'CUSTOM_HERO') {
                manager.loadSection(manager.currentIndex - 1, 'prev');
            } else if (type === 'SCROLLABLE') {
                if (wrapper.scrollTop <= 0) {
                    manager.loadSection(manager.currentIndex - 1, 'prev');
                }
            }
        }
    }, { passive: true });
});