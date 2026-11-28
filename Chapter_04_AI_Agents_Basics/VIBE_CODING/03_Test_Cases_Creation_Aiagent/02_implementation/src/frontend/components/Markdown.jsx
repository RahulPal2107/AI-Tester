import React from 'react';

// Minimal, safe Markdown renderer (headings, tables, lists, quotes, bold/code). No raw HTML is ever injected.
const inline = (s) => s.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((p, i) =>
  p.startsWith('**') && p.endsWith('**') && p.length > 4 ? <strong key={i}>{p.slice(2, -2)}</strong>
    : p.startsWith('`') && p.endsWith('`') && p.length > 2 ? <code key={i}>{p.slice(1, -1)}</code> : p);

const cells = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());

export default function Markdown({ text }) {
  const lines = text.split('\n');
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^\s*\|/.test(l) && /^\s*\|?[\s:|-]+\|[\s:|-]*$/.test(lines[i + 1] || '')) {
      const head = cells(l); const rows = []; i += 2;
      while (i < lines.length && /^\s*\|/.test(lines[i])) rows.push(cells(lines[i++]));
      i--;
      out.push(<div className="tbl" key={out.length}><table><thead><tr>{head.map((h, k) => <th key={k}>{inline(h)}</th>)}</tr></thead>
        <tbody>{rows.map((r, a) => <tr key={a}>{r.map((c, k) => <td key={k}>{inline(c)}</td>)}</tr>)}</tbody></table></div>);
    } else if (/^#{1,6}\s/.test(l)) {
      const n = l.match(/^#+/)[0].length; const H = `h${Math.min(n + 1, 6)}`;
      out.push(<H key={out.length}>{inline(l.replace(/^#+\s*/, ''))}</H>);
    } else if (/^\s*[-*]\s/.test(l)) {
      const items = [];
      while (i < lines.length && /^\s*[-*]\s/.test(lines[i])) items.push(lines[i++].replace(/^\s*[-*]\s/, ''));
      i--;
      out.push(<ul key={out.length}>{items.map((t, k) => <li key={k}>{inline(t)}</li>)}</ul>);
    } else if (/^>\s?/.test(l)) {
      out.push(<blockquote key={out.length}>{inline(l.replace(/^>\s?/, ''))}</blockquote>);
    } else if (/^---+\s*$/.test(l)) {
      out.push(<hr key={out.length} />);
    } else if (l.trim()) {
      out.push(<p key={out.length}>{inline(l)}</p>);
    }
  }
  return <div className="md">{out}</div>;
}
