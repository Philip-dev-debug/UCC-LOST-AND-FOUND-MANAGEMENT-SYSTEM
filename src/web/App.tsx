import { FormEvent, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowRight,
  Bell,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleHelp,
  ClipboardList,
  Clock3,
  FilePlus2,
  Filter,
  Home,
  ImagePlus,
  LogOut,
  MapPin,
  Menu,
  PackageCheck,
  Plus,
  Search,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UserRound,
  X,
  XCircle
} from 'lucide-react';
import {
  Link,
  Navigate,
  NavLink,
  Outlet,
  Route,
  Routes,
  useNavigate,
  useLocation,
  useParams,
  useSearchParams
} from 'react-router-dom';
import { ReportDraft, useAppContext } from '../context/AppContext';
import { Claim, Item, ItemStatus, ReportType } from '../data/mockData';

const categories = ['Electronics', 'Documents', 'School Supplies', 'Jewellery', 'Books', 'Accessories', 'Other'];
const maxPhotoSize = 5 * 1024 * 1024;

function App() {
  const { currentUser, isLoading, loadError, retryLoad } = useAppContext();
  if (isLoading) return <main className="page-stack"><p>Connecting to UCC Found...</p></main>;
  if (loadError) {
    return <main className="page-stack"><EmptyState
      title="Could not connect to the API"
      text={loadError}
      action={<button className="button button-primary" onClick={() => { void retryLoad(); }}>Try again</button>}
    /></main>;
  }
  return (
    <Routes>
      <Route path="/login" element={currentUser ? <Navigate to="/" replace /> : <AuthScreen mode="login" />} />
      <Route path="/register" element={currentUser ? <Navigate to="/" replace /> : <AuthScreen mode="register" />} />
      <Route element={currentUser ? <AppLayout /> : <Navigate to="/login" replace />}>
        <Route index element={<HomePage />} />
        <Route path="explore" element={<ExplorePage />} />
        <Route path="report" element={<ReportPage />} />
        <Route path="activity" element={<ActivityPage />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="admin" element={<AdminPage />} />
        <Route path="items/:itemId" element={<ItemPage />} />
      </Route>
      <Route path="*" element={<Navigate to={currentUser ? '/' : '/login'} replace />} />
    </Routes>
  );
}

function AuthScreen({ mode }: { mode: 'login' | 'register' }) {
  const { signIn, register } = useAppContext();
  const navigate = useNavigate();
  const [message, setMessage] = useState('');
  const [error, setError] = useState(false);
  const [isRegister, setIsRegister] = useState(mode === 'register');
  const [showPassword, setShowPassword] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get('email') ?? '');
    const password = String(form.get('password') ?? '');
    if (isRegister && password !== String(form.get('confirmPassword') ?? '')) {
      setMessage('Passwords do not match.');
      setError(true);
      return;
    }
    try {
      if (isRegister) {
        await register(String(form.get('fullName') ?? ''), email, password);
      } else {
        await signIn(email, password);
      }
      navigate('/', { replace: true });
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : 'The account request could not be completed.');
      setError(true);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-visual">
        <Link to="/login" className="brand brand-light">
          <span className="brand-mark"><PackageCheck size={23} /></span>
          <span>UCC <b>Found</b></span>
        </Link>
        <div className="auth-visual-content">
          <div className="auth-eyebrow"><Sparkles size={14} /> A little help goes a long way</div>
          <h1>Good things find their way back.</h1>
          <p>A trusted campus space to report missing belongings and reunite found items with their owners.</p>
          <div className="auth-proof">
            <div className="proof-avatars"><span>AB</span><span>KO</span><span>NM</span><span>+</span></div>
            <span>Made for the UCC community</span>
          </div>
        </div>
        <div className="auth-visual-foot">University of Cape Coast · Lost & Found</div>
      </section>

      <section className="auth-panel">
        <div className="auth-mobile-brand">
          <Link to="/login" className="brand"><span className="brand-mark"><PackageCheck size={22} /></span><span>UCC <b>Found</b></span></Link>
        </div>
        <div className="auth-card">
          <div className="auth-kicker">{isRegister ? 'JOIN YOUR CAMPUS' : 'WELCOME BACK'}</div>
          <h2>{isRegister ? 'Create your account' : 'Sign in to your account'}</h2>
          <p className="muted">{isRegister ? 'Start helping your campus find what matters.' : 'Pick up right where you left off.'}</p>
          <form onSubmit={submit} className="form-stack">
            {isRegister && <label>Full name<input name="fullName" autoComplete="name" placeholder="Your full name" required minLength={2} /></label>}
            <label>Email address<input name="email" type="email" autoComplete="email" placeholder="you@ucc.edu.gh" required /></label>
            <label>Password
              <span className="password-wrap">
                <input name="password" type={showPassword ? 'text' : 'password'} autoComplete={isRegister ? 'new-password' : 'current-password'} placeholder="At least 8 characters" required minLength={8} />
                <button type="button" className="password-toggle" onClick={() => setShowPassword((value) => !value)}>{showPassword ? 'Hide' : 'Show'}</button>
              </span>
            </label>
            {isRegister && <label>Confirm password<input name="confirmPassword" type="password" required minLength={8} /></label>}
            {message && <div className={error ? 'form-message error' : 'form-message success'} role="status">{message}</div>}
            <button type="submit" className="button button-primary button-wide">{isRegister ? 'Create account' : 'Sign in'} <ArrowRight size={17} /></button>
          </form>

          <div className="auth-switch">
            {isRegister ? 'Already have a profile?' : 'New to UCC Found?'}
            <button type="button" onClick={() => { setIsRegister((value) => !value); setMessage(''); }}>
              {isRegister ? 'Sign in' : 'Create an account'}
            </button>
          </div>
          <p className="auth-legal">Use this community respectfully and avoid posting sensitive personal information.</p>
        </div>
      </section>
    </main>
  );
}

