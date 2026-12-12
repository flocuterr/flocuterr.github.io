// 只在像素主页可见时刷新杭州天气，时间由接口按杭州当地时区提供。
(() => {
    const root = document.documentElement;
    const sky = document.querySelector('[data-sky]');
    const hero = document.querySelector('.px-home .hero');
    const masthead = document.querySelector('.px-home .masthead');
    const fit = () => {
        const top = masthead.getBoundingClientRect().bottom + window.scrollY;
        sky.style.top = `${top}px`;
        sky.style.height = `${hero.getBoundingClientRect().bottom + window.scrollY + 48 - top}px`;
    };
    const observer = new ResizeObserver(fit);
    observer.observe(hero);
    observer.observe(masthead);
    const renderer = window.createWeather(sky);
    const status = document.getElementById('px-weather-status');
    const url = 'https://api.open-meteo.com/v1/forecast?latitude=30.2741&longitude=120.1551&current=temperature_2m,weather_code,is_day,wind_speed_10m,wind_direction_10m&timezone=Asia%2FShanghai';
    const minute = 60_000;
    let nextUpdate = 0;
    let timer;
    let loading = false;
    let lastReport = '';

    const toggle = document.querySelector('.now .wx-toggle');
    let enabled = true;
    try { enabled = localStorage.getItem('weather') !== 'off'; } catch {}
    function applyToggle() {
        renderer.setEnabled(enabled);
        toggle.textContent = enabled ? 'hide' : 'show';
        toggle.setAttribute('aria-label', enabled ? 'Hide the weather drawn behind this page' : 'Show the weather behind this page');
    }
    toggle.addEventListener('click', () => {
        enabled = !enabled;
        try { localStorage.setItem('weather', enabled ? 'on' : 'off'); } catch {}
        applyToggle();
    });
    applyToggle();

    function visible() { return !document.hidden && root.dataset.style === 'pixel'; }

    async function update() {
        clearTimeout(timer);
        renderer.setActive(visible());
        if (!visible() || loading) return;
        if (Date.now() < nextUpdate) {
            timer = setTimeout(update, nextUpdate - Date.now());
            return;
        }
        loading = true;
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 10000);
        try {
            const response = await fetch(url, { signal: controller.signal });
            if (!response.ok) throw new Error('Weather unavailable');
            const { current } = await response.json();
            if (!Number.isFinite(current?.temperature_2m) || !Number.isInteger(current.weather_code) || typeof current.time !== 'string') throw new Error('Incomplete weather');
            const description = window.createWeather.describe(current.weather_code);
            const temp = current.temperature_2m;
            lastReport = description ? `Hangzhou · ${Math.round(temp)}°C (${Math.round(temp * 9 / 5 + 32)}°F), ${description.text}` : 'Hangzhou';
            status.textContent = lastReport;
            toggle.hidden = !renderer.set({ code: current.weather_code, isDay: Boolean(current.is_day), windSpeed: current.wind_speed_10m, windDir: current.wind_direction_10m }) || !description;
            nextUpdate = Date.now() + 15 * minute;
        } catch {
            status.textContent = lastReport || 'Hangzhou';
            nextUpdate = Date.now() + minute;
        } finally {
            clearTimeout(timeout);
            loading = false;
            if (visible()) timer = setTimeout(update, Math.max(0, nextUpdate - Date.now()));
        }
    }
    new MutationObserver(update).observe(root, { attributes: true, attributeFilter: ['data-style'] });
    document.addEventListener('visibilitychange', update);
    update();
})();
