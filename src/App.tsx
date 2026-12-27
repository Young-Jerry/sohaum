import { useEffect, useState } from 'react'
import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { ArrowDownRight, ArrowRight, BookMarked, BookOpen, Brain, ChartNoAxesCombined, Compass, FileText, FlaskConical, Landmark, Menu, Sigma, X, LockKeyhole, Milestone, Search, type LucideIcon } from 'lucide-react'
import { useArchive } from './contexts'
import { categories, filterRows, formatDate, interests, safeUrl, sections, type Book, type Essay, type Event, type Media, type Research } from './model'
import { fileUrl, publicFileUrl } from './lib'
import { Admin } from './Admin'

const nav = [['Home','/'],['About','/about'],['Research','/research'],['Reading','/reading'],['Essays','/essays'],['Timeline','/timeline']] as const
const fieldIcons: LucideIcon[] = [Landmark, ChartNoAxesCombined, Compass, Sigma, Brain, FlaskConical]
export function Brand() {
  return <Link className="brand" to="/" aria-label="SOHAUM home"><span className="brand-mark"><svg viewBox="0 0 48 52" aria-hidden="true"><path d="M24 2 45 14v24L24 50 3 38V14Z M24 7 40 16v20L24 45 8 36V16Z" fill="none" stroke="currentColor" strokeWidth="1.2"/><text x="24" y="35" textAnchor="middle" fill="currentColor" fontFamily="Georgia,serif" fontSize="29">S</text></svg></span><span className="brand-name">SOHAUM<small>INTELLECTUAL ARCHIVE</small></span></Link>
}
function Header() {
  const [open, setOpen] = useState(false)
  const location = useLocation()
  useEffect(() => setOpen(false), [location.pathname])
  return <header className="site-header"><div className="header-inner"><Brand/>
    <button className="menu-toggle icon-button" onClick={() => setOpen(!open)} aria-label={open ? 'Close navigation' : 'Open navigation'} aria-expanded={open}>{open ? <X size={21}/> : <Menu size={21}/>}</button>
    <nav className={open ? 'main-nav open' : 'main-nav'} aria-label="Main navigation">{nav.map(([label,path]) => <NavLink key={path} to={path} end={path === '/'}>{label}</NavLink>)}
      <Link className="admin-link" to="/admin"><LockKeyhole size={15}/> <span>Admin</span></Link></nav>
  </div></header>
}
function Footer() {
  const { data } = useArchive()
  return <footer className="site-footer"><div className="footer-inner"><div><Brand/><p>Research, writing and intellectual pursuits.</p></div>
    <div className="footer-links"><span className="eyebrow">Explore</span><div>{nav.slice(1).map(([l,p]) => <Link key={p} to={p}>{l}</Link>)}</div></div>
    <div className="footer-links"><span className="eyebrow">Connect</span><div><Link to="/contact">Contact</Link>{data.settings.contact_email && <a href={'mailto:' + data.settings.contact_email}>Email</a>}
      {data.socials.map(s => safeUrl(s.url) && <a key={s.id} href={safeUrl(s.url)} target="_blank" rel="noreferrer">{s.label}</a>)}
      {!data.settings.contact_email && !data.socials.length && <span className="muted">Links to be added</span>}</div></div></div>
    <div className="footer-bottom"><span>© {new Date().getFullYear()} SOHAUM</span><span>Personal research archive</span></div>
  </footer>
}
export function SectionHead({ number, title, link, label }: { number: string; title: string; link?: string; label?: string }) {
  return <div className="section-head"><div><span className="section-number">{number}</span><h2>{title}</h2></div>{link && <Link className="text-link" to={link}>{label || 'View archive'} <ArrowRight size={15}/></Link>}</div>
}
function Empty({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children: React.ReactNode }) {
  return <div className="empty-state"><span className="empty-icon"><Icon size={21} strokeWidth={1.4}/></span><div><h3>{title}</h3><p>{children}</p></div></div>
}
function EntryLink({ title, subtitle, category, date, to }: { title: string; subtitle?: string; category: string; date?: string | null; to: string }) {
  return <Link className="entry-link" to={to}><div className="entry-meta"><span>{category}</span>{date && <span>{formatDate(date)}</span>}</div><h3>{title}</h3>{subtitle && <p>{subtitle}</p>}<ArrowRight className="entry-arrow" size={17}/></Link>
}
function Home() {
  const { data, loading } = useArchive()
  const featured = data.research.filter(r => r.featured)
  return <main className="page-wrap home">
    <section className="hero"><div className="hero-copy"><div className="eyebrow hero-eyebrow"><span className="tiny-square"/> PERSONAL RESEARCH ARCHIVE</div>
      <h1>An evolving collection of research, ideas and <em>intellectual pursuits.</em></h1>
      <p>{data.settings.introduction}</p>
      <div className="hero-actions"><Link className="primary-button" to="/research">Explore research <ArrowRight size={17}/></Link><Link className="secondary-link" to="/about">About the archive <ArrowDownRight size={16}/></Link></div>
    </div>
    <figure className="hero-figure"><div className="figure-top"><span>PLATE 01</span><span>ARCHIVE STUDIES</span></div>
      <img src={import.meta.env.BASE_URL + 'armillary.svg'} alt="Engraved illustration of an armillary sphere with intersecting orbital rings"/>
      <figcaption><span>Fig. 01</span><span>Armillary sphere</span><span className="figure-cross">✧</span></figcaption>
    </figure></section>
    <section className="fields-section"><SectionHead number="01" title="Fields of inquiry"/>
      <div className="fields-grid">{interests.map((field, i) => { const Icon = fieldIcons[i]; return <Link to={'/research?category=' + encodeURIComponent(i === 5 ? 'Research' : categories[i])} className="field-item" key={field}><Icon size={23} strokeWidth={1.35}/><span>{field}</span><small>0{i+1}</small></Link> })}</div>
    </section>
    <div className="home-columns">
      <section><SectionHead number="02" title="Featured research" link="/research" label="Research library"/>
        {featured.length ? featured.slice(0,3).map(r => <EntryLink key={r.id} title={r.title} subtitle={r.subtitle} category={r.category} date={r.publication_date} to={'/research/' + r.id}/>) : <Empty icon={FileText} title={loading ? 'Loading archive' : 'Research archive'}>Featured papers will appear here when published.</Empty>}
      </section>
      <section><SectionHead number="03" title="Recent writing" link="/essays" label="All essays"/>
        {data.essays.length ? data.essays.slice(0,3).map(r => <EntryLink key={r.id} title={r.title} subtitle={r.subtitle} category={r.category} date={r.publication_date} to={'/essays/' + r.id}/>) : <Empty icon={BookOpen} title="Essays & writing">Published essays will appear here.</Empty>}
      </section>
      <section><SectionHead number="04" title="Reading highlights" link="/reading" label="Reading archive"/>
        {data.books.length ? data.books.slice(0,3).map(r => <div className="simple-entry" key={r.id}><span className="entry-meta">{r.category}</span><h3>{r.title}</h3><p>{r.author}</p></div>) : <Empty icon={BookMarked} title="Reading archive">Books and reading notes will appear here.</Empty>}
      </section>
      <section><SectionHead number="05" title="Selected milestones" link="/timeline" label="Timeline"/>
        {data.events.length ? data.events.slice(0,3).map(r => <div className="simple-entry" key={r.id}><span className="entry-meta">{formatDate(r.date)}</span><h3>{r.title}</h3><p>{r.description}</p></div>) : <Empty icon={Milestone} title="Personal timeline">Selected events will appear here as the archive grows.</Empty>}
      </section>
    </div>
  </main>
}
function PageTitle({ index, title, description }: { index: string; title: string; description: string }) {
  return <div className="page-title"><div className="eyebrow"><span className="tiny-square"/> ARCHIVE / {index}</div><h1>{title}</h1><p>{description}</p></div>
}
function About() {
  const { data } = useArchive()
  return <main className="page-wrap inner-page"><PageTitle index="ABOUT" title="About" description="The person and interests behind the archive."/>
    <div className="about-grid">{sections.map((section,i) => <section key={section}><SectionHead number={'0' + (i+1)} title={section}/><p className="prose-text">{data.settings.biography[section] || 'This section has not been added yet.'}</p></section>)}</div>
  </main>
}
function Filters({ query, setQuery, category, setCategory }: { query: string; setQuery: (s: string) => void; category: string; setCategory: (s: string) => void }) {
  return <div className="filters"><label className="search-box"><Search size={17}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search archive" aria-label="Search archive"/></label>
    <select aria-label="Filter by category" value={category} onChange={e => setCategory(e.target.value)}><option value="">All categories</option>{categories.map(c => <option key={c}>{c}</option>)}</select></div>
}
function useFilters() {
  const location = useLocation()
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState(() => new URLSearchParams(location.search).get('category') || '')
  useEffect(() => setCategory(new URLSearchParams(location.search).get('category') || ''), [location.search])
  return { query, setQuery, category, setCategory }
}
function ResearchPage() {
  const { data, loading } = useArchive(); const f = useFilters()
  const rows = filterRows(data.research, f.query, f.category)
  return <main className="page-wrap inner-page"><PageTitle index="RESEARCH" title="Research library" description="A searchable collection of published research and references."/><Filters {...f}/>
    <div className="listing">{rows.map(r => <EntryLink key={r.id} title={r.title} subtitle={r.subtitle || r.abstract} category={r.category} date={r.publication_date} to={'/research/' + r.id}/>)}</div>
    {!rows.length && <Empty icon={FileText} title={loading ? 'Loading research' : 'No research to display'}>Published public research will appear here. Try changing your filters.</Empty>}
  </main>
}
function MediaImage({ id }: { id: string | null }) {
  const { data } = useArchive()
  const file = data.media.find(m => m.id === id)
  const url = file && publicFileUrl(file)
  return url ? <img className="content-image" src={url} alt="" loading="lazy"/> : null
}
function ReadingPage() {
  const { data, loading } = useArchive(); const f = useFilters()
  const rows = filterRows(data.books, f.query, f.category)
  return <main className="page-wrap inner-page"><PageTitle index="READING" title="Reading archive" description="Books, reading progress and personal notes."/><Filters {...f}/>
    <div className="book-grid">{rows.map((r: Book) => <article className="book-card" key={r.id}><MediaImage id={r.cover_id}/><div className="entry-meta"><span>{r.category}</span><span>{r.reading_status === 'reading' ? 'Currently reading' : r.reading_status}</span></div><h2>{r.title}</h2><p>{r.author}</p>{r.rating != null && <p>Rating: {r.rating} / 5</p>}{r.notes && <p className="prose-text">{r.notes}</p>}{r.date_completed && <small>Completed {formatDate(r.date_completed)}</small>}</article>)}</div>
    {!rows.length && <Empty icon={BookMarked} title={loading ? 'Loading books' : 'No books to display'}>Public reading entries will appear here.</Empty>}
  </main>
}
function EssaysPage() {
  const { data, loading } = useArchive(); const f = useFilters()
  const rows = filterRows(data.essays, f.query, f.category)
  return <main className="page-wrap inner-page"><PageTitle index="ESSAYS" title="Essays & writing" description="An editorial collection of published writing."/><Filters {...f}/>
    <div className="listing">{rows.map(r => <EntryLink key={r.id} title={r.title} subtitle={r.subtitle} category={r.category} date={r.publication_date} to={'/essays/' + r.id}/>)}</div>
    {!rows.length && <Empty icon={BookOpen} title={loading ? 'Loading essays' : 'No essays to display'}>Published public essays will appear here.</Empty>}
  </main>
}
function TimelinePage() {
  const { data, loading } = useArchive()
  return <main className="page-wrap inner-page"><PageTitle index="TIMELINE" title="Personal timeline" description="A chronological record of selected events and milestones."/>
    <div className="timeline">{[...data.events].sort((a,b) => b.date.localeCompare(a.date)).map((r: Event) => <article key={r.id}><span className="entry-meta">{formatDate(r.date)} · {r.category}</span><h2>{r.title}</h2><p className="prose-text">{r.description}</p><MediaImage id={r.image_id}/></article>)}</div>
    {!data.events.length && <Empty icon={Milestone} title={loading ? 'Loading timeline' : 'No events to display'}>Public timeline entries will appear here.</Empty>}
  </main>
}
function ContactPage() {
  const { data } = useArchive()
  return <main className="page-wrap inner-page"><PageTitle index="CONTACT" title="Contact & socials" description="Ways to connect with SOHAUM."/>
    <div className="listing">
      {data.settings.contact_email && <a className="entry-link" href={'mailto:' + data.settings.contact_email}><h3>Email</h3><p>{data.settings.contact_email}</p><ArrowRight className="entry-arrow" size={17}/></a>}
      {data.socials.map(s => safeUrl(s.url) && <a className="entry-link" key={s.id} href={safeUrl(s.url)} target="_blank" rel="noreferrer"><h3>{s.label}</h3><ArrowRight className="entry-arrow" size={17}/></a>)}
    </div>
    {!data.settings.contact_email && !data.socials.length && <Empty icon={Compass} title="Contact links">Contact information will appear here when added.</Empty>}
  </main>
}
function Detail({ kind }: { kind: 'research' | 'essays' }) {
  const { data, loading } = useArchive()
  const location = useLocation()
  const id = location.pathname.split('/').pop()
  const row: Research | Essay | undefined = (kind === 'research' ? data.research : data.essays).find(r => r.id === id)
  const [error, setError] = useState('')
  async function openFile(file: Media) {
    try { const url = await fileUrl(file); window.location.assign(url) } catch { setError('Unable to open the document.') }
  }
  if (!row) return <main className="page-wrap inner-page"><p>{loading ? 'Loading entry…' : 'Entry not found.'}</p><Link className="text-link" to={'/' + kind}>Back to archive <ArrowRight size={15}/></Link></main>
  const research = 'abstract' in row ? row : null
  const essay = 'content' in row ? row : null
  const file = research && data.media.find(m => m.id === research.file_id)
  return <main className="page-wrap inner-page"><article className="reading-layout"><Link className="text-link" to={'/' + kind}>← Back to archive</Link>
    <div className="entry-meta"><span>{row.category}</span><span>{formatDate(row.publication_date)}</span></div><h1>{row.title}</h1>{row.subtitle && <p className="lead">{row.subtitle}</p>}
    {essay && <MediaImage id={essay.cover_id}/>}
    {research && <><p className="muted">{research.author}</p><h2>Abstract</h2><p className="prose-text">{research.abstract}</p><p className="prose-text">{research.description}</p>
      {file && <button className="primary-button" onClick={() => void openFile(file)}>Open document <ArrowRight size={16}/></button>}
      {research.external_url && safeUrl(research.external_url) && <a className="text-link" href={safeUrl(research.external_url)} target="_blank" rel="noreferrer">External reference <ArrowRight size={15}/></a>}</>}
    {essay && <p className="prose-text">{essay.content}</p>}{error && <p role="alert">{error}</p>}
  </article></main>
}
function TitleUpdater() {
  const { pathname } = useLocation()
  useEffect(() => { const title = nav.find(([,p]) => p === pathname)?.[0] || (pathname.startsWith('/admin') ? 'Administration' : 'Archive'); document.title = title + ' — SOHAUM' }, [pathname])
  return null
}
export function App() {
  const { pathname } = useLocation()
  const { error, refresh } = useArchive()
  if (pathname.startsWith('/admin')) return <><TitleUpdater/><Admin/></>
  return <><TitleUpdater/><Header/>{error && <div className="error-banner" role="alert">Archive could not be loaded. <button onClick={() => void refresh()}>Retry</button></div>}
    <Routes><Route path="/" element={<Home/>}/><Route path="/about" element={<About/>}/><Route path="/research" element={<ResearchPage/>}/><Route path="/research/:id" element={<Detail kind="research"/>}/>
      <Route path="/reading" element={<ReadingPage/>}/><Route path="/essays" element={<EssaysPage/>}/><Route path="/essays/:id" element={<Detail kind="essays"/>}/><Route path="/timeline" element={<TimelinePage/>}/><Route path="/contact" element={<ContactPage/>}/>
      <Route path="*" element={<main className="page-wrap inner-page"><h1>Page not found</h1><Link to="/">Return home</Link></main>}/></Routes><Footer/></>
}