const navItems = [
  { to: '/', label: 'Overview', icon: Home, end: true },
  { to: '/explore', label: 'Explore items', icon: Search },
  { to: '/report', label: 'Report an item', icon: FilePlus2 },
  { to: '/activity', label: 'My activity', icon: ClipboardList },
  { to: '/profile', label: 'My profile', icon: UserRound }
];

function AppLayout() {
  const { currentUser, signOut } = useAppContext();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [signOutError, setSignOutError] = useState('');
  const pathname = location.pathname;
  const title = pathname === '/explore' ? 'Explore items' :
    pathname === '/report' ? 'Report an item' :
      pathname === '/activity' ? 'My activity' :
        pathname === '/profile' ? 'My profile' :
          pathname === '/admin' ? 'Admin review' :
            pathname.startsWith('/items/') ? 'Item details' : 'Overview';

  async function handleSignOut() {
    try {
      await signOut();
    } catch (error) {
      setSignOutError(error instanceof Error ? error.message : 'Could not sign out.');
    }
  }

  return (
    <div className="app-frame">
      <aside className={`sidebar ${menuOpen ? 'sidebar-open' : ''}`}>
        <Link to="/" className="brand"><span className="brand-mark"><PackageCheck size={23} /></span><span>UCC <b>Found</b></span></Link>
        <div className="sidebar-label">CAMPUS</div>
        <nav className="side-nav">
          {navItems.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} onClick={() => setMenuOpen(false)} className={({ isActive }) => `nav-link ${isActive ? 'nav-active' : ''}`}>
              <Icon size={18} strokeWidth={1.9} /><span>{label}</span>
              {to === '/report' && <Plus size={16} className="nav-trailing" />}
            </NavLink>
          ))}
          {currentUser?.role === 'admin' && (
            <>
              <div className="sidebar-label sidebar-label-spaced">WORKSPACE</div>
              <NavLink to="/admin" onClick={() => setMenuOpen(false)} className={({ isActive }) => `nav-link ${isActive ? 'nav-active' : ''}`}>
                <Shield size={18} /><span>Admin review</span>
              </NavLink>
            </>
          )}
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card"><div className="help-icon"><CircleHelp size={17} /></div><b>Need a hand?</b><p>Keep item details private until ownership is verified.</p></div>
          <div className="sidebar-user">
            <span className="avatar-initials" aria-hidden="true">{currentUser?.fullName.split(' ').map((part) => part[0]).slice(0, 2).join('')}</span>
            <div className="sidebar-user-copy"><b>{currentUser?.fullName}</b><span>{currentUser?.role === 'admin' ? 'Administrator' : 'Campus member'}</span></div>
            <button className="icon-button" aria-label="Sign out" title="Sign out" onClick={() => { void handleSignOut(); }}><LogOut size={17} /></button>
          </div>
          {signOutError && <div role="alert" className="sidebar-note">{signOutError}</div>}
          <div className="sidebar-note">Connected to local API</div>
        </div>
      </aside>

      <div className="main-column">
        <header className="topbar">
          <button className="icon-button mobile-menu" aria-label="Open menu" onClick={() => setMenuOpen((value) => !value)}><Menu size={21} /></button>
          <div className="breadcrumbs"><span>UCC Found</span><span className="crumb-slash">/</span><b>{title}</b></div>
          <div className="topbar-right">
            <div className="campus-chip"><span className="online-dot" /> University of Cape Coast</div>
            <button className="icon-button notification-button" aria-label="Notifications"><Bell size={18} /><i /></button>
            <Link to="/profile" className="topbar-avatar" aria-label="My profile"><span className="avatar-initials" aria-hidden="true">{currentUser?.fullName.split(' ').map((part) => part[0]).slice(0, 2).join('')}</span></Link>
          </div>
        </header>
        <div className="demo-ribbon"><ShieldCheck size={14} /> LOCAL API <span>Accounts, reports, and claims are stored in your PostgreSQL database.</span></div>
        <main className="page-content"><Outlet /></main>
        <footer className="app-footer"><span>UCC Found <span className="footer-dot">·</span> Community-powered campus recovery</span><span>Local development</span></footer>
      </div>
      {menuOpen && <button className="mobile-backdrop" aria-label="Close menu" onClick={() => setMenuOpen(false)} />}
      <nav className="mobile-nav">
        {navItems.filter((item) => item.to !== '/profile').map(({ to, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} className={({ isActive }) => `mobile-nav-link ${isActive ? 'mobile-nav-active' : ''}`}>
            <Icon size={19} /><span>{to === '/' ? 'Home' : to === '/explore' ? 'Explore' : to === '/report' ? 'Report' : 'Activity'}</span>
          </NavLink>
        ))}
        <NavLink to="/profile" className={({ isActive }) => `mobile-nav-link ${isActive ? 'mobile-nav-active' : ''}`}><UserRound size={19} /><span>Profile</span></NavLink>
      </nav>
    </div>
  );
}

