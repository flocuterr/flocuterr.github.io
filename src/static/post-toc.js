(() => {
    const nav = document.querySelector('.post-toc');
    if (!nav) return;
    const entries = Array.from(nav.querySelectorAll('a[data-parent]'), link => ({
        link,
        heading: document.getElementById(link.hash.slice(1)),
        parent: link.dataset.parent,
    })).filter(entry => entry.heading);
    if (!entries.length) return;
    const byId = new Map(entries.map(entry => [entry.heading.id, entry]));
    let current;
    let jumping = false;
    let settleTimer;
    let frame;

    function activate(entry) {
        if (current === entry) return;
        current?.link.removeAttribute('aria-current');
        current = entry;
        const path = new Set();
        for (let node = entry; node; node = byId.get(node.parent)) path.add(node.heading.id);
        for (const item of entries) item.link.hidden = !!item.parent && !path.has(item.parent);
        entry.link.setAttribute('aria-current', 'location');
        if (nav.scrollHeight > nav.clientHeight) {
            const box = nav.getBoundingClientRect();
            const row = entry.link.getBoundingClientRect();
            if (row.top < box.top) nav.scrollTop += row.top - box.top;
            else if (row.bottom > box.bottom) nav.scrollTop += row.bottom - box.bottom;
        }
    }

    function sync() {
        frame = undefined;
        if (jumping) return;
        const atEnd = window.scrollY > 0 && window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
        let entry = entries[0];
        for (const item of entries) {
            if (!atEnd && item.heading.getBoundingClientRect().top > Math.min(120, window.innerHeight / 3)) break;
            entry = item;
        }
        activate(entry);
    }

    function settle() {
        clearTimeout(settleTimer);
        settleTimer = setTimeout(() => { jumping = false; }, 200);
    }

    function followHash(hash) {
        const entry = byId.get(hash.slice(1));
        if (!entry) return;
        jumping = true;
        activate(entry);
        settle();
    }

    nav.addEventListener('click', event => {
        const link = event.target.closest('a[data-parent]');
        if (link && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) followHash(link.hash);
    });
    window.addEventListener('hashchange', () => followHash(location.hash));
    window.addEventListener('scroll', () => {
        if (jumping) settle();
        else if (frame === undefined) frame = requestAnimationFrame(sync);
    }, { passive: true });
    window.addEventListener('resize', sync);
    if (byId.has(location.hash.slice(1))) followHash(location.hash);
    else sync();
})();
