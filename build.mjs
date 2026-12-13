// ============================================================
// build.mjs —— 这个博客的"构建脚本"
//
// 它只做一件事：把 src/ 里的"源文件"（人写的）转换成 dist/ 里的
// "纯静态网页"（给浏览器看的，可以直接放到任何服务器上）。
//
//   源文件                                产物
//   src/posts/xxx/index.md (+ 图片等) ──▶  dist/posts/xxx/index.html (+ 图片等)  每篇文章一页（网址 /posts/xxx/）
//   src/posts/xxx.md                  ──▶  dist/posts/xxx/index.html             纯文字文章也可以直接放单个 .md
//   src/pages/xxx/index.md 或 xxx.md  ──▶  dist/xxx/index.html (+ 图片等)        每个独立页面一页（网址 /xxx/）
//   src/profile.md                    ──▶  dist/index.html 的第一屏              首页：背景图 + 头像 + 终端窗口里的自我介绍
//                                     ──▶  dist/index.html                       首页（第一屏的下面是文章列表）
//   src/layout.html                   ──▶  （上面每一个页面都套用这个模板）
//   src/github.svg                    ──▶  （嵌进首页终端窗口里的 GitHub 按钮，当作章鱼猫图标）
//   src/static/*                      ──▶  dist/*                                原样复制（css/js/favicon/头像/背景图）
//   node_modules/katex/dist/*         ──▶  dist/katex/*                          数学公式需要的样式表和字体
//
// 运行方式：在项目根目录执行  npm run build   （等价于 node build.mjs）
//
// 关于 .mjs 后缀：表示这个文件采用 ES Module 规范，所以能用下面的
// import 语法。普通 .js 文件默认是另一套规范（CommonJS，用 require）。
// ============================================================

// ---------- 1. 引入要用的工具 ----------
// import ... from ... ：从别的模块里把函数拿过来用。
// 花括号里的写法叫"具名导入"：只拿列出来的这几个，名字必须和对方导出的一致。

// "node:fs" 是 Node.js 内置的文件系统模块（fs = file system）。
// 这里用的全是"同步版本"（名字都以 Sync 结尾）：执行到这一行时等它做完
// 才往下走。构建脚本从头到尾只跑一次，不需要同时处理很多请求，
// 所以同步写法最容易读，也完全够用。
import {
  readdirSync, // 读取一个文件夹，返回里面的文件 / 文件夹列表
  readFileSync, // 读取一个文件的全部内容
  writeFileSync, // 把一段内容写入文件（文件不存在就创建，存在就覆盖）
  mkdirSync, // 新建文件夹
  rmSync, // 删除文件或文件夹（rm = remove）
  cpSync, // 复制文件或文件夹（cp = copy）
  existsSync, // 判断某个文件或文件夹是否存在（exist = 存在）
} from "node:fs";
// "node:path" 是处理"文件路径"的内置模块。拼路径不要手动用字符串相加
// （"src" + "/" + "posts"），交给它处理更安全：
//   join(a, b)       把几段拼成一个路径        join("src", "posts") → "src/posts"
//   basename(p, ext) 取路径最后一段并去掉后缀  basename("a/hello.md", ".md") → "hello"
import { createHash } from "node:crypto";
import { join, basename } from "node:path";
// 第三方库（都在 package.json 的 dependencies 里声明，用 npm install 装到 node_modules/）：
//   marked：把 Markdown 文本转换成 HTML
//   katex ：把 LaTeX 数学公式（$...$ 和 $$...$$）直接转换成 HTML，
//           浏览器打开网页时不用再跑公式脚本，打开瞬间就能显示
import { marked } from "marked";
import katex from "katex";

// ---------- 2. 固定路径 ----------
// const 声明"常量"，赋值后不能再改。路径只在这一处定义，想改名只改这里。
const SRC = "src"; // 源文件目录（人写的）
const DIST = "dist"; // 输出目录（构建产物，distributable 的缩写）
const KATEX_DIST = join("node_modules", "katex", "dist"); // KaTeX 自带的样式表和字体所在位置

// ---------- 3. 主流程（从这里往下按顺序读） ----------
// 下面用到的 loadPosts、writePage、render 等函数定义在文件后半部分。
// 先调用、后定义是合法的，因为 JS 有"函数声明提升"：用 function 关键字
// 声明的函数，在代码开始执行前就已经登记好了。

// 先给 marked 装上数学公式扩展，让后面的 marked.parse() 能识别 $...$ 和 $$...$$。
setupMath();
setupCallouts();
setupWikiImages();

// 读取页面模板全文。"utf8" 表示按 UTF-8 编码读成字符串（否则是二进制数据）。
// 模板里有 {{title}}、{{content}} 两个占位符，稍后会被替换成真实内容。
const layout = readTemplate("layout.html");

// 仅处理模板里的本地脚本和样式。内容变化时更新 URL，避免新页面复用旧版资源。
function readTemplate(...parts) {
  const html = readFileSync(join(SRC, ...parts), "utf8");
  return html.replace(/(src|href)="\/(pixel\/)?([\w-]+\.(?:js|css))"/g, (_, attr, pixel, file) => {
    const dir = pixel ? join(SRC, "pixel", "assets") : join(SRC, "static");
    const hash = createHash("sha256").update(readFileSync(join(dir, file))).digest("hex").slice(0, 12);
    return `${attr}="/${pixel ?? ""}${file}?v=${hash}"`;
  });
}

// 读取 GitHub 的章鱼猫图标。SVG 是一种"用文字描述图形"的图片格式，
// 所以图标文件能像文本一样读进来，再由 renderProfile 原样嵌进首页
// 终端窗口里的 GitHub 按钮里（文件内容是一长串轮廓数据，不用读懂；想换图标就整个换掉文件）。
// 直接嵌进 HTML、而不是用 <img src="…"> 引用的好处：
// 图标会自动跟随它所在位置的文字颜色（CSS 里用 fill: currentColor 实现）。
// 末尾的 trim() 去掉文件最后多余的换行。
const githubIcon = readFileSync(join(SRC, "github.svg"), "utf8").trim();

