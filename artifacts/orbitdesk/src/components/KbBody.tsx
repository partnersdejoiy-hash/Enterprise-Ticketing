import { Fragment, type ReactNode } from "react";

/**
 * Renders a knowledge article. Supports a small, safe subset of markdown:
 * "## heading", "### heading", "| table | rows |", "![alt](src)" images,
 * "- " bullets, "1. " numbered steps, "**bold**" and "[text](url)" links.
 * Anything else renders as plain paragraphs, so older plain-text articles
 * look the same as before. No HTML is ever injected.
 */

// images only from this site or Unsplash; links only http(s), site paths or mailto
const safeImg = (src: string) => /^\/[\w\-./]+$/.test(src) || /^https:\/\/images\.unsplash\.com\//.test(src);
const safeHref = (href: string) => /^(https?:\/\/|\/(?!\/)|mailto:)/.test(href);

function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1]) out.push(<strong key={m.index}>{m[1]}</strong>);
    else if (safeHref(m[3])) out.push(<a key={m.index} href={m[3]} className="kb-link">{m[2]}</a>);
    else out.push(m[2]);
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const cells = (row: string) => row.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
const isDivider = (row: string) => /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?$/.test(row.trim());

export function KbBody({ content, className = "" }: { content: string; className?: string }) {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const t = line.trim();
    if (!t) { i++; continue; }

    if (t.startsWith("|")) {
      const rows: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) rows.push(lines[i++]);
      const body = rows.filter((r) => !isDivider(r));
      const [head, ...rest] = body;
      blocks.push(
        <div key={`t${i}`} className="kb-table-wrap">
          <table className="kb-table">
            <thead><tr>{cells(head).map((c, n) => <th key={n} scope="col">{inline(c)}</th>)}</tr></thead>
            <tbody>
              {rest.map((r, n) => (
                <tr key={n}>
                  {cells(r).map((c, k) =>
                    k === 0 ? <th key={k} scope="row">{inline(c)}</th> : <td key={k} data-label={cells(head)[k] ?? ""}>{inline(c)}</td>,
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }
    const img = t.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/);
    if (img) {
      if (safeImg(img[2])) {
        blocks.push(
          <figure key={`i${i}`} className="kb-figure">
            <img src={img[2]} alt={img[1]} loading="lazy" />
            {img[1] && <figcaption>{img[1]}</figcaption>}
          </figure>,
        );
      }
      i++;
      continue;
    }
    if (t.startsWith("### ")) { blocks.push(<h3 key={`h${i}`} className="kb-h3">{inline(t.slice(4))}</h3>); i++; continue; }
    if (t.startsWith("## ")) { blocks.push(<h2 key={`h${i}`} className="kb-h2">{inline(t.slice(3))}</h2>); i++; continue; }
    if (/^[-•] /.test(t)) {
      const items: string[] = [];
      while (i < lines.length && /^[-•] /.test(lines[i].trim())) items.push(lines[i++].trim().slice(2));
      blocks.push(<ul key={`u${i}`} className="kb-ul">{items.map((it, n) => <li key={n}>{inline(it)}</li>)}</ul>);
      continue;
    }
    if (/^\d+\. /.test(t)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\. /.test(lines[i].trim())) items.push(lines[i++].trim().replace(/^\d+\. /, ""));
      blocks.push(<ol key={`o${i}`} className="kb-ol">{items.map((it, n) => <li key={n}>{inline(it)}</li>)}</ol>);
      continue;
    }
    const para: string[] = [lines[i++].trim()]; // always consume one line, so odd input can't stall the loop
    while (i < lines.length && lines[i].trim() && !/^(\||!\[|##|[-•] |\d+\. )/.test(lines[i].trim())) para.push(lines[i++].trim());
    blocks.push(<p key={`p${i}`} className="kb-p">{para.map((p, n) => <Fragment key={n}>{n > 0 && <br />}{inline(p)}</Fragment>)}</p>);
  }
  return <div className={`kb-body ${className}`}>{blocks}</div>;
}