function PageHeading({ eyebrow, title, description, children }: { eyebrow?: string; title: string; description?: string; children?: React.ReactNode }) {
  return <div className="page-heading"><div>{eyebrow && <div className="eyebrow">{eyebrow}</div>}<h1>{title}</h1>{description && <p>{description}</p>}</div>{children && <div className="heading-actions">{children}</div>}</div>;
}

function HomePage() {
  const { currentUser, items, claims } = useAppContext();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const now = new Date();
  const greeting = now.getHours() < 12 ? 'Good morning' : now.getHours() < 17 ? 'Good afternoon' : 'Good evening';
  const activeItems = items.filter((item) => item.status !== 'resolved');
  const recentItems = items.slice(0, 3);
  const myClaims = claims.filter((claim) => claim.claimantEmail === currentUser?.email);

  return (
    <div className="page-stack">
      <PageHeading eyebrow={`${greeting}, ${currentUser?.fullName?.split(' ')[0] ?? 'there'}`} title="A little help goes a long way." description="Find a missing item, return something you found, and help make campus a little kinder." />
      <section className="hero-panel">
        <div className="hero-copy"><div className="hero-kicker"><span className="hero-kicker-dot" /> CAMPUS LOST & FOUND</div><h2>Let’s get your<br />belongings back.</h2><p>Search recent reports from across the University of Cape Coast community.</p>
          <form className="hero-search" onSubmit={(event) => { event.preventDefault(); navigate(`/explore?q=${encodeURIComponent(query)}`); }}>
            <Search size={19} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Try “blue backpack” or “library”" /><button aria-label="Search reports"><ArrowRight size={18} /></button>
          </form>
        </div>
        <div className="hero-art" aria-hidden="true"><div className="hero-orbit orbit-one" /><div className="hero-orbit orbit-two" /><div className="hero-object object-main"><PackageCheck size={45} /></div><div className="hero-object object-small"><Check size={19} /></div><div className="hero-art-caption"><span className="art-check"><Check size={13} /></span> A community that cares</div></div>
      </section>

      <section className="quick-actions">
        <button className="quick-card quick-lost" onClick={() => navigate('/report?type=lost')}><span className="quick-icon"><Search size={20} /></span><span className="quick-copy"><b>I lost something</b><small>Post a report and let campus know</small></span><ArrowRight size={17} className="quick-arrow" /></button>
        <button className="quick-card quick-found" onClick={() => navigate('/report?type=found')}><span className="quick-icon"><PackageCheck size={20} /></span><span className="quick-copy"><b>I found something</b><small>Help reunite an item with its owner</small></span><ArrowRight size={17} className="quick-arrow" /></button>
      </section>

      <section className="stats-grid">
        <StatCard icon={<Search size={17} />} label="Open lost reports" value={items.filter((item) => item.type === 'lost' && item.status !== 'resolved').length} tone="blue" />
        <StatCard icon={<PackageCheck size={17} />} label="Found on campus" value={items.filter((item) => item.type === 'found').length} tone="green" />
        <StatCard icon={<Clock3 size={17} />} label="Your pending claims" value={myClaims.filter((claim) => claim.status === 'pending').length} tone="amber" />
        <StatCard icon={<CheckCircle2 size={17} />} label="Active reports" value={activeItems.length} tone="violet" />
      </section>

      <section className="section-block">
        <div className="section-heading"><div><div className="eyebrow">FRESH FROM CAMPUS</div><h2>Recent reports</h2></div><Link to="/explore" className="text-link">Browse all <ArrowRight size={15} /></Link></div>
        <div className="item-grid">{recentItems.map((item) => <ItemCard key={item.id} item={item} />)}</div>
        {!recentItems.length && <EmptyState title="No reports yet" text="New campus reports will show up here." />}
      </section>

      <section className="trust-strip"><div className="trust-icon"><ShieldCheck size={21} /></div><div><b>Keep personal details private</b><p>Use item-specific details to verify ownership. Never share passwords or sensitive information in a report.</p></div><ArrowDownLeft size={17} className="trust-arrow" /></section>
    </div>
  );
}