// 先把上一次的产物整个删掉，保证 dist/ 里只有本次构建生成的东西。
// 不然你删掉某篇文章后，它的旧页面会一直残留在 dist/ 里。
//   recursive: true  连文件夹里的内容一起删
//   force: true      文件夹不存在也不报错（比如第一次构建时）
rmSync(DIST, { recursive: true, force: true });
// 重新建一个空的 dist/。recursive: true 表示必要的上级文件夹也一起建。
mkdirSync(DIST, { recursive: true });

// 读取 src/posts/ 下的所有文章，得到一个数组。每个元素是一篇文章
// （有 title、date、body、slug、assetsDir 字段），并且已按日期从新到旧排好序。
const posts = loadPosts();

// 读取 src/pages/ 下的所有"独立页面"，得到一个数组。
// 每个元素是一个页面（有 title、body、slug、assetsDir 字段）。
const pages = loadPages();

// 读取首页第一屏要用的个人信息（名字、头像、GitHub 网址、问候语、背景图、简要介绍）。
const profile = loadProfile();

// 第一步：为每一篇文章生成一个页面。
// for (const x of 数组) ：依次取出数组里的每个元素，循环执行花括号里的代码。
for (const post of posts) {
  // 这篇文章的输出目录：dist/posts/<slug>/（对应的网址是 /posts/<slug>/）
  const outDir = join(DIST, "posts", post.slug);
  // 如果这篇文章是用独立文件夹存放的（比如 src/posts/hello/），
  // 先把文件夹里除 index.md 之外的附带文件（配图、子文件夹等）复制过去。
  // 这样正文里写的 ![说明](pic.jpg) 就能在 /posts/hello/pic.jpg 找到。
  if (post.assetsDir) {
    copyAssets(post.assetsDir, outDir);
  }
  // 生成 dist/posts/<slug>/index.html（放在复制之后，保证 index.html 永远是生成的网页）。
  // marked.parse(post.body) 负责把 Markdown 正文变成 HTML 片段。
  const pixelHeading = `<div class="pixel-only px-reading-head"><a href="/#pixel-posts">文章索引</a><time>${post.date}</time><h1>${post.title}</h1></div>`;
  writePage(outDir, post.title, pixelHeading + renderPost(post.body, post.assetsDir));
}

// 第二步：为每一个独立页面生成一个页面。
// 和文章唯一的区别是网址：独立页面不带 posts/ 这一层。
// 比如 src/pages/about.md 或 src/pages/about/index.md → dist/about/index.html → 网址 /about/
for (const page of pages) {
  const outDir = join(DIST, page.slug);
  // 独立页面同样支持用文件夹管理配图（比如 src/pages/about/index.md + 图片）
  if (page.assetsDir) {
    copyAssets(page.assetsDir, outDir);
  }
  writePage(outDir, page.title, marked.parse(page.body));
}

// 第三步：生成首页 dist/index.html。
// 首页用同一个模板，内容是两部分拼起来的：
// 第一屏（背景 + 头像 + 终端窗口）+ 下面的文章列表。
// 文章列表外面多包了一层 <section class="posts" id="posts">：
//   class="posts"  给 CSS 用：在首页上单独设置这一块的宽度和留白（style.css 第九部分）
//   id="posts"     第一屏底部"往下看文章"的提示链接指向 #posts，点了就滚动到这里
// 最外层的反引号 ` ` 是模板字符串（下面 console.log 那里有说明）。
writePage(
  DIST, // 直接写进 dist/ 文件夹（即 dist/index.html）
  "Xyanya's Blog", // 显示在浏览器标签页上的标题
  `${renderPixelHome()}
${renderProfile(profile)}
<section class="posts" id="posts">
${renderList(posts)}
</section>`,
);

// 把 src/static/ 里的所有文件原样复制到 dist/ 根目录
// （样式、图标、脚本、头像这些不需要加工、直接能用的文件）。
// 以后往 src/static/ 里加图片等新文件，不用再改这里。
cpSync(join(SRC, "static"), DIST, { recursive: true });
cpSync(join(SRC, "pixel", "assets"), join(DIST, "pixel"), { recursive: true });

// 把 KaTeX 自带的样式表和数学字体复制到 dist/katex/。
// layout.html 里用 <link rel="stylesheet" href="/katex/katex.min.css"> 引入它；
// 样式和字体都自带在网站里，不依赖外网 CDN，本地离线预览和线上访问都稳定。
copyKatexAssets();

// 在终端打印一行结果。反引号 ` ` 包起来的字符串叫"模板字符串"，
// 其中的 ${...} 会先求值再填进去。
console.log(`构建完成：${posts.length} 篇文章、${pages.length} 个独立页面 → ${DIST}/`);

// ---------- 4. 工具函数 ----------

