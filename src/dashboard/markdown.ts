/** The editor is careful with every sign that could mean something. This takes back what the rest of Supportium reads as plain text. */
export const plainMarkdown = (s: string) =>
  s
    .split(/(```[\s\S]*?```)/)
    .map((part, i) => (i % 2 ? part : part
      .replace(/^(?:&nbsp;|\u00a0)[ \t]*$/gm, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
      .replace(/(\w)\\_(?=\w)/g, '$1_')
      .replace(/\\\[([^[\]\\\n]*)\\\](?!\()/g, '[$1]')))
    .join('')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