function StatCard({ icon, label, value, tone }: { icon: React.ReactNode; label: string; value: number; tone: string }) {
  return <div className="stat-card"><div className={`stat-icon tone-${tone}`}>{icon}</div><div><div className="stat-value">{value.toString().padStart(2, '0')}</div><div className="stat-label">{label}</div></div><span className="stat-spark">↗</span></div>;
}

function ItemCard({ item }: { item: Item }) {
  return (
    <Link to={`/items/${item.id}`} className="item-card">
      <div className="item-image-wrap">{item.imageUri ? <img src={item.imageUri} alt={item.title} loading="lazy" /> : <div className="image-placeholder"><PackageCheck size={30} /></div>}<span className={`type-badge ${item.type}`}>{item.type === 'lost' ? 'Lost item' : 'Found item'}</span></div>
      <div className="item-card-body"><div className="item-title-row"><h3>{item.title}</h3><span className="item-status-dot" title={item.status} /></div><div className="item-meta">{item.category}</div><div className="item-location"><MapPin size={14} /><span>{item.location}</span></div><div className="item-card-foot"><span>{formatDate(item.reportedAt)}</span><span className="item-view">View details <ArrowRight size={14} /></span></div></div>
    </Link>
  );
}

function ExplorePage() {
  const { items } = useAppContext();
  const [searchParams, setSearchParams] = useSearchParams();
  const [query, setQuery] = useState(searchParams.get('q') ?? '');
  const [type, setType] = useState(searchParams.get('type') ?? 'all');
  const [category, setCategory] = useState('All categories');

  const filteredItems = useMemo(() => items.filter((item) => {
    const q = query.trim().toLowerCase();
    return (type === 'all' || item.type === type) &&
      (category === 'All categories' || item.category === category) &&
      (!q || `${item.title} ${item.description} ${item.category} ${item.location}`.toLowerCase().includes(q));
  }), [category, items, query, type]);

  const changeType = (nextType: string) => {
    setType(nextType);
    const params = new URLSearchParams(searchParams);
    if (nextType === 'all') params.delete('type'); else params.set('type', nextType);
    setSearchParams(params, { replace: true });
  };

  return <div className="page-stack"><PageHeading eyebrow="DISCOVER WHAT’S BEEN REPORTED" title="Explore campus reports" description="Search by item, category, detail, or the place it was last seen." />
    <section className="filter-panel"><div className="explore-search"><Search size={18} /><input value={query} onChange={(event) => { setQuery(event.target.value); setSearchParams((previous) => { const next = new URLSearchParams(previous); if (event.target.value) next.set('q', event.target.value); else next.delete('q'); return next; }, { replace: true }); }} placeholder="Search reports..." /><span className="search-shortcut">⌕</span></div><div className="filter-label"><SlidersHorizontal size={15} /> FILTER</div><div className="filter-row">{[['all', 'All items'], ['lost', 'Lost items'], ['found', 'Found items']].map(([value, label]) => <button key={value} className={`filter-chip ${type === value ? 'selected' : ''}`} onClick={() => changeType(value)}>{label}</button>)}</div><div className="category-select-wrap"><Filter size={15} /><select value={category} onChange={(event) => setCategory(event.target.value)}><option>All categories</option>{categories.map((entry) => <option key={entry}>{entry}</option>)}</select><ChevronDown size={14} /></div></section>
    <div className="results-row"><span><b>{filteredItems.length}</b> {filteredItems.length === 1 ? 'report' : 'reports'} found</span><span>Recently reported</span></div>
    {filteredItems.length ? <div className="item-grid">{filteredItems.map((item) => <ItemCard item={item} key={item.id} />)}</div> : <EmptyState title="No matching reports" text="Try another search or clear a filter to see more results." action={<button className="button button-secondary" onClick={() => { setQuery(''); setCategory('All categories'); changeType('all'); }}>Clear filters</button>} />}
  </div>;
}