// parseFrontMatter：把一个 Markdown 文件拆成"元信息"和"正文"。
// 这是一个通用功能：文章（src/posts/）、独立页面（src/pages/）
// 和个人信息（src/profile.md）都是这种格式，所以共用这一个函数。
//
// 文件格式：
//   ---
//   title: Hello, World      这部分叫 front matter（"前置信息"）
//   date: 2026-11-29         每行一个"键: 值"
//   ---
//
//   正文（Markdown）……       第二个 --- 之后的部分
//
// 参数：raw  = 文件的全部文本
//       file = 文件名，仅用于报错时告诉你是哪个文件出了问题
// 返回：{ title: "...", date: "...", body: "正文" }
function parseFrontMatter(raw, file) {
  // 兼容 Windows 的 CRLF 和 UTF-8 BOM，统一后再解析元信息与正文。
  raw = raw.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  // 用"正则表达式"把文本切成三段。正则写在两个 / 之间，逐段解释：
  //   ^            从文本的最开头开始匹配
  //   ---\n        第一行的 ---（\n 表示换行）
  //   ([\s\S]*?)   第 1 组：任意内容，也包括换行；*? 表示"尽量少匹配"
  //   \n---\n      结束的那行 ---
  //   ([\s\S]*)$   第 2 组：后面的全部内容（正文）；$ 表示到文本末尾
  // 小括号 () 会把匹配到的内容"捕获"出来。
  // 匹配成功得到数组：match[1] 是元信息，match[2] 是正文；失败得到 null。
  const match = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  // 没匹配到 = 文件开头没有 front matter。
  // throw 会带着这条错误信息中断整个构建。原则：错误要在构建时就暴露，
  // 不能等发布后才发现页面上写着 undefined。
  // 这里必须用反引号，${file} 才会被替换成真实文件名。
  if (!match) {
    throw new Error(`${file} 开头缺少 front matter（--- 包起来的区块）`);
  }
  // 逐行解析元信息，结果存进一个空对象。
  const meta = {};
  for (const line of match[1].split("\n")) {
    // 按冒号把这一行切开："title: Hello" → ["title", " Hello"]。
    // 左边的 [key, ...rest] 是"解构赋值"：第一项给 key，
    // 剩下的全部收进数组 rest。这样值里即使有冒号也不会被切断。
    const [key, ...rest] = line.split(":");
    // trim() 去掉首尾的空格。效果：meta.title = "Hello"
    meta[key.trim()] = rest.join(":").trim();
  }
  // 返回一个新对象。开头的 ...meta 是"展开"：把 meta 里的全部字段
  // 复制进来，再追加一个 body 字段。
  return { ...meta, body: match[2] };
}

// loadMarkdownDir：读取某个文件夹下的所有文章（或独立页面），整理成一个数组。
// 文章和独立页面都要做这件事，只有"哪些字段必须填"不同，所以抽成一个
// 共用的函数，免得同样的代码写两遍。
//
// 支持两种存放方式（可以混用）：
//   1. 文件夹形式（推荐，有配图时方便把文章和图片放在一起管理）：
//      src/posts/hello/index.md + 同一文件夹里的图片
//      → slug 取文件夹名 "hello"，assetsDir 记录 "src/posts/hello"
//   2. 单文件形式（纯文字文章也可以直接放一个 .md，不用建文件夹）：
//      src/posts/hello.md
//      → slug 取去掉 .md 的文件名 "hello"，assetsDir 为 null
//
// 参数：dir      = 要读取的文件夹，比如 "src/posts"
//       required = 必须填写的字段名组成的数组，比如 ["title", "date"]
// 返回：[ { title: "...", body: "...", slug: "...", assetsDir: "..." 或 null }, ... ]
function loadMarkdownDir(dir, required) {
  const items = [];
  // Set 是一种"不允许重复的集合"，用来登记已经出现过的 slug。
  // 如果同一目录下同时有 hello.md 和 hello/ 文件夹，立刻报错，避免它们互相覆盖。
  const seenSlugs = new Set();

  // withFileTypes: true 让 readdirSync 返回的对象带上文件类型信息，
  // 后面就能用 entry.isDirectory() / entry.isFile() 区分文件夹和普通文件。
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    // 跳过以点开头的隐藏文件 / 文件夹（例如系统的 .DS_Store）
    if (entry.name.startsWith(".")) {
      continue;
    }

    // 根据"文件夹"还是"单个 .md 文件"，确定三个信息：
    //   slug      用在网址里的短标识（例如 "hello" → 网址 /posts/hello/）
    //   mdPath    Markdown 正文文件的路径
    //   assetsDir 附带文件（图片等）所在的文件夹；单文件形式没有，记为 null
    let slug;
    let mdPath;
    let assetsDir;

    if (entry.isDirectory()) {
      slug = entry.name;
      assetsDir = join(dir, entry.name);
      mdPath = join(assetsDir, "index.md");
      // 文件夹形式规定正文文件必须叫 index.md；找不到就立刻报错提示。
      if (!existsSync(mdPath)) {
        throw new Error(
          `${assetsDir} 文件夹里缺少 index.md（用文件夹存放文章或页面时，正文文件名固定叫 index.md）`,
        );
      }
    } else if (entry.isFile() && entry.name.endsWith(".md")) {
      slug = basename(entry.name, ".md");
      assetsDir = null;
      mdPath = join(dir, entry.name);
    } else {
      // 直接散落在 src/posts/ 或 src/pages/ 里的非 .md 文件忽略不处理
      continue;
    }

    // 防止同名冲突：比如同时存在 hello.md 和 hello/ 文件夹。
    if (seenSlugs.has(slug)) {
      throw new Error(
        `${dir} 下出现重名："${slug}" 同时存在 ${slug}.md 和 ${slug}/ 文件夹，请只保留其中一个`,
      );
    }
    seenSlugs.add(slug);

    // 读出正文文件全文，拆成"元信息 + 正文"。
    // 把 mdPath 传给 parseFrontMatter，出错时能准确报出是哪个文件路径出了问题。
    const meta = parseFrontMatter(readFileSync(mdPath, "utf8"), mdPath);
    // 校验必填字段：缺了任何一个，生成的页面都会出现 undefined，
    // 所以直接报错并中断构建（错误原则同上：尽早暴露）。
    for (const key of required) {
      if (!meta[key]) {
        throw new Error(`${mdPath} 的 front matter 缺少 ${key}`);
      }
    }
    // 把整理好的对象放进结果数组。开头的 ...meta 是"展开"：
    // 把 meta 里的全部字段复制进来，再追加 slug 和 assetsDir 字段。
    items.push({ ...meta, slug, assetsDir });
  }

  return items;
}

