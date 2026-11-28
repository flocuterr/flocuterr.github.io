import {
  readdirSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  rmSync,
  cpSync,
} from "node:fs";
import { join, basename } from "node:path";
import { marked } from "marked";

const SRC = "src";
const DIST = "dist";

// ---------- 主流程 ----------

const layout = readFileSync(join(SRC, "layout.html"), "utf8");

rmSync(DIST, { recursive: true, force: true }); // 先清掉上次的产物
mkdirSync(DIST, { recursive: true });

const posts = loadPosts();

// 每篇文章 → dist/posts/<slug>/index.html
for (const post of posts) {
  const html = render(layout, {
    title: post.title,
    content: marked.parse(post.body),
  });
  const dir = join(DIST, "posts", post.slug);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "index.html"), html);
}

// 首页 → dist/index.html
writeFileSync(
  join(DIST, "index.html"),
  render(layout, {
    title: "Xyanya's Blog",
    content: renderList(posts),
  }),
);

cpSync(join(SRC, "style.css"), join(DIST, "style.css"));

console.log(`构建完成：${posts.length} 篇文章 → ${DIST}/`);

// ---------- 工具函数 ----------

// 把文章原文拆成「元信息」和「正文」两部分
function parsePost(raw, file) {
  const match = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!match) {
    throw new Error("文章开头缺少 front matter（--- 包起来的区块）");
  }
  const meta = {};
  for (const line of match[1].split("\n")) {
    const [key, ...rest] = line.split(":");
    meta[key.trim()] = rest.join(":").trim();
  }
  for (const key of ["title", "date"]) {
    if (!meta[key]) {
      throw new Error("${file} 的 front matter 缺少 ${key}");
    }
  }
  return { ...meta, body: match[2] };
}

// 读取 src/posts/ 下所有 .md 文件，文件名作为 slug（也就是 URL 的一部分）
function loadPosts() {
  const dir = join(SRC, "posts");
  return readdirSync(dir)
    .filter((file) => file.endsWith(".md"))
    .map((file) => ({
      ...parsePost(readFileSync(join(dir, file), "utf8"), file),
      slug: basename(file, ".md"), // "hello.md" → "hello"
    }))
    .sort((a, b) => new Date(b.date) - new Date(a.date)); // 新文章排前面
}

// 把模板里的 {{key}} 替换成实际的值
function render(template, vars) {
  let html = template;
  for (const [key, value] of Object.entries(vars)) {
    html = html.replaceAll(`{{${key}}}`, value);
  }
  return html;
}

// 生成首页的文章列表
function renderList(posts) {
  const items = posts
    .map(
      (p) =>
        `  <li><a href="/posts/${p.slug}/">${p.title}</a> <time>${p.date}</time></li>`,
    )
    .join("\n");
  return `<ul class="post-list">\n${items}\n</ul>`;
}