function ReportPage() {
  const { currentUser, submitReport } = useAppContext();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [type, setType] = useState<ReportType>(searchParams.get('type') === 'found' ? 'found' : 'lost');
  const [imageUri, setImageUri] = useState<string>();
  const [error, setError] = useState('');

  async function pickImage(file?: File) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Choose an image file to continue.');
      return;
    }
    if (file.size > maxPhotoSize) {
      setError('Choose an image up to 5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setImageUri(String(reader.result));
    reader.onerror = () => setError('The selected image could not be read. Try another image.');
    reader.readAsDataURL(file);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const draft: ReportDraft = {
      type,
      title: String(form.get('title') ?? ''),
      category: String(form.get('category') ?? ''),
      location: String(form.get('location') ?? ''),
      description: String(form.get('description') ?? ''),
      reward: type === 'lost' ? String(form.get('reward') ?? '') : undefined,
      imageUri
    };
    if (!draft.title.trim() || !draft.category || !draft.location.trim() || !draft.description.trim()) {
      setError('Complete the required fields before submitting.');
      return;
    }
    try {
      await submitReport(draft);
      navigate('/activity');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The report could not be saved.');
    }
  }

  return <div className="page-stack"><PageHeading eyebrow="SHARE A REPORT" title="Help bring it back." description="Add enough detail to help someone recognize it. Please leave out private identification numbers." /><div className="report-layout"><form className="form-card report-form" onSubmit={submit}>
    <div className="type-toggle"><button type="button" className={type === 'lost' ? 'type-toggle-active' : ''} onClick={() => setType('lost')}><Search size={17} /> I lost an item</button><button type="button" className={type === 'found' ? 'type-toggle-active' : ''} onClick={() => setType('found')}><PackageCheck size={17} /> I found an item</button></div>
    <div className="form-grid"><label className="span-two">What is the item?<input name="title" placeholder="e.g. Black wireless headphones" required maxLength={70} /></label><label>Category<select name="category" required defaultValue=""><option value="" disabled>Select a category</option>{categories.map((entry) => <option key={entry}>{entry}</option>)}</select></label><label>Where was it last seen / found?<input name="location" placeholder="e.g. Science Block, Room 4" required maxLength={100} /></label><label className="span-two">Description<textarea name="description" rows={4} placeholder="Colour, brand, distinguishing details. Keep unique proof private." required maxLength={800} /></label>{type === 'lost' && <label>Reward (optional)<input name="reward" placeholder="e.g. GHS 50" maxLength={40} /></label>}
      <div className="span-two"><label className="field-label">Photo (optional)</label><label className="upload-zone">{imageUri ? <img className="upload-preview" src={imageUri} alt="Selected item preview" /> : <span className="upload-empty"><ImagePlus size={22} /><b>Add a photo</b><small>PNG, JPG, or WebP, up to 5 MB</small></span>}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => { setError(''); void pickImage(event.target.files?.[0]); }} /><span className="upload-action">{imageUri ? 'Change photo' : 'Choose photo'}</span></label></div>
    </div>
    <div className="form-notice"><ShieldCheck size={17} /><span>For safety, don’t include your phone number, home address, or full ID number in the public description.</span></div>
    {error && <div role="alert" className="form-message error">{error}</div>}
    <div className="form-actions"><span>Posting as <b>{currentUser?.fullName}</b></span><button className="button button-primary" type="submit">Publish report <ArrowRight size={16} /></button></div>
  </form><aside className="report-aside"><div className="aside-icon"><ShieldCheck size={21} /></div><h3>Help verify the right owner</h3><p>Keep one or two distinctive details private. They can help distinguish the true owner from guesses.</p><div className="aside-divider" /><div className="aside-tip"><CheckCircle2 size={17} /><span>Choose the closest campus location</span></div><div className="aside-tip"><CheckCircle2 size={17} /><span>Use a clear, recent image if available</span></div><div className="aside-tip"><CheckCircle2 size={17} /><span>Only share contact details after verifying ownership</span></div></aside></div></div>;
}

