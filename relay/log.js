/* The log of who sent what, kept as log.json and shown as the front page (README.md) of the recordings repository */
const name = w => w.split('-').map(x => x.charAt(0).toUpperCase() + x.slice(1)).join(' ');
const uk = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' });
const mb = n => n < 1048576 ? 'under 1 MB' : Math.round(n / 1048576) + ' MB';
const PHONE = { single: 'One phone', first: '1st of two', second: '2nd of two', mixed: 'Both', unknown: 'Not noted' };

export function page(log) {
  const people = new Map();
  for (const e of log) {
    const p = people.get(e.who) || { videos: 0, data: 0, days: new Set(), last: '' };
    e.kind === 'camera' ? p.videos++ : p.data++;
    p.days.add(day.format(new Date(e.sent))); if (e.sent > p.last) p.last = e.sent;
    people.set(e.who, p);
  }
  const who = [...people].sort((a, b) => a[1].last < b[1].last ? 1 : -1);
  const sends = [...log].sort((a, b) => a.sent < b.sent ? 1 : -1).slice(0, 200);
  return `# Who has sent recordings to Oche

This updates itself each time someone sends something. Names are the ones people typed when they joined. Times are UK time.

| Who | Videos | Test data | Different days | Last sent |
|---|---|---|---|---|
${who.map(([w, p]) => `| **${name(w)}** | ${p.videos} | ${p.data} | ${p.days.size} | ${uk.format(new Date(p.last))} |`).join('\n')}

## Everything sent${log.length > sends.length ? ` (latest ${sends.length} of ${log.length})` : ''}

| When | Who | What | Size | Phone |
|---|---|---|---|---|
${sends.map(e => `| ${uk.format(new Date(e.sent))} | ${name(e.who)} | ${e.kind === 'camera' ? 'Video' : 'Test data'} | ${mb(e.size)} | ${PHONE[e.phone] || PHONE.unknown} |`).join('\n')}
`;
}