// loadPosts：读取 src/posts/ 下所有文章。
// 文章必须有 title 和 date（首页的文章列表和排序都依赖这两个字段）。
function loadPosts() {
  return loadMarkdownDir(join(SRC, "posts"), ["title", "date"])
    // 按日期从新到旧排序。sort 需要一个"比较函数"：
    // 返回负数表示 a 排前面，正数表示 b 排前面。
    // 这里用 b 的日期减 a 的日期，所以日期更晚的（数值更大）排在前面。
    // new Date("2026-11-29") 把日期字符串变成可以做减法的时间数值。
    .sort((a, b) => new Date(b.date) - new Date(a.date));
}

// loadPages：读取 src/pages/ 下所有"独立页面"。
// 独立页面 = 不属于文章、不出现在首页文章列表里的普通页面，
// 比如"关于我"。它只需要有 title（用在这一页浏览器标签页的标题上）。
function loadPages() {
  const dir = join(SRC, "pages");
  // 还没建 pages 文件夹时，就当作"一个独立页面也没有"，返回空数组 []。
  // 这样一来，不写独立页面也完全可以正常构建。
  if (!existsSync(dir)) {
    return [];
  }
  return loadMarkdownDir(dir, ["title"]);
}

// loadProfile：读取 src/profile.md，也就是首页第一屏里显示的个人信息。
//   name        必须有（头像的文字描述、终端里显示的名字要用它）
//   avatar      可以不写（头像图片的路径；不写就不显示头像）
//   github      可以不写（GitHub 主页的完整网址；写了才有 GitHub 按钮）
//   greeting    可以不写（问候语；不写的话，标题位置显示 name）
//   background  可以不写（第一屏背景图的路径，比如 /bg.jpg；不写就用样式表里的渐变底色）
//   正文        可以不写（简要的自我介绍，Markdown 格式）
function loadProfile() {
  const file = "profile.md";
  const profile = parseFrontMatter(readFileSync(join(SRC, file), "utf8"), file);
  if (!profile.name) {
    throw new Error(`${file} 的 front matter 缺少 name`);
  }
  // 写了 background 时，顺便检查这张图片是不是真的存在（错误原则同上：构建时就暴露，
  // 不要等发布后才发现背景是空的）。
  // profile.background?.startsWith("/") 里的 ?. 叫"可选链"：
  // 没写 background 时 profile.background 是 undefined，普通写法 .startsWith 会报错，
  // 用 ?. 则直接得到 undefined（当作"条件不成立"），不会报错。
  // 以 / 开头的路径（比如 /bg.jpg）对应 src/static/ 里的同名文件，
  // 因为 src/static/ 会被原样复制到网站根目录。完整网址（http 开头）没法在构建时检查，跳过。
  if (profile.background?.startsWith("/")) {
    const image = join(SRC, "static", profile.background); // "src/static/bg.jpg"
    if (!existsSync(image)) {
      throw new Error(
        `${file} 的背景图不存在：${profile.background}。请把图片放进 src/static/（应该在 ${image}）`,
      );
    }
  }
  return profile;
}

// render：把模板里的 {{key}} 替换成真实的值——一个最简陋的"模板引擎"。
//   template = 模板全文
//   vars     = { 键: 值, ... } 要填进去的内容
function render(template, vars) {
  // 用 let 而不是 const，因为下面的循环会反复改写它。
  let html = template;
  // Object.entries(vars) 把对象变成 [键, 值] 组成的数组，
  // 再用解构赋值把每一对拆成 key 和 value。
  for (const [key, value] of Object.entries(vars)) {
    // 把所有的 {{key}} 换成 value。
    // `{{${key}}}` 是模板字符串的嵌套：先算出 ${key} 得到 title，
    // 整个字符串就是 "{{title}}"。
    // replaceAll 替换所有出现的位置（replace 只替换第一处）。
    // 第二个参数写成箭头函数 () => value，而不是直接传 value，是为了避开 JS 的一个小坑：
    // 直接传字符串时，JS 会把里面的 $$、$&、$`、$' 当成特殊指令解释（比如正文里写了 `$x$`
    // 时，末尾的 $` 会把模板前半段重复塞进正文！）。传函数则返回的字符串会原封不动地填入。
    html = html.replaceAll(`{{${key}}}`, () => value);
  }
  return html;
}

// writePage：套上模板，生成一个页面文件。文章、独立页面、首页都经由它输出。
//
// 参数：dir     = 输出到哪个文件夹（不存在会自动创建）
//       title   = 这一页的标题，填进模板的 {{title}}（显示在浏览器标签页上）
//       content = 这一页的正文 HTML，填进模板的 {{content}}
//
// 文件名固定用"文件夹 + index.html"，而不是"hello.html"：
//   dist/posts/hello/index.html → 网址是 /posts/hello/
// 服务器遇到文件夹会自动打开里面的 index.html，所以网址里不带 .html；
// 文章配图也会由下面的 copyAssets 复制到这个文件夹里，正文里直接写相对路径就能显示。
function writePage(dir, title, content) {
  // 这个文件夹（以及它的上级文件夹）可能还不存在，先建出来。
  mkdirSync(dir, { recursive: true });
  // 把生成的 HTML 写进文件。
  //   render(layout, …) 把模板里的 {{title}}、{{content}} 换成真实内容。
  //   第二个参数的写法叫"对象字面量"：直接写出一个 { 键: 值 } 的对象。
  //   键和变量同名时可以简写：{ title, content }
  //   等价于 { title: title, content: content }。
  writeFileSync(join(dir, "index.html"), render(layout, { title, homeAbout: dir === DIST ? '<a href="/about/">About</a>' : '', homeStyle: dir === DIST ? ' id="default-home-style"' : '', pixelNav: pages.map(page => `<a href="/${page.slug}/">${page.homeTitle || page.title}</a>`).join(""), content }));
}