function ActivityPage() {
  const { currentUser, items, claims } = useAppContext();
  const [tab, setTab] = useState<'reports' | 'claims'>('reports');
  const mine = items.filter((item) => item.ownerId === currentUser?.id);
  const myClaims = claims.filter((claim) => claim.claimantEmail.toLowerCase() === currentUser?.email.toLowerCase());
  return <div className="page-stack"><PageHeading eyebrow="YOUR CAMPUS CONTRIBUTIONS" title="My activity" description="Keep an eye on reports and claims associated with your account." /><div className="activity-tabs"><button className={tab === 'reports' ? 'tab-selected' : ''} onClick={() => setTab('reports')}>My reports <span>{mine.length}</span></button><button className={tab === 'claims' ? 'tab-selected' : ''} onClick={() => setTab('claims')}>My claims <span>{myClaims.length}</span></button></div>
    {tab === 'reports' ? mine.length ? <div className="activity-list">{mine.map((item) => <ActivityItem key={item.id} item={item} />)}</div> : <EmptyState title="No reports from you yet" text="Your submitted lost and found reports will appear here." action={<Link className="button button-primary" to="/report">Create a report</Link>} /> :
      myClaims.length ? <div className="activity-list">{myClaims.map((claim) => <ClaimActivity key={claim.id} claim={claim} items={items} />)}</div> : <EmptyState title="No claims yet" text="When you submit a claim for a found item, you can track it here." action={<Link className="button button-primary" to="/explore?type=found">Explore found items</Link>} />}
  </div>;
}

function ActivityItem({ item }: { item: Item }) {
  return <Link to={`/items/${item.id}`} className="activity-row"><div className={`activity-row-icon ${item.type}`}><PackageCheck size={19} /></div><div className="activity-row-main"><b>{item.title}</b><span>{item.type === 'lost' ? 'Lost' : 'Found'} · {item.location} · {formatDate(item.reportedAt)}</span></div><StatusPill value={item.status} /><ArrowRight size={17} className="row-arrow" /></Link>;
}

function ClaimActivity({ claim, items }: { claim: Claim; items: Item[] }) {
  const item = items.find((entry) => entry.id === claim.itemId);
  return <div className="activity-row"><div className="activity-row-icon claim"><ClipboardList size={19} /></div><div className="activity-row-main"><b>Claim: {item?.title ?? 'Item report'}</b><span>Submitted {formatDate(claim.submittedAt)} · {claim.message}</span></div><StatusPill value={claim.status} /></div>;
}

function ItemPage() {
  const { itemId = '' } = useParams();
  const { items, currentUser } = useAppContext();
  const item = items.find((entry) => entry.id === itemId);
  if (!item) return <div className="page-stack"><EmptyState title="Report not found" text="It may have been removed." action={<Link className="button button-primary" to="/explore">Back to reports</Link>} /></div>;
  return <ItemDetail item={item} isOwner={item.ownerId === currentUser?.id} />;
}

