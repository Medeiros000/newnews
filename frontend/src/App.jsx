import { useCallback, useEffect, useMemo, useState } from 'react';
import { BrowserRouter, Link, Route, Routes, useNavigate } from 'react-router-dom';
import {
  IconArrowDownLeft, IconArrowRight, IconArrowUpRight, IconBookmark, IconCheck,
  IconClock, IconCopy, IconMenu2, IconSearch, IconSparkles, IconX,
  IconChevronDown, IconLogout, IconShieldLock, IconUser, IconNews,
} from '@tabler/icons-react';
import { newsService, tagService } from './services/index.js';
import { userService } from './services/userService.js';
import { useUserStore } from './stores/userStore.js';
import { ArticlePage, LoginPage, RegisterPage, UserSettingsPage, AdminDashboardPage, ProtectedScreen, AdminOnlyScreen } from './pages/AccountPages.jsx';

const ArrowDownLeft = IconArrowDownLeft;
const ArrowRight = IconArrowRight;
const ArrowUpRight = IconArrowUpRight;
const Bookmark = IconBookmark;
const Check = IconCheck;
const Clock3 = IconClock;
const Copy = IconCopy;
const Menu = IconMenu2;
const Search = IconSearch;
const Sparkles = IconSparkles;
const X = IconX;

function pick(value, ...keys) {
  for (const key of keys) if (value?.[key] != null && value[key] !== '') return value[key];
}

function categoryOf(article, categories = []) {
  const categoryId = pick(article, 'category_id', 'categoryId');
  const category = categories.find((item) => pick(item, 'id') === categoryId);
  const raw = pick(category, 'label', 'name') || pick(article?.category, 'label', 'name') || categoryId || 'Destaque';
  return String(raw).replace(/[_-]/g, ' ');
}

function formatDate(value, options = {}) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('pt-BR', options).format(date);
}

function getArticleFields(article) {
  return {
    title: pick(article, 'title') || '',
    description: pick(article, 'description') || '',
    image: pick(article, 'image_url', 'imageUrl') || '',
    source: pick(article, 'source', 'author') || '',
    date: pick(article, 'published_at', 'publishedAt', 'createdAt'),
    author: pick(article, 'author') || '',
  };
}

function StoryImage({ src, alt, className = '', fallback = 'Imagem indisponível' }) {
  const [broken, setBroken] = useState(false);
  if (!src || broken) return <div className={`image-fallback ${className}`}>{fallback}</div>;
  return <img className={className} src={src} alt={alt} loading="lazy" onError={() => setBroken(true)} />;
}

