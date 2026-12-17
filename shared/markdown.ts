import MarkdownIt from 'markdown-it'

// HTML과 외부 이미지 로딩을 허용하지 않고 Markdown으로부터만 HTML을 생성합니다.
const renderer = new MarkdownIt({ html: false, linkify: false, breaks: true }).disable('image')
export function renderReportMarkdown(markdown: string) { return renderer.render(markdown) }