function ItemDetail({ item, isOwner }: { item: Item; isOwner: boolean }) {
  const { currentUser, claims, submitClaim } = useAppContext();
  const [claimMode, setClaimMode] = useState(false);
  const [claimMessage, setClaimMessage] = useState('');
  const [claimError, setClaimError] = useState('');
  const navigate = useNavigate();
  const existingClaim = claims.some((claim) => claim.itemId === item.id && claim.claimantEmail === currentUser?.email);

  async function sendClaim(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (claimMessage.trim().length < 15) {
      setClaimError('Please add at least 15 characters explaining how you can verify ownership.');
      return;
    }
    try {
      await submitClaim(item.id, claimMessage);
      setClaimMode(false);
      setClaimMessage('');
      setClaimError('');
    } catch (reason) {
      setClaimError(reason instanceof Error ? reason.message : 'The claim could not be submitted.');
    }
  }

  return <div className="page-stack"><Link to="/explore" className="back-link"><ArrowLeft size={16} /> Back to reports</Link><div className="detail-layout"><div className="detail-media">{item.imageUri ? <img src={item.imageUri} alt={item.title} /> : <div className="image-placeholder"><PackageCheck size={38} /></div>}<span className={`type-badge ${item.type}`}>{item.type === 'lost' ? 'Lost item' : 'Found item'}</span></div><article className="detail-card"><div className="detail-tags"><span className={`type-badge inline ${item.type}`}>{item.type}</span><StatusPill value={item.status} /></div><h1>{item.title}</h1><p className="detail-summary">{item.description}</p><div className="detail-facts"><div><span>Category</span><b>{item.category}</b></div><div><span>Reported</span><b>{formatDate(item.reportedAt)}</b></div><div><span>Location</span><b><MapPin size={14} /> {item.location}</b></div>{item.reward && <div><span>Reward offered</span><b>{item.reward}</b></div>}</div><div className="detail-owner"><div className="owner-avatar">{item.ownerName.split(' ').map((part) => part[0]).slice(0, 2).join('')}</div><div><b>Reported by {isOwner ? 'you' : item.ownerName}</b><span>Contact details are shared after a claim is reviewed.</span></div></div>
    {item.type === 'found' && !isOwner && <div className="claim-block">{existingClaim ? <div className="claim-success"><CheckCircle2 size={19} /><span>You already submitted a claim for this report. Track it in <Link to="/activity">My activity</Link>.</span></div> : claimMode ? <form onSubmit={sendClaim} className="claim-form"><label>Explain how you can verify ownership<textarea value={claimMessage} onChange={(event) => setClaimMessage(event.target.value)} minLength={15} maxLength={600} rows={4} placeholder="Describe a detail only the owner would know. Avoid posting ID numbers or passwords." required /></label>{claimError && <div role="alert" className="form-message error">{claimError}</div>}<div className="claim-form-actions"><button type="button" className="button button-secondary" onClick={() => setClaimMode(false)}>Cancel</button><button className="button button-primary">Send claim</button></div></form> : <button className="button button-primary button-wide" onClick={() => setClaimMode(true)}>This could be mine <ArrowRight size={16} /></button>}</div>}
    {item.type === 'lost' && !isOwner && <div className="claim-block"><button className="button button-secondary button-wide" onClick={() => navigate('/report?type=found')}>I found this item <ArrowRight size={16} /></button></div>}
    {isOwner && <div className="claim-success"><ShieldCheck size={18} /><span>This is your report. Manage it from <Link to="/activity">My activity</Link>.</span></div>}
    <small className="detail-demo-note">Verify ownership in person and never send money or sensitive information.</small>
  </article></div></div>;
}

function ProfilePage() {
  const { currentUser, signOut } = useAppContext();
  const [signOutError, setSignOutError] = useState('');

  async function handleSignOut() {
    try {
      await signOut();
    } catch (error) {
      setSignOutError(error instanceof Error ? error.message : 'Could not sign out.');
    }
  }

  return <div className="page-stack"><PageHeading eyebrow="YOUR ACCOUNT" title="My profile" description="Review your account information." /><section className="profile-card"><div className="profile-avatar" aria-hidden="true">{currentUser?.fullName.split(' ').map((part) => part[0]).slice(0, 2).join('')}</div><div className="profile-main"><div className="profile-name">{currentUser?.fullName}</div><div className="profile-email">{currentUser?.email}</div><span className={`role-chip ${currentUser?.role}`}>{currentUser?.role === 'admin' ? <Shield size={13} /> : <UserRound size={13} />}{currentUser?.role === 'admin' ? 'Administrator' : 'Campus member'}</span></div></section><section className="profile-info"><div className="section-heading"><div><div className="eyebrow">ACCOUNT DETAILS</div><h2>Profile information</h2></div></div><div className="profile-info-row"><span>Full name</span><b>{currentUser?.fullName}</b></div><div className="profile-info-row"><span>Email</span><b>{currentUser?.email}</b></div><div className="profile-info-row"><span>Access</span><b>{currentUser?.role === 'admin' ? 'Administrator access' : 'Campus member'}</b></div><div className="profile-warning"><ShieldCheck size={18} /><span>Your account and reports are stored by the local API and PostgreSQL database.</span></div>{signOutError && <div role="alert" className="form-message error">{signOutError}</div>}<button className="button button-secondary signout-button" onClick={() => { void handleSignOut(); }}><LogOut size={16} /> Sign out</button></section></div>;
}