function HomePortal() {
  const navigate = useNavigate();
  const user = useUserStore((state) => state.user);
  const authLoading = useUserStore((state) => state.isLoadingUser);
  const logout = useUserStore((state) => state.logout);
  const [articles, setArticles] = useState([]);
  const [allCategoryArticles, setAllCategoryArticles] = useState([]);
  const [categories, setCategories] = useState([]);
  const [tags, setTags] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [apiConnected, setApiConnected] = useState(false);
  const [activeCategory, setActiveCategory] = useState('');
  const [query, setQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [bookmarks, setBookmarks] = useState([]);
  const [toast, setToast] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const preferredCategories = user?.preferences?.favoriteCategories || [];
  const preferredCategoryKey = preferredCategories.join('|');

  const loadData = useCallback(async () => {
    if (authLoading) return;
    setLoading(true);
    setArticles([]);
    setLoadError(false);
    const usePreferredCategories = !activeCategory && !submittedQuery && preferredCategories.length > 0;
    const loadFeed = async () => {
      if (!usePreferredCategories) return newsService.getNews({ limit: 24, query: submittedQuery || undefined, category: activeCategory || undefined });
      const categoryResults = await Promise.allSettled(preferredCategories.map((category) => newsService.getNews({ limit: 12, category })));
      const combined = categoryResults.flatMap((result) => {
        if (result.status !== 'fulfilled') return [];
        const payload = result.value?.data ?? result.value;
        return Array.isArray(payload) ? payload : payload?.news || payload?.items || [];
      });
      const unique = [...new Map(combined.map((item) => [item.id, item])).values()];
      unique.sort((a, b) => new Date(b.published_at || b.publishedAt || 0) - new Date(a.published_at || a.publishedAt || 0));
      return { success: true, data: unique };
    };
    const [newsResult, allNewsResult, categoryResult, tagResult] = await Promise.allSettled([
      loadFeed(),
      newsService.getNews({ limit: 100 }),
      newsService.getCategories(),
      tagService.getTags({ limit: 12 }),
    ]);
    const unwrap = (result) => result.status === 'fulfilled' ? (result.value?.data ?? result.value) : [];
    const newsPayload = unwrap(newsResult);
    const apiArticles = Array.isArray(newsPayload) ? newsPayload : newsPayload?.news || newsPayload?.items || [];
    const allNewsPayload = unwrap(allNewsResult);
    const allApiArticles = Array.isArray(allNewsPayload) ? allNewsPayload : allNewsPayload?.news || allNewsPayload?.items || [];
    const categoryPayload = unwrap(categoryResult);
    const apiCategories = Array.isArray(categoryPayload) ? categoryPayload : [];
    const tagPayload = unwrap(tagResult);
    const apiTags = Array.isArray(tagPayload) ? tagPayload : [];
    const fallbackArticles = newsResult.status === 'fulfilled' ? apiArticles : (allNewsResult.status === 'fulfilled' ? allApiArticles : []);
    setCategories(apiCategories);
    setTags(apiTags);
    setApiConnected(newsResult.status === 'fulfilled' || allNewsResult.status === 'fulfilled');
    setLoadError(newsResult.status === 'rejected' && allNewsResult.status === 'rejected');
    setArticles(usePreferredCategories && fallbackArticles.length === 0 && allNewsResult.status === 'fulfilled' ? allApiArticles : fallbackArticles);
    setAllCategoryArticles(allNewsResult.status === 'fulfilled' ? allApiArticles : []);
    setLoading(false);
  }, [activeCategory, submittedQuery, authLoading, user?.id, preferredCategoryKey]);

  useEffect(() => { void loadData(); }, [loadData]);
  useEffect(() => {
    let active = true;
    if (!user) { setBookmarks([]); return () => { active = false; }; }
    userService.getBookmarks().then((response) => {
      if (active) setBookmarks((response.data || []).map((item) => item.news?.id).filter(Boolean));
    }).catch(() => { if (active) setBookmarks([]); });
    return () => { active = false; };
  }, [user?.id]);
  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(''), 2400);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const categoryList = useMemo(() => {
    const fromApi = categories.map((item) => ({
      id: pick(item, 'name', 'id'),
      label: pick(item, 'label', 'name') || 'Notícias',
      name: pick(item, 'name', 'id') || '',
      icon: pick(item, 'icon'),
    }));
    if (fromApi.length) return fromApi;
    const derived = new Map();
    for (const article of allCategoryArticles) {
      const id = article.category?.id || article.category_id || article.categoryId;
      const label = article.category?.label || article.category?.name || id;
      if (id && !derived.has(id)) derived.set(id, { id, name: id, label, icon: article.category?.icon });
    }
    return [...derived.values()];
  }, [categories, allCategoryArticles]);

  const hasFilter = Boolean(submittedQuery || activeCategory);
  const hasPreferredFeed = !hasFilter && preferredCategories.length > 0 && articles.length > 0;
  const hero = articles[0];
  const feature = articles[1] || null;
  const sideStories = articles.slice(2, 4);
  const allLatest = articles;
  const filteredLatest = hasFilter ? allLatest.slice(1) : allLatest.slice(2);
  const otherLatest = allCategoryArticles.filter((article) => !allLatest.some((match) => match.id === article.id)).slice(0, 7);
  const trending = [...(hasPreferredFeed ? allLatest : allCategoryArticles)].slice(0, 5);

  function submitSearch(event) {
    event.preventDefault();
    setSubmittedQuery(query.trim());
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function chooseCategory(category) {
    setActiveCategory(category === activeCategory ? '' : category);
    setSubmittedQuery('');
    setQuery('');
    setDrawerOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function toggleBookmark(article) {
    if (!user) { navigate('/login'); return; }
    const id = article.id;
    try {
      const response = await userService.toggleBookmark(id);
      const saved = Boolean(response.data?.bookmarked);
      setBookmarks((current) => saved ? [...new Set([...current, id])] : current.filter((savedId) => savedId !== id));
      setToast(saved ? 'Notícia salva nos favoritos' : 'Notícia removida dos favoritos');
    } catch { setToast('Não foi possível atualizar seus favoritos.'); }
  }

  async function shareArticle(article) {
    const { title } = getArticleFields(article);
    try {
      await navigator.clipboard.writeText(`${title} — ${window.location.href}`);
      setToast('Link copiado para compartilhar');
    } catch { setToast('Selecione o título para compartilhar'); }
  }

  return (
    <div className="site-shell">
      <div className="topline">
        <div className="topline-inner page-wrap">
          <span>{formatDate(new Date(), { weekday: 'long', day: 'numeric', month: 'long' })}</span>
          <span className="topline-note">Informação que aproxima.</span>
        </div>
      </div>

      <header className="masthead page-wrap">
        <button className="icon-button menu-toggle" aria-label="Abrir menu" onClick={() => setDrawerOpen(true)}><Menu /></button>
        <Link className="brand" to="/" aria-label="New News, página inicial">
          <span className="brand-mark"><i /><i /><i /></span>
          <span className="brand-type"><span className="brand-eyebrow">PORTAL DE NOTÍCIAS INDEPENDENTE</span><span className="brand-name">new<span>news</span><b>.</b></span></span>
        </Link>
        <form className="search-box" onSubmit={submitSearch} role="search">
          <Search size={17} strokeWidth={1.8} />
          <input aria-label="Buscar notícias" placeholder="Busque um assunto, lugar ou pessoa" value={query} onChange={(event) => setQuery(event.target.value)} />
          <kbd>↵</kbd>
        </form>
        <div className="header-actions"><a className="header-cta" href="#ultimas">Últimas notícias <ArrowUpRight size={15} /></a>{user ? <details className="account-dropdown"><summary className="header-account">{user.name?.split(' ')[0] || 'Minha conta'} <IconChevronDown size={15} /></summary><div className="account-popdown">{user.role === 'ADMIN' && <Link to="/admin"><IconShieldLock size={16} /> Painel administrativo</Link>}<Link to="/config"><IconUser size={16} /> Minha conta e preferências</Link><button onClick={async (event) => { event.currentTarget.closest('details')?.removeAttribute('open'); await logout(); navigate('/'); }}><IconLogout size={16} /> Sair da conta</button></div></details> : <Link className="header-account" to="/login">Entrar <ArrowUpRight size={14} /></Link>}</div>
      </header>

      <nav className="nav-bar" aria-label="Navegação principal">
        <div className="page-wrap nav-inner">
          <button className={!activeCategory ? 'nav-link active' : 'nav-link'} onClick={() => chooseCategory('')}><span className="nav-home-dot" /> Início</button>
          {categoryList.map((category) => <button key={category.id} className={activeCategory === category.id ? 'nav-link active' : 'nav-link'} onClick={() => chooseCategory(category.id)}>{category.label}</button>)}
          <a className="nav-link nav-about" href="#sobre">Sobre nós <ArrowUpRight size={13} /></a>
        </div>
      </nav>

      {drawerOpen && <div className="drawer-scrim" onClick={() => setDrawerOpen(false)}><aside className="mobile-drawer" onClick={(event) => event.stopPropagation()}><div className="drawer-heading"><Link className="brand drawer-brand" to="/"><span className="brand-mark"><i /><i /><i /></span><span className="brand-type"><span className="brand-name">new<span>news</span><b>.</b></span></span></Link><button className="icon-button" aria-label="Fechar menu" onClick={() => setDrawerOpen(false)}><X /></button></div><div className="drawer-links"><button onClick={() => chooseCategory('')}>Início</button>{categoryList.map((category) => <button key={category.id} onClick={() => chooseCategory(category.id)}>{category.label}</button>)}{user ? <Link to="/config">Minha conta</Link> : <Link to="/login">Entrar</Link>}</div><a className="drawer-about" href="#sobre" onClick={() => setDrawerOpen(false)}>Sobre o New News <ArrowUpRight size={14} /></a></aside></div>}

      <main id="inicio">
        <section className="category-strip page-wrap" aria-label="Explore por editoria">
          <div className="section-kicker"><Sparkles size={13} /><span>EXPLORE POR EDITORIA</span></div>
          <div className="category-row">
            {categoryList.map((category) => <button key={category.id} className={`category-chip ${activeCategory === category.id ? 'selected' : ''}`} onClick={() => chooseCategory(category.id)}><span className="category-icon" aria-hidden="true">{category.icon || <IconNews size={17} />}</span><span className="category-label">{category.label}</span></button>)}
          </div>
        </section>

        {(submittedQuery || activeCategory) && <div className="filter-notice page-wrap"><span>Exibindo {submittedQuery ? `resultados para “${submittedQuery}”` : `notícias de ${categoryList.find((item) => item.id === activeCategory)?.label || activeCategory}`}</span><button onClick={() => { setSubmittedQuery(''); setActiveCategory(''); setQuery(''); }}>Limpar filtro <X size={13} /></button></div>}

        {loading && !articles.length && <div className="loading-message page-wrap">Preparando as notícias…</div>}
        {!loading && !articles.length && <div className="empty-state page-wrap"><Search size={22} /><h3>{loadError ? 'Não foi possível carregar as notícias' : hasFilter ? 'Nenhuma notícia encontrada' : 'Nenhuma notícia publicada'}</h3><p>{hasFilter ? 'Não encontramos resultados para este filtro. Outras notícias aparecem abaixo.' : loadError ? 'Confira a conexão com o servidor e tente novamente.' : 'Ainda não há notícias disponíveis para exibir.'}</p>{hasFilter ? <button onClick={() => { setSubmittedQuery(''); setActiveCategory(''); setQuery(''); }}>Limpar busca e editoria</button> : loadError ? <button onClick={() => void loadData()}>Tentar novamente</button> : null}</div>}
        {articles.length > 0 && <section className="lead-area page-wrap" aria-label="Principais notícias">
          <div className="lead-heading"><span className="live-dot" /><span>{formatDate(new Date(), { weekday: 'long', day: '2-digit', month: 'long' }).toLocaleUpperCase('pt-BR')}</span><i /><span>DESTAQUES</span><span className={`connection-pill ${apiConnected ? 'connected' : ''}`}><span />{apiConnected ? 'API CONECTADA' : 'SEM CONEXÃO'}</span></div>
          <div className={`lead-grid ${articles.length === 1 ? 'single-story' : ''}`}>
            <article className="lead-main story-card">
              <StoryImage className="lead-photo" src={getArticleFields(hero).image} alt={getArticleFields(hero).title} />
              <div className="image-shade" />
              <span className="image-label"><span className="live-dot" /> {categoryOf(hero, categories)}</span>
              <div className="lead-copy"><div className="story-meta light"><span>{categoryOf(hero, categories).toUpperCase()}</span><span className="meta-separator">·</span><span>{formatDate(getArticleFields(hero).date, { day: '2-digit', month: 'short' }).toUpperCase()}</span></div><h1><Link to={newsPath(hero)} state={{ article: hero }}>{getArticleFields(hero).title}</Link></h1><p>{getArticleFields(hero).description}</p><Link className="read-link" to={newsPath(hero)} state={{ article: hero }}>Leia a matéria <ArrowRight size={16} /></Link></div>
              {user && <button className={`story-save ${bookmarks.includes(hero.id) ? 'saved' : ''}`} aria-label="Salvar destaque" onClick={() => toggleBookmark(hero)}><Bookmark size={17} fill={bookmarks.includes(hero.id) ? 'currentColor' : 'none'} /></button>}
            </article>
            <div className="lead-side">
              {feature && <article className="lead-feature story-card">
                <StoryImage className="feature-photo" src={getArticleFields(feature).image} alt={getArticleFields(feature).title} />
                <span className="image-label"><span className="live-dot" /> {categoryOf(feature, categories)}</span>
                <div className="feature-copy"><div className="story-meta light"><span>DESTAQUE</span><span className="meta-separator">·</span><span>{formatDate(getArticleFields(feature).date, { day: '2-digit', month: 'short' }).toUpperCase()}</span></div><h2><Link to={newsPath(feature)} state={{ article: feature }}>{getArticleFields(feature).title}</Link></h2><Link className="feature-arrow" to={newsPath(feature)} state={{ article: feature }} aria-label="Ler notícia em destaque"><ArrowUpRight size={18} /></Link></div>
              </article>}
              {sideStories.map((article, index) => <article key={article.id} className={`side-story ${index === 1 ? 'compact' : ''}`}><span className="side-number">0{index + 1}</span><div><div className="story-meta"><span>{categoryOf(article, categories).toUpperCase()}</span><span className="meta-separator">·</span><span>{formatDate(getArticleFields(article).date, { day: '2-digit', month: 'short' })}</span></div><h3><Link to={newsPath(article)} state={{ article }}>{getArticleFields(article).title}</Link></h3></div><button aria-label="Compartilhar notícia" onClick={() => shareArticle(article)}><ArrowUpRight size={16} /></button></article>)}
            </div>
          </div>
        </section>}

        {trending.length > 0 && <section className="ticker-band" aria-label="Notícias recentes"><div className="ticker-inner page-wrap"><span className="ticker-label"><Clock3 size={14} /> RECENTES</span><div className="ticker-track">{[...trending.slice(0, 3), ...trending.slice(0, 3)].map((article, index) => <Link key={`${article.id}-${index}`} to={newsPath(article)} state={{ article }}><span className="ticker-dot" />{getArticleFields(article).title}<ArrowUpRight size={12} /></Link>)}</div></div></section>}

        <section id="ultimas" className="latest-layout page-wrap">
          <div className="latest-main">
            <div className="section-heading"><div><span className="section-kicker"><span className="tiny-line" /> O QUE ESTÁ ACONTECENDO</span><h2>As últimas <em>notícias.</em></h2></div><a href="#mais-noticias" className="text-link">Ver todas <ArrowRight size={15} /></a></div>
            {loading ? <div className="loading-message">Atualizando o noticiário…</div> : filteredLatest.length > 0 ? <div className="news-list">{filteredLatest.slice(0, 7).map((article, index) => <NewsRow key={article.id} article={article} categories={categories} index={index} saved={bookmarks.includes(article.id)} onSave={() => toggleBookmark(article)} onShare={() => shareArticle(article)} canSave={Boolean(user)} />)}</div> : null}
            {!loading && hasFilter && articles.length === 0 && otherLatest.length > 0 && <><h3 className="other-news-heading">Enquanto isso, confira outras notícias</h3><div className="news-list">{otherLatest.map((article, index) => <NewsRow key={article.id} article={article} categories={categories} index={index} saved={bookmarks.includes(article.id)} onSave={() => toggleBookmark(article)} onShare={() => shareArticle(article)} canSave={Boolean(user)} />)}</div></>}
            {filteredLatest.length > 7 && <button className="load-more" onClick={() => setToast('Você está em dia com as notícias.')}>Carregar mais notícias <ArrowDownLeft size={15} /></button>}
          </div>
          {trending.length > 0 && <aside className="latest-sidebar">
            <div className="sidebar-heading"><span className="section-kicker"><span className="tiny-line" /> {hasPreferredFeed ? 'SEUS ASSUNTOS' : 'NO PORTAL'}</span><h2>{hasPreferredFeed ? <>Para você<em>.</em></> : <>Mais recentes<em>.</em></>}</h2></div>
            <div className="trending-card">{trending.map((article, index) => <article className="trending-item" key={article.id}><span className="trend-number">{String(index + 1).padStart(2, '0')}</span><div><div className="story-meta"><span>{categoryOf(article, categories).toUpperCase()}</span></div><h3><Link to={newsPath(article)} state={{ article }}>{getArticleFields(article).title}</Link></h3><span className="trend-time">{formatDate(getArticleFields(article).date, { day: '2-digit', month: 'short' })}</span></div></article>)}</div>
          </aside>}
        </section>

        {tags.length > 0 && <section id="mais-noticias" className="tag-section page-wrap"><div className="tag-intro"><span className="section-kicker"><Sparkles size={12} /> EXPLORE MAIS</span><h2>Assuntos do <em>momento.</em></h2><p>Temas identificados nas notícias publicadas.</p></div><div className="tag-list">{tags.slice(0, 10).map((item, index) => { const tag = pick(item, 'name'); return tag && <button key={item.id || tag} className="tag-pill" onClick={() => { setQuery(tag); setSubmittedQuery(tag); window.scrollTo({ top: 0, behavior: 'smooth' }); }}><span>{String(index + 1).padStart(2, '0')}</span> {tag} <ArrowUpRight size={13} /></button>; })}</div></section>}
      </main>

      <footer id="sobre" className="site-footer"><div className="footer-inner page-wrap"><a className="brand footer-brand" href="#inicio"><span className="brand-mark"><i /><i /><i /></span><span className="brand-type"><span className="brand-name">new<span>news</span><b>.</b></span></span></a><p>Informação com contexto. Jornalismo para entender melhor o mundo em que a gente vive.</p><div className="footer-bottom"><span>© {new Date().getFullYear()} New News. Feito com cuidado, no Brasil.</span><div><a href="#inicio">Sobre</a><a href="#inicio">Privacidade</a><a href="#inicio">Contato</a></div></div></div></footer>
      {toast && <div className="toast" role="status"><Check size={16} />{toast}<button aria-label="Fechar aviso" onClick={() => setToast('')}><X size={13} /></button></div>}
    </div>
  );
}

function newsPath(article) { return `/news/${encodeURIComponent(article.slug || article.id)}/${String(article.id).slice(0, 8)}`; }

function NewsRow({ article, categories, index, saved, onSave, onShare, canSave }) {
  const fields = getArticleFields(article);
  return <article className="news-row"><Link className="news-thumb" to={newsPath(article)} state={{ article }} aria-label={`Ler: ${fields.title}`}><StoryImage src={fields.image} alt={fields.title} /><span className="thumb-arrow"><ArrowUpRight size={16} /></span></Link><div className="news-row-copy"><div className="story-meta"><span>{categoryOf(article, categories).toUpperCase()}</span><span className="meta-separator">·</span><span>{formatDate(fields.date, { day: '2-digit', month: 'short', year: 'numeric' })}</span><span className="meta-separator">·</span><span>{fields.source}</span></div><h3><Link to={newsPath(article)} state={{ article }}>{fields.title}</Link></h3><p>{fields.description}</p>{fields.author && <span className="author-line">POR {fields.author.toUpperCase()}</span>}</div><div className="row-actions">{canSave && <button className={saved ? 'saved' : ''} aria-label={saved ? 'Remover dos favoritos' : 'Salvar nos favoritos'} onClick={onSave}><Bookmark size={16} fill={saved ? 'currentColor' : 'none'} /></button>}<button aria-label="Compartilhar notícia" onClick={onShare}><Copy size={15} /></button></div></article>;
}

function ApplicationRoutes() {
  const initAuth = useUserStore((state) => state.initAuth);
  const clearUser = useUserStore((state) => state.clearUser);
  const user = useUserStore((state) => state.user);
  useEffect(() => { void initAuth(); }, [initAuth]);
  useEffect(() => {
    document.documentElement.dataset.theme = user?.preferences?.theme === 'dark' ? 'dark' : 'light';
  }, [user?.preferences?.theme]);
  useEffect(() => {
    const onLogout = () => clearUser();
    window.addEventListener('auth:logout', onLogout);
    return () => window.removeEventListener('auth:logout', onLogout);
  }, [clearUser]);
  return <Routes>
    <Route path="/" element={<HomePortal />} />
    <Route path="/login" element={<LoginPage />} />
    <Route path="/register" element={<RegisterPage />} />
    <Route path="/news/:slug/:idPrefix" element={<ArticlePage />} />
    <Route path="/config" element={<ProtectedScreen><UserSettingsPage /></ProtectedScreen>} />
    <Route path="/admin" element={<ProtectedScreen><AdminOnlyScreen><AdminDashboardPage /></AdminOnlyScreen></ProtectedScreen>} />
    <Route path="*" element={<HomePortal />} />
  </Routes>;
}

export function App() { return <BrowserRouter><ApplicationRoutes /></BrowserRouter>; }
export default App;