// copyAssets：把文章（或独立页面）文件夹里的附带文件（图片、子文件夹等）复制到输出目录。
// 参数：from = 源文件夹，比如 "src/posts/hello"
//       to   = 输出文件夹，比如 "dist/posts/hello"
function copyAssets(from, to) {
  // 正文源文件的路径（例如 "src/posts/hello/index.md"），它会被转成 index.html，不需要原样发布出去
  const entry = join(from, "index.md");
  cpSync(from, to, {
    recursive: true, // 连同里面可能建的子文件夹（如 images/）一起复制
    // filter 会在复制每一个文件或文件夹前被调用：返回 true 才复制，返回 false 就跳过。
    // 这里跳过正文源文件 index.md，也跳过以点开头的隐藏文件（如 .DS_Store）。
    filter: (srcPath) => srcPath !== entry && !basename(srcPath).startsWith("."),
  });
}

// copyKatexAssets：把 KaTeX 自带的样式表和数学字体复制到 dist/katex/。
// katex.min.css 内部按相对路径 url(fonts/...) 查找字体，所以把 katex.min.css 和
// fonts/ 一起放进 dist/katex/ 下面，浏览器就能自动加载所有数学符号字体。
function copyKatexAssets() {
  const outDir = join(DIST, "katex");
  mkdirSync(outDir, { recursive: true });
  cpSync(join(KATEX_DIST, "katex.min.css"), join(outDir, "katex.min.css"));
  cpSync(join(KATEX_DIST, "fonts"), join(outDir, "fonts"), { recursive: true });
}

// Obsidian callout：首行给出类型与标题，后续引用行是 Markdown 正文。
function setupCallouts() {
  marked.use({ extensions: [{
    name: "callout",
    level: "block",
    tokenizer(src) {
      const header = /^ {0,3}>[ \t]*\[!([\w-]+)\]([+-]?)(?:[ \t]+([^\n]*))?[ \t]*(?:\n|$)/.exec(src);
      if (!header) return;
      const quoted = /^(?: {0,3}>[^\n]*(?:\n|$))*/.exec(src.slice(header[0].length))[0];
      const body = quoted.replace(/^ {0,3}>[ \t]?/gm, "");
      const type = header[1].toLowerCase();
      const title = header[3]?.trim() || (type === "question" ? "问题" : type);
      return {
        type: "callout", raw: header[0] + quoted, kind: type, fold: header[2],
        title: this.lexer.inline(title), tokens: this.lexer.blockTokens(body),
      };
    },
    renderer(token) {
      const title = this.parser.parseInline(token.title);
      const body = this.parser.parse(token.tokens);
      const attributes = `class="callout" data-callout="${token.kind}"`;
      if (token.fold) {
        const open = token.fold === "+" ? " open" : "";
        return `<details ${attributes}${open}><summary class="callout-title">${title}</summary>${body}</details>\n`;
      }
      return `<aside ${attributes}><div class="callout-title">${title}</div>${body}</aside>\n`;
    },
  }] });
}

// setupMath：给 marked 注册两个自定义扩展，让 Markdown 原生支持 LaTeX 数学公式。
// 之所以在 marked 解析阶段就拦截 $...$ 和 $$...$$，而不是等变成 HTML 之后再处理，
// 是为了避免公式里的 _、*、\\ 被 Markdown 误当成斜体或转义，同时代码块里的 $ 也不会被误判。
//
// 支持的写法：
//   行内公式：$E = mc^2$（$ 与公式内容之间不要留空格；普通美元符号写成 \$）
//   块级公式：单独占一行的 $$ ... $$（单行或多行都可以，会居中大号显示）
function setupMath() {
  // 1. 块级公式扩展：识别独占一块的 $$ ... $$
  const blockMath = {
    name: "blockMath",
    level: "block", // "block" 表示块级元素（像段落、代码块那样独立成块）
    // start 告诉 marked：如果前面正在读一段普通文字，后面哪个位置可能出现新的块级公式。
    // 只在新一行的开头找 $$（允许行首有 0~3 个空格，排除 $$$），避免误切行内代码里的 $$。
    start(src) {
      const match = src.match(/\n {0,3}\$\$(?!\$)/);
      return match ? match.index + 1 : undefined;
    },
    // tokenizer 负责从当前位置匹配并切出一整块 $$ ... $$。
    // 内容部分 ((?:\\\$|[^$]|\$(?!\$))+) 的意思：允许公式里写转义的 \$ 和单个 $，
    // 但一遇到成对的 $$ 就结束，避免把同一行里的两个 $$a$$ 和 $$b$$ 错误吞成一块。
    tokenizer(src) {
      const match = src.match(/^ {0,3}\$\$(?!\$)((?:\\\$|[^$]|\$(?!\$))+)\$\$[ \t]*(?:\r?\n|$)/);
      if (!match) return;
      const text = match[1].trim();
      if (!text) return; // 空的 $$ $$ 不当作公式
      return { type: "blockMath", raw: match[0], text };
    },
    // renderer 负责把切出来的公式文本交给 KaTeX 渲染成 HTML。
    //   displayMode: true  居中大号显示（块级公式样式）
    //   strict: false      允许在 \text{中文} 里直接写中文，不在终端打印多余警告
    renderer(token) {
      return katex.renderToString(token.text, { displayMode: true, strict: false }) + "\n";
    },
  };

  // 2. 行内公式扩展：识别嵌在句子里的 $...$（以及写在句子中间的 $$...$$）
  const inlineMath = {
    name: "inlineMath",
    level: "inline", // "inline" 表示行内元素（像加粗、链接那样嵌在一段文字里）
    // 告诉 marked 遇到 $ 时尝试用下面的 tokenizer 解析
    start(src) {
      return src.indexOf("$");
    },
    tokenizer(src) {
      // 先看是不是嵌在句子里的 $$...$$（比如 "公式 $$a$$ 和 $$b$$"；同样不跨反引号 `，避免误吃行内代码里的 $$）
      const displayMatch = src.match(/^\$\$(?!\$)((?:\\\$|[^$`]|\$(?!\$))+)\$\$(?!\$)/);
      if (displayMatch) {
        const text = displayMatch[1].trim();
        if (text) {
          return { type: "inlineMath", raw: displayMatch[0], text, displayMode: true };
        }
      }
      // 再看普通的行内公式 $...$。正则规则与 GitHub / Obsidian 保持一致，尽量不误伤普通价格和代码：
      //   ^\$(?!\$|\s)                   开头必须是单个 $，且紧跟的不能是空格（避免 "$ 5"）
      //   ((?:\\.|[^$\\\n`])*?(?<!\s))   公式内容：支持内部转义 \$，不跨换行和反引号 `（避免未闭合的 $10 吞掉后面 `$x$` 里的 $），结尾不能是空格
      //   \$(?![0-9])                    结束的 $ 后面不能紧跟数字（避免 "价格$5,$10" 被误判）
      const inlineMatch = src.match(/^\$(?!\$|\s)((?:\\.|[^$\\\n`])*?(?<!\s))\$(?![0-9])/);
      if (!inlineMatch) return;
      return { type: "inlineMath", raw: inlineMatch[0], text: inlineMatch[1], displayMode: false };
    },
    renderer(token) {
      return katex.renderToString(token.text, {
        displayMode: token.displayMode,
        strict: false,
      });
    },
  };

  // 把两个扩展注册到 marked 里，之后全站所有的 marked.parse() 都会自动支持公式
  marked.use({ extensions: [blockMath, inlineMath] });
}