function AdminPage() {
  const { currentUser, items, claims, moderateClaim, updateItemStatus, deleteResolvedItem } = useAppContext();
  const [view, setView] = useState<'claims' | 'reports'>('claims');
  const [notice, setNotice] = useState('');
  const pendingClaims = claims.filter((claim) => claim.status === 'pending');
  if (currentUser?.role !== 'admin') return <Navigate to="/" replace />;

  async function handleClaim(claim: Claim, status: 'approved' | 'rejected') {
    try {
      await moderateClaim(claim.id, status);
      setNotice(status === 'approved' ? 'Claim approved and item marked as claimed.' : 'Claim declined.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'The review action failed.');
    }
  }

  async function handleStatus(item: Item, status: ItemStatus) {
    try {
      await updateItemStatus(item.id, status);
      setNotice(`Report marked ${status}.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'The status could not be updated.');
    }
  }

  async function handleDelete(item: Item) {
    if (item.status !== 'resolved') return;
    if (!window.confirm(`Permanently delete "${item.title}" and its associated claims? This cannot be undone.`)) return;
    try {
      await deleteResolvedItem(item.id);
      setNotice(`Resolved report "${item.title}" was deleted.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'The report could not be deleted.');
    }
  }

  return <div className="page-stack"><PageHeading eyebrow="ADMINISTRATOR WORKSPACE" title="Review & keep campus safe" description="Review reports and ownership claims." /><div className="admin-callout"><ShieldCheck size={19} /><span><b>Administrator workspace</b> · Changes are checked by the API before they are saved.</span></div>
    {notice && <div role="status" className="form-message success">{notice}<button className="message-close" aria-label="Dismiss" onClick={() => setNotice('')}><X size={15} /></button></div>}
    <div className="activity-tabs"><button className={view === 'claims' ? 'tab-selected' : ''} onClick={() => setView('claims')}>Claims to review <span>{pendingClaims.length}</span></button><button className={view === 'reports' ? 'tab-selected' : ''} onClick={() => setView('reports')}>All reports <span>{items.length}</span></button></div>
    {view === 'claims' ? pendingClaims.length ? <div className="admin-list">{pendingClaims.map((claim) => { const item = items.find((entry) => entry.id === claim.itemId); return <article className="review-card" key={claim.id}><div className="review-card-heading"><div><div className="eyebrow">CLAIM FOR {item?.title ?? 'ITEM'}</div><h3>{claim.claimantName}</h3></div><StatusPill value={claim.status} /></div><p>{claim.message}</p><div className="review-meta"><span>{claim.claimantEmail}</span><span>Submitted {formatDate(claim.submittedAt)}</span></div><div className="review-actions"><button className="button button-danger" onClick={() => handleClaim(claim, 'rejected')}><XCircle size={16} /> Decline</button><button className="button button-primary" onClick={() => handleClaim(claim, 'approved')}><CheckCircle2 size={16} /> Approve claim</button></div></article>; })}</div> : <EmptyState title="All caught up" text="There are no claims waiting for review." /> : items.length ? <div className="admin-list">{items.map((item) => <article className="admin-report-row" key={item.id}><div className={`activity-row-icon ${item.type}`}><PackageCheck size={19} /></div><div className="activity-row-main"><Link to={`/items/${item.id}`}><b>{item.title}</b></Link><span>{item.type} · {item.location} · {item.ownerName}</span></div><label className="status-select"><span className="sr-only">Update status for {item.title}</span><select value={item.status} onChange={(event) => handleStatus(item, event.target.value as ItemStatus)}><option value="open">Open</option><option value="in-review">In review</option><option value="claimed">Claimed</option><option value="resolved">Resolved</option></select><ChevronDown size={13} /></label>{item.status === 'resolved' && <button className="button button-danger button-delete-report" onClick={() => { void handleDelete(item); }}><Trash2 size={14} /> Delete</button>}</article>)}</div> : <EmptyState title="No reports" text="Campus reports will appear here." />}
  </div>;
}

function StatusPill({ value }: { value: string }) {
  const label = value.replace('-', ' ');
  return <span className={`status-pill status-${value}`}><span />{label}</span>;
}

function EmptyState({ title, text, action }: { title: string; text: string; action?: React.ReactNode }) {
  return <div className="empty-state"><div className="empty-icon"><PackageCheck size={22} /></div><h3>{title}</h3><p>{text}</p>{action}</div>;
}

function formatDate(value: string) {
  const date = new Date(`${value}T12:00:00`);
  return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' }).format(date);
}

export default App;
