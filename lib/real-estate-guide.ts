import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";

export type GuideArticle = {
  number: number;
  title: string;
  slug: string;
  body: string;
  excerpt: string;
  searchText: string;
};

function plainText(markdown: string) {
  return markdown
    .replace(/<!--[^]*?-->/g, " ")
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[`*_>#|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractExcerpt(markdown: string) {
  const paragraph = markdown.split(/\n\s*\n/).find((block) => {
    const trimmed = block.trim();
    return trimmed && !trimmed.startsWith("|") && !/^[-*+]\s/.test(trimmed) && !/^\d+\.\s/.test(trimmed) && !trimmed.startsWith(">") && !trimmed.startsWith("#");
  });
  const text = plainText(paragraph || markdown);
  return text.length > 230 ? `${text.slice(0, 227).trimEnd()}...` : text;
}

function parseGuide(source: string): GuideArticle[] {
  const headings = [...source.matchAll(/^##\s+(.+)\s*$/gm)];
  const articles: GuideArticle[] = [];

  headings.forEach((heading, index) => {
    const title = heading[1].trim();
    if (title.toLowerCase() === "table of contents") return;
    const start = (heading.index ?? 0) + heading[0].length;
    const end = headings[index + 1]?.index ?? source.length;
    const section = source.slice(start, end).trim();
    const slugMatch = section.match(/^<!--\s*slug:\s*([a-z0-9-]+)\s*-->/i);
    if (!slugMatch) return;
    const body = section.slice(slugMatch[0].length).trim();
    const number = Number(title.match(/^(\d+)\./)?.[1] || articles.length + 1);
    articles.push({ title, slug: slugMatch[1], number, body, excerpt: extractExcerpt(body), searchText: plainText(body).toLowerCase() });
  });

  if (!articles.length) throw new Error("The real estate guide has no articles with slug markers.");
  return articles;
}

const guideSource = readFileSync(join(process.cwd(), "COMPONENT_REQUIREMENTS.md"), "utf8");
const articles = parseGuide(guideSource);

export function getGuideArticles() {
  return articles;
}

export function getGuideArticle(slug: string) {
  return articles.find((article) => article.slug === slug);
}
