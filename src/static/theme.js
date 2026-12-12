// ============================================================
// theme.js —— 亮/暗主题的手动切换开关
//
// 这个脚本运行在"访客的浏览器"里（build.mjs 则运行在你的电脑上）。
// 它通过修改 <html> 标签上的 data-theme 属性来切换主题：
//
//   <html>                       没有这个属性 → 跟随系统设置
//   <html data-theme="light">    强制亮色
//   <html data-theme="dark">     强制暗色
//
// style.css 会根据这个属性决定用哪套颜色变量。
// 访客的选择保存在浏览器的 localStorage 里，下次打开网页仍然生效。
// ============================================================

// ---------- 第 1 步：页面渲染前，先恢复上次的选择 ----------
// 必须在浏览器画出页面之前执行，否则暗色模式的访客每次打开网页
// 都会先闪一下白屏再变暗。能保证"渲染前"是因为 layout.html 里
// 这个脚本写在 <head> 内、并且没有加 defer（defer 会推迟到解析完才执行）。

// localStorage 是浏览器提供的"本地键值存储"，关掉浏览器数据也还在。
// getItem 取出指定名字的值；如果从没存过，返回 null。
let saved;
try { saved = localStorage.getItem("theme"); } catch { /* Storage may be disabled. */ }
// 只接受 "light" 和 "dark" 两个合法值，其他内容（包括 null）一律忽略。
// || 表示"或"：两边任意一个成立，整个条件就成立。
if (saved === "light" || saved === "dark") {
  // document.documentElement 就是 <html> 元素。
  // element.dataset.theme 对应 HTML 属性 data-theme：
  // 这一句执行后，<html> 就带上了 data-theme="dark"（或 "light"）。
  document.documentElement.dataset.theme = saved;
}

// ---------- 第 2 步：给按钮绑定点击事件 ----------
// 执行到这里时 <body> 还没解析，按钮尚不存在，所以不能直接去拿按钮。
// DOMContentLoaded 事件在"整个 HTML 解析完毕"时触发，那时按钮一定有了。
// 最后的 () => { ... } 是一个箭头函数，作为"事件处理函数"：事件发生时才被调用。
document.addEventListener("DOMContentLoaded", () => {
  // 按 id 找到 layout.html 里的 <button id="theme-toggle">
  const button = document.getElementById("theme-toggle");
  // 找不到按钮就什么都不做，避免下面报错。
  if (!button) return;

  // 监听按钮的 click 事件：每次点击都会执行这个函数。
  button.addEventListener("click", () => {
    const root = document.documentElement;
    // matchMedia(...) 询问浏览器"访客的系统当前是否为暗色模式"，返回 true/false。
    // 它和 CSS 里 @media (prefers-color-scheme: dark) 判断的是同一件事。
    const systemDark = matchMedia("(prefers-color-scheme: dark)").matches;
    // 当前生效的是哪种主题：
    //   有 data-theme 属性 → 以它为准；
    //   没有（取出来是 undefined，属于"假值"）→ 看系统设置。
    // a || b 的意思是：a 是假值时改用 b。
    const current = root.dataset.theme || (systemDark ? "dark" : "light");
    // 三元运算符：条件 ? 成立时的值 : 不成立时的值。这里取"另一种"主题。
    const next = current === "dark" ? "light" : "dark";

    // 做两件事：
    // 1) 改属性 → CSS 变量立刻切换（渐变动画由 style.css 的 transition 负责）
    root.dataset.theme = next;
    // 2) 存起来，下次打开网页时第 1 步会读到它
    try { localStorage.setItem("theme", next); } catch { /* Keep the in-page preference. */ }
  });
});

// 视觉风格与亮暗模式分别保存，进文章或刷新时仍沿用访客选择。
const appearanceRoot = document.documentElement;
try {
  if (localStorage.getItem('appearance') === 'pixel') appearanceRoot.dataset.style = 'pixel';
} catch { /* 无法读取浏览器存储时使用默认外观。 */ }

// 只在首页切换整套布局，文章页始终需要正文样式。
function syncHomeStylesheet() {
  const sheet = document.getElementById('default-home-style');
  if (sheet) sheet.media = appearanceRoot.dataset.style === 'pixel' ? 'not all' : 'all';
}
syncHomeStylesheet();

document.addEventListener('DOMContentLoaded', () => {
  const button = document.getElementById('pixel-toggle');
  if (!button) return;
  button.setAttribute('aria-pressed', String(appearanceRoot.dataset.style === 'pixel'));
  button.addEventListener('click', () => {
    const enabled = appearanceRoot.dataset.style !== 'pixel';
    if (enabled) appearanceRoot.dataset.style = 'pixel';
    else delete appearanceRoot.dataset.style;
    syncHomeStylesheet();
    button.setAttribute('aria-pressed', String(enabled));
    try {
      if (enabled) localStorage.setItem('appearance', 'pixel');
      else localStorage.removeItem('appearance');
    } catch { /* 当前页的切换仍然生效。 */ }
  });
});

document.addEventListener('DOMContentLoaded', () => {
  document.querySelector('[data-default-template]')?.addEventListener('click', () => {
    document.getElementById('pixel-toggle').click();
    document.getElementById('pixel-toggle').focus();
  });
  const homeButton = document.querySelector('[data-home-theme]');
  if (!homeButton) return;
  const systemTheme = matchMedia('(prefers-color-scheme: dark)');
  const paint = () => {
    const current = appearanceRoot.dataset.theme || (systemTheme.matches ? 'dark' : 'light');
    const next = current === 'dark' ? 'light' : 'dark';
    homeButton.querySelector('span').textContent = next;
    homeButton.setAttribute('aria-label', `Switch to ${next} mode`);
    homeButton.querySelector('[data-icon="moon"]').toggleAttribute('hidden', next !== 'dark');
    homeButton.querySelector('[data-icon="sun"]').toggleAttribute('hidden', next !== 'light');
  };
  const themeButton = document.getElementById('theme-toggle');
  homeButton.addEventListener('click', () => themeButton.click());
  themeButton.addEventListener('click', paint);
  systemTheme.addEventListener('change', paint);
  paint();
});

// 返回页首，并让下一次 Tab 从页眉开始。
document.addEventListener('DOMContentLoaded', () => {
  const topButton = document.getElementById('back-to-top');
  const update = () => {
    const hidden = window.scrollY < 80;
    if (topButton.hidden !== hidden) topButton.hidden = hidden;
  };
  window.addEventListener('scroll', update, { passive: true });
  window.addEventListener('pageshow', update);
  topButton.addEventListener('click', () => {
    document.body.focus({ preventScroll: true });
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduce ? 'instant' : 'smooth' });
  });
  update();
});