// Obsidian 的图片嵌入复用 marked 原有的图片渲染器。
function setupWikiImages() {
  marked.use({ extensions: [{
    name: "wikiImage",
    level: "inline",
    start(src) { return src.indexOf("![["); },
    tokenizer(src) {
      const match = /^!\[\[([^\]\n|]+?\.(?:avif|bmp|gif|ico|jpe?g|png|svg|webp))(?:\|([^\]\n]*))?\]\]/i.exec(src);
      if (!match) return;
      const href = match[1].trim().split("/").map(encodeURIComponent).join("/");
      const text = match[2] || basename(match[1]);
      return { type: "image", raw: match[0], href, text, tokens: [{ type: "text", raw: text, text }] };
    },
  }] });
}

function resolvePostImage(token, assetsDir) {
  if (token.type !== "image") return;
  const href = token.href;
  if (/^(?:[a-z][\w+.-]*:|[/?#])/i.test(href)) return;
  const path = href.split(/[?#]/, 1)[0];
  if (path.includes("/") || path.includes("\\")) return;
  let name;
  try { name = decodeURIComponent(path); } catch { name = path; }
  if (name.includes("/") || name.includes("\\") || name === "." || name === "..") return;
  // 兼容早期文章把配图直接放在 index.md 旁边的写法。
  if (assetsDir && !existsSync(join(assetsDir, "attachment", name)) && existsSync(join(assetsDir, name))) return;
  token.href = `attachment/${href}`;
}

// 只把文章正文的章节标题加入目录，引用和代码示例里的标题不算章节。
function renderPost(markdown, assetsDir) {
  const tokens = marked.lexer(markdown);
  marked.walkTokens(tokens, token => resolvePostImage(token, assetsDir));
  // Markdown 的软换行可能把单独一行的图片和前文放在同一个段落。
  marked.walkTokens(tokens, block => {
    if (block.type !== "paragraph") return;
    const parts = block.tokens;
    for (const [index, image] of parts.entries()) {
      if (image.type !== "image") continue;
      const before = parts[index - 1];
      const after = parts[index + 1];
      const startsLine = !before || before.type === "br" || /\n[^\S\n]*$/.test(before.raw);
      const endsLine = !after || after.type === "br" || /^[^\S\n]*\n/.test(after.raw);
      if (startsLine && endsLine) {
        const html = marked.Parser.parseInline([image]).replace("<img ", '<img class="post-image" ');
        parts[index] = { type: "html", raw: image.raw, text: html, block: false };
      }
    }
  });
  const headings = [];
  let hasLab = false;
  for (const [index, token] of tokens.entries()) {
    // 独立段落中的实验标记，代码示例和引用保持原样。
    const lab = token.type === 'paragraph' && /^::(coin|vi|vi-step)$/.exec(token.text.trim());
    if (lab) {
      hasLab = true;
      const hint = { coin: '比较硬币的先验与后验', vi: '比较双峰后验与高斯近似', 'vi-step': '观察变分推断的优化过程' }[lab[1]];
      const text = `<div class="math-lab" data-lab="${lab[1]}">${hint}（请启用 JavaScript）</div>`;
      tokens[index] = { type: 'html', raw: token.raw, text, block: true };
      continue;
    }
    if (token.type !== "heading") continue;
    const id = `post-section-${headings.length + 1}`;
    const html = marked.parser([token]).replace(`<h${token.depth}>`, `<h${token.depth} id="${id}">`);
    tokens[index] = { type: "html", raw: token.raw, text: html, block: true };
    headings.push({ id, depth: token.depth, label: headingLabel(token.tokens) });
  }
  let body = marked.parser(tokens);
  if (hasLab) {
    // 优先使用笔记自带的脚本，其他文章可复用唯一一份实验脚本。
    let src = './math-lab.js';
    let labDir = assetsDir;
    if (!assetsDir || !existsSync(join(assetsDir, 'math-lab.js'))) {
      const owners = posts.filter(p => p.assetsDir && existsSync(join(p.assetsDir, 'math-lab.js')));
      if (owners.length !== 1) throw new Error('无法确定交互实验脚本，请在笔记目录放置 math-lab.js');
      labDir = owners[0].assetsDir;
      src = `/posts/${encodeURIComponent(owners[0].slug)}/math-lab.js`;
    }
    const version = createHash('sha256').update(readFileSync(join(labDir, 'math-lab.js'))).digest('hex').slice(0, 12);
    body += `<script defer src="${src}?v=${version}"></script>`;
  }
  if (!headings.length) return body;

  const ancestors = [];
  const links = headings.map(({ id, depth, label }) => {
    while (ancestors.length && ancestors.at(-1).depth >= depth) ancestors.pop();
    const parent = ancestors.at(-1)?.id ?? "";
    const level = ancestors.length;
    ancestors.push({ id, depth });
    return `<a href="#${id}" data-parent="${parent}" style="--level: ${level}">${label}</a>`;
  }).join("\n");
  return `<div class="post-layout"><nav class="post-toc" aria-label="文章目录"><strong>文章目录</strong>${links}</nav><article>${body}</article></div><script defer src="/post-toc.js"></script>`;
}

function headingLabel(tokens) {
  return tokens.map(token => {
    if (token.type === "html") return "";
    if (token.type === "br") return " ";
    if (token.tokens) return headingLabel(token.tokens);
    return (token.text ?? token.raw).replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  }).join("");
}

// renderProfile：生成首页"第一屏"的 HTML 片段，放在首页最上面。
// 生成的结构（缩进表示嵌套；class 名是留给 CSS 用的钩子，对应 style.css 第九部分）：
//   <section class="hero" style="--hero-image: url('/bg.jpg')">
//     │                                            整个第一屏。写了 background 才有 style 这段：
//     │                                            它给 CSS 变量 --hero-image 赋值，把背景图"告诉"样式表
//     ├── <div class="hero-inner">                 中间的内容
//     │   ├── <img class="avatar" …>                 头像
//     │   └── <div class="terminal">                 终端窗口
//     │       ├── <div class="terminal-bar">           标题栏
//     │       │   ├── <span class="dot dot-red"></span>  小圆点（dot-yellow、dot-green 同理）
//     │       │   └── <span class="terminal-title">xyanya-profile.sh</span>
//     │       └── <div class="terminal-body">          窗口里的内容，从上到下一行一行
//     │           ├── <p class="terminal-path">~/blog</p>
//     │           ├── <p class="terminal-prompt">…</p>  提示符 + 命令 + 光标
//     │           ├── <div class="terminal-output">     自我介绍
//     │           │     <h1>问候语</h1> + 若干 <p>       （profile.md 的正文，Markdown 转成的 HTML）
//     │           └── <div class="badges">             链接按钮
//     │                 <a class="badge" href="…">…</a>  （GitHub：章鱼猫图标 + 文字）
//     └── <a class="scroll-hint" href="#posts">…</a>    屏幕底部"往下看文章"的提示
//   </section>
function renderProfile(profile) {
  // 三元运算符：写了 avatar 才生成 <img>，否则是空字符串（不显示头像）。
  // alt 是图片的文字描述：图片加载失败时显示，读屏器也会读它。
  const avatar = profile.avatar
    ? `<img class="avatar" src="${profile.avatar}" alt="${profile.name}’s portrait">`
    : "";
  // 同理：写了 github（完整网址）才生成按钮，否则是空字符串。
  // 按钮的内容 = 图标 + 文字 "GitHub"。两者之间不用加空格，间距由 CSS 负责。
  const github = profile.github
    ? `<a class="badge" href="${profile.github}">${githubIcon}GitHub</a>`
    : "";
  // 装按钮的容器。一个按钮都没有时不生成，否则会留下一个空盒子占地方。
  // 条件 profile.github 成立（非空字符串）才有这一段。
  // 开头的 \n 和空格是换行 + 缩进，只是为了让生成的 HTML 源码更好读。
  const badges = github ? `\n    <div class="badges">${github}</div>` : "";
  // 终端里显示的名字，模仿"用户名@主机名"的写法：profile@xyanya。
  // toLowerCase() 把名字转成小写（终端里的主机名习惯用小写）。
  const host = profile.name.toLowerCase();
  // 背景图：写了 background（图片路径）才生成 style 属性，例如：
  //     style="--hero-image: url('/bg.jpg')"
  // 它的意思是给 CSS 变量 --hero-image 赋值，样式表里用 var(--hero-image) 取用。
  // 没写 background 就是空字符串 → style 属性整个不出现，CSS 改用兜底的渐变底色。
  const background = profile.background
    ? ` style="--hero-image: url('${profile.background}')"`
    : "";
  // 标题处显示问候语 greeting；没写 greeting 就退回显示名字。
  // || 是"逻辑或"：左边有内容就用左边，左边是空字符串（没写）时用右边。
  const heading = profile.greeting || profile.name;
  // 返回拼好的 HTML。marked.parse(profile.body) 把正文从 Markdown 变成 HTML 片段，
  // 它的前后各留了一点空白，只是为了生成出来的源码有缩进、好读。
  return `<section class="hero"${background}>
  <div class="hero-inner">
    ${avatar}
    <div class="terminal">
      <div class="terminal-bar">
        <span class="dot dot-red"></span><span class="dot dot-yellow"></span><span class="dot dot-green"></span>
        <span class="terminal-title">${host}-profile.sh</span>
      </div>
      <div class="terminal-body">
        <p class="terminal-path">~/blog</p>
        <p class="terminal-prompt"><span class="prompt-user">profile@${host}</span><span class="prompt-sym">:~$</span> <span class="typed">cat profile.md</span><span class="cursor"></span></p>
        <div class="terminal-output">
          <h1>${heading}</h1>
${marked.parse(profile.body)}        </div>${badges}
      </div>
    </div>
  </div>
  <a class="scroll-hint" href="#posts">Browse posts<span class="arrow">↓</span></a>
</section>`;
}

// 时间线内容只从 src/pixel/timeline.md 读取，浏览器脚本负责绘制和动画。
function renderTimeline() {
  const file = join(SRC, 'pixel', 'timeline.md');
  const raw = readFileSync(file, 'utf8').replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const { title = 'Timeline', start, body } = parseFrontMatter(raw, file);
  const fail = message => { throw new Error(`${file}：${message}`); };
  function date(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) ||
        new Date(value).toISOString().slice(0, 10) !== value) fail(`无效日期 ${value}，请写 YYYY-MM-DD`);
    return value;
  }
  const data = { start: date(start), limbs: [], vines: [], marks: [] };
  if (Date.parse(start) >= Date.now()) fail('起始日期必须早于当前时间');
  let section, parent;
  const text = body.replace(/<!--[\s\S]*?-->/g, '');
  for (const block of text.split(/^(?=#{1,3}\s)/m)) {
    if (!block.trim()) continue;
    const [heading, ...lines] = block.trim().split('\n');
    const match = /^(#{1,3})\s+(.+)$/.exec(heading);
    if (!match) fail(`请检查标题 ${heading}`);
    const level = match[1].length;
    const name = match[2].trim();
    const description = lines.join('\n').trim();
    if (level === 1) {
      if (!['Chapters', 'Habits'].includes(name)) fail(`未知分区 ${name}`);
      section = name;
      parent = null;
      continue;
    }
    if (!section) fail(`请在 ${heading} 前添加 # Chapters 或 # Habits`);
    const [label, ...rest] = name.split('|').map(value => value.trim());
    const caption = rest.join(' | ');
    if (level === 2 && section === 'Chapters') {
      const [range, ...intro] = description.split('\n');
      const period = /^(\S+?)\s*~\s*([^\s|]+)(?:\s*\|\s*(.+))?$/.exec(range);
      if (!period) fail(`${name} 下需填写 YYYY-MM-DD ~ YYYY-MM-DD 或 YYYY-MM-DD ~ now`);
      const [, from, end, span] = period;
      if (date(from) < start || (end === 'now' ? Date.parse(from) > Date.now() : date(end) < from)) fail(`${name} 的日期范围不正确`);
      parent = { key: `chapter-${data.limbs.length}`, name, start: from, end,
        span: span || `${from} – ${end}`, blurb: intro.join('\n').trim(), leaves: [] };
      data.limbs.push(parent);
    } else if (level === 2) {
      if (!label || data.vines.some(v => v.label === label)) fail(`习惯标签为空或重复：${label}`);
      parent = { label, title: caption || label, text: description };
      data.vines.push(parent);
    } else if (!parent) {
      fail(`${heading} 需要归属一个二级标题`);
    } else if (section === 'Chapters') {
      parent.leaves.push({ year: caption ? label : '', title: caption || name, text: description });
    } else {
      if (!caption || date(label) < start || Date.parse(label) > Date.now()) fail(`请检查里程碑日期和标题：${name}`);
      data.marks.push({ vine: parent.label, date: label, title: caption, text: description });
    }
  }
  if (!data.limbs.length) return '';
  data.marks.sort((a, b) => a.date.localeCompare(b.date));
  return render(readTemplate('pixel', 'timeline.html'), {
    year: start.slice(0, 4),
    title: title.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;'),
    data: JSON.stringify(data).replaceAll('<', '\\u003c'),
  });
}

// 像素首页
function renderPixelHome() {
  const template = readTemplate("pixel", "home.html");
  const avatar = profile.avatar === "/avatar.png" ? "/pixel/avatar.png" : profile.avatar;
  const portrait = avatar ? `<figure class="avatar"><figcaption class="avatar-head">${profile.name}</figcaption><div class="avatar-screen"><img src="${avatar}" alt="${profile.name}’s portrait" width="128" height="128"></div></figure>` : "";
  const facts = ['Work', 'Learning', 'Gaming', 'Thinking'].map(label => {
    const text = (profile[label.toLowerCase()] || '').replaceAll('&', '&amp;').replaceAll('<', '&lt;');
    return `<div><dt>${label}</dt><dd>${text}</dd></div>`;
  }).join('');
  const rows = posts.map(post =>
    `<a href="/posts/${post.slug}/"><span class="cur" aria-hidden="true">&gt;</span><span class="name">${post.homeTitle || post.title}</span><time class="what">${post.date}</time></a>`
  ).join("");
  const timeline = renderTimeline();
  return render(template, { portrait, timeline, greeting: profile.greeting || profile.name,
    nav: pages.filter(page => page.slug !== 'about').map(page => `<a href="/${page.slug}/">${page.homeTitle || page.title}</a>`).join(""),
    intro: marked.parse(profile.body), facts, rows, updated: profile.updated ? `Updated ${profile.updated}` : '' });
}

// renderList：生成首页用的"文章列表"HTML 片段。
function renderList(posts) {
  // 把每篇文章变成一行 <li>…</li>，再用换行符 \n 把它们连成一个大字符串。
  //   <a href="/posts/…/">  文章标题，点击进入文章页
  //   <time>                日期。<time> 是表示时间的"语义化"标签
  const items = posts
    .map(
      (p) =>
        `  <li><a href="/posts/${p.slug}/">${p.homeTitle || p.title}</a> <time>${p.date}</time></li>`,
    )
    .join("\n");
  // 包进 <ul> 列表标签后返回。class="post-list" 是留给 CSS 用的"钩子"，
  // style.css 里 .post-list 开头的规则专门负责这个列表的样式。
  return `<ul class="post-list">\n${items}\n</ul>`;
}
