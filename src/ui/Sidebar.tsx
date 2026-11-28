import { useMemo, useState } from 'react';
import { CHAPTERS, TOPICS } from '../data/topics';
import { useLab } from '../store/lab';

export function Sidebar() {
  const topicId = useLab((s) => s.topicId);
  const view = useLab((s) => s.view);
  const completed = useLab((s) => s.completed);
  const collapsed = useLab((s) => s.collapsed);
  const setTopic = useLab((s) => s.setTopic);
  const toggleChapter = useLab((s) => s.toggleChapter);
  const setView = useLab((s) => s.setView);
  const [q, setQ] = useState('');
  const done = TOPICS.filter((t) => completed[t.id]).length;
  const pct = Math.round((done / TOPICS.length) * 100);
  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return null;
    return TOPICS.filter(
      (t) => t.title.toLowerCase().includes(s) || t.intro.toLowerCase().includes(s) || t.definitions.some((d) => d.term.toLowerCase().includes(s)),
    );
  }, [q]);

  const item = (t: (typeof TOPICS)[number], i: number) => (
    <button
      type="button"
      key={t.id}
      className={`topic ${t.id === topicId && view === 'topic' ? 'active' : ''} ${completed[t.id] ? 'done' : ''}`}
      onClick={() => setTopic(t.id)}
    >
      <span className="topic-num">{completed[t.id] ? '✓' : i + 1}</span>
      <span className="topic-icon">{t.icon}</span>
      <span className="topic-title">{t.title}</span>
    </button>
  );

  return (
    <aside className="sidebar">
      <div className="search">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search topics…  (e.g. focus)" />
        {q && (
          <button type="button" onClick={() => setQ('')} aria-label="Clear search">
            ×
          </button>
        )}
      </div>
      <div className="progress">
        <div className="progress-row">
          <span>Your progress</span>
          <b>
            {done}/{TOPICS.length}
          </b>
        </div>
        <div className="bar">
          <i style={{ width: `${pct}%` }} />
        </div>
      </div>
      <nav className="toc">
        {filtered ? (
          <div className="chapter">
            <div className="chapter-title static">Search results ({filtered.length})</div>
            {filtered.map((t) => item(t, TOPICS.indexOf(t)))}
            {filtered.length === 0 && <p className="muted pad">No topic matches “{q}”.</p>}
          </div>
        ) : (
          CHAPTERS.map((c) => {
            const list = TOPICS.filter((t) => t.chapter === c.id);
            const cdone = list.filter((t) => completed[t.id]).length;
            const open = !collapsed[c.id];
            return (
              <div className="chapter" key={c.id}>
                <button type="button" className="chapter-title" onClick={() => toggleChapter(c.id)}>
                  <span>{open ? '▾' : '▸'}</span>
                  <span className="ct">{c.title}</span>
                  <span className={`chip ${cdone === list.length ? 'chip-done' : ''}`}>
                    {cdone}/{list.length}
                  </span>
                </button>
                {open && list.map((t) => item(t, TOPICS.indexOf(t)))}
              </div>
            );
          })
        )}
      </nav>
      <button type="button" className={`library-btn ${view === 'library' ? 'active' : ''}`} onClick={() => setView(view === 'library' ? 'topic' : 'library')}>
        🧰 Equipment Library
      </button>
    </aside>
  );
}
