import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { IconArrowLeft, IconArrowRight, IconBookmark, IconChartBar, IconEye, IconLogout, IconNews, IconSettings, IconShieldLock, IconUser, IconUsers } from '@tabler/icons-react';
import { adminService, authService, newsService, userService } from '../services/index.js';
import { useUserStore } from '../stores/userStore.js';

const dataOf = (response) => response?.data?.data ?? response?.data ?? response;
const get = (item, ...keys) => keys.map((key) => item?.[key]).find((value) => value !== undefined && value !== null);
const dateOf = (value) => value ? new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long' }).format(new Date(value)) : '';
const articleUrl = (item) => `/news/${encodeURIComponent(item.slug || item.id)}/${String(item.id).slice(0, 8)}`;
const externalUrl = (value) => {
  try {
    const parsed = new URL(value);
    return ['http:', 'https:'].includes(parsed.protocol) ? parsed.href : '';
  } catch {
    return '';
  }
};

export function ProtectedScreen({ children }) {
  const user = useUserStore((state) => state.user);
  const loading = useUserStore((state) => state.isLoadingUser);
  if (loading) return <div className="account-loading">Verificando sua sessão…</div>;
  return user ? children : <Navigate to="/login" replace />;
}

export function AdminOnlyScreen({ children }) {
  const user = useUserStore((state) => state.user);
  if (user?.role !== 'ADMIN') return <Navigate to="/config" replace />;
  return children;
}

function AccountFrame({ eyebrow, title, description, children }) {
  return <main className="account-shell"><div className="account-top"><Link to="/" className="back-link"><IconArrowLeft size={16} /> Voltar às notícias</Link><span className="section-kicker">NEW NEWS · CONTA</span></div><header className="account-heading"><span className="account-eyebrow">{eyebrow}</span><h1>{title}</h1><p>{description}</p></header>{children}</main>;
}

export function LoginPage() {
  const navigate = useNavigate();
  const login = useUserStore((state) => state.login);
  const user = useUserStore((state) => state.user);
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to="/config" replace />;
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError('');
    try { const result = await authService.login(form); if (!result?.data?.accessToken) throw new Error('A resposta de autenticação está incompleta.'); login(result.data); navigate('/', { replace: true }); }
    catch (err) { setError(err.response?.data?.error || err.message || 'Não foi possível entrar. Confira seus dados.'); }
    finally { setBusy(false); }
  }
  return <AccountFrame eyebrow="BOM TER VOCÊ DE VOLTA" title="Entre na sua conta." description="Acesse seus favoritos e continue acompanhando o que importa."><form className="account-form" onSubmit={submit}><label>E-mail<input type="email" autoComplete="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label><label>Senha<input type="password" autoComplete="current-password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></label>{error && <div className="form-error" role="alert">{error}</div>}<button className="account-submit" disabled={busy}>{busy ? 'Entrando…' : 'Entrar'} <IconArrowRight size={17} /></button><p className="account-switch">Ainda não tem uma conta? <Link to="/register">Cadastre-se</Link></p></form></AccountFrame>;
}

export function RegisterPage() {
  const navigate = useNavigate(); const login = useUserStore((state) => state.login);
  const [form, setForm] = useState({ name: '', email: '', password: '' }); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError('');
    try { const result = await authService.register(form); if (!result?.data?.accessToken) throw new Error('A resposta do cadastro está incompleta.'); login(result.data); navigate('/', { replace: true }); }
    catch (err) { setError(err.response?.data?.error || err.message || 'Não foi possível criar a conta.'); }
    finally { setBusy(false); }
  }
  return <AccountFrame eyebrow="SUA LEITURA, DO SEU JEITO" title="Crie sua conta." description="Salve matérias para ler depois e personalize sua experiência."><form className="account-form" onSubmit={submit}><label>Nome completo<input autoComplete="name" minLength="2" maxLength="100" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label><label>E-mail<input type="email" autoComplete="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label><label>Senha<input type="password" autoComplete="new-password" minLength="8" maxLength="100" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /><small>Use pelo menos 8 caracteres.</small></label>{error && <div className="form-error" role="alert">{error}</div>}<button className="account-submit" disabled={busy}>{busy ? 'Criando conta…' : 'Criar conta'} <IconArrowRight size={17} /></button><p className="account-switch">Já tem uma conta? <Link to="/login">Entrar</Link></p></form></AccountFrame>;
}

export function ArticlePage() {
  const { slug, idPrefix } = useParams(); const user = useUserStore((state) => state.user);
  const location = useLocation();
  const [article, setArticle] = useState(null); const [related, setRelated] = useState([]); const [saved, setSaved] = useState(false); const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    newsService.getNewsBySlugAndPrefix(slug, idPrefix).then((result) => { if (!active) return; const item = dataOf(result); setArticle(item); return newsService.getRelatedNews(item.id, { limit: 4 }); }).then((result) => { if (active && result) setRelated(dataOf(result)?.news || dataOf(result) || []); }).catch((err) => { if (!active) return; if (location.state?.article) setArticle(location.state.article); else setError(err.response?.data?.error || 'Não foi possível carregar esta notícia.'); });
    return () => { active = false; };
  }, [slug, idPrefix, location.state]);
  useEffect(() => {
    let active = true;
    if (!user || !article?.id) { setSaved(false); return () => { active = false; }; }
    userService.getBookmarks().then((response) => { if (active) setSaved((response.data || []).some((row) => row.news?.id === article.id)); }).catch(() => {});
    return () => { active = false; };
  }, [user?.id, article?.id]);
  async function toggleSaved() {
    if (!user) return;
    try { const result = dataOf(await userService.toggleBookmark(article.id)); setSaved(Boolean(result.bookmarked)); }
    catch (err) { setError(err.response?.data?.error || 'Não foi possível atualizar os favoritos.'); }
  }
  if (error && !article) return <AccountFrame eyebrow="LEITURA" title="Notícia indisponível." description={error}><Link className="account-submit" to="/">Voltar à página inicial</Link></AccountFrame>;
  if (!article) return <div className="account-loading">Carregando notícia…</div>;
  const title = get(article, 'title') || ''; const image = get(article, 'image_url', 'imageUrl'); const category = get(article.category, 'label', 'name') || ''; const publishedDate = dateOf(get(article, 'published_at', 'publishedAt')); const source = get(article, 'source') || 'Redação New News';
  const sourceUrl = externalUrl(get(article, 'url', 'link'));
  return <main className="reading-shell"><div className="reading-toolbar"><Link to="/" className="back-link"><IconArrowLeft size={16} /> Todas as notícias</Link><div className="reading-actions">{sourceUrl && <a className="source-link-primary" href={sourceUrl} target="_blank" rel="noopener noreferrer">Ler notícia no site da fonte <IconArrowRight size={17} /></a>}{user ? <button className={`reading-save ${saved ? 'saved' : ''}`} onClick={toggleSaved}><IconBookmark size={17} /> {saved ? 'Salva' : 'Salvar para depois'}</button> : <Link className="reading-signin" to="/login">Entre para salvar esta notícia</Link>}</div></div><article className="reading-article"><div className="story-meta"><span>{[category, publishedDate, source].filter(Boolean).join(' · ')}</span></div><h1>{title}</h1><p className="reading-deck">{get(article, 'description') || ''}</p>{image && <img className="reading-cover" src={image} alt="" />}<div className="reading-byline">Por <strong>{get(article, 'author') || 'Redação New News'}</strong><span> · </span>{get(article, 'source') || ''}</div><div className="reading-body"><p>{get(article, 'description') || title}</p><div className="source-note">A notícia original é publicada por {get(article, 'source') || 'esta fonte'}. Leia a cobertura completa e as atualizações diretamente no site da publicação.</div>{sourceUrl && <a className="source-link" href={sourceUrl} target="_blank" rel="noopener noreferrer">Ler a matéria original <IconArrowRight size={16} /></a>}</div></article>{related.length > 0 && <section className="related-reading"><span className="section-kicker">CONTINUE A LEITURA</span><h2>Você também pode gostar</h2><div className="related-grid">{related.map((item) => <Link className="related-card" key={item.id} to={articleUrl(item)}><img src={get(item, 'image_url', 'imageUrl') || ''} alt="" loading="lazy" /><span><small>{get(item.category, 'label', 'name') || 'Notícia relacionada'}</small><strong>{item.title}</strong></span><IconArrowRight size={17} /></Link>)}</div></section>}</main>;
}

export function UserSettingsPage() {
  const user = useUserStore((state) => state.user);
  const updateProfile = useUserStore((state) => state.updateUserProfile);
  const updatePreferences = useUserStore((state) => state.updateUserPreferences);
  const logout = useUserStore((state) => state.logout);
  const navigate = useNavigate();
  const [bookmarks, setBookmarks] = useState([]);
  const [availableCategories, setAvailableCategories] = useState([]);
  const [profile, setProfile] = useState({ name: user?.name || '', bio: user?.bio || '' });
  const [preferences, setPreferences] = useState({
    theme: user?.preferences?.theme || 'system',
    emailNotifications: user?.preferences?.emailNotifications ?? true,
    newsletter: user?.preferences?.newsletter ?? false,
    favoriteCategories: user?.preferences?.favoriteCategories || [],
  });
  const [password, setPassword] = useState({ currentPassword: '', newPassword: '' });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [activeSection, setActiveSection] = useState('profile');

  useEffect(() => {
    userService.getBookmarks().then((result) => setBookmarks((result.data || []).map((item) => item.news).filter(Boolean)))
      .catch((err) => setError(err.response?.data?.error || 'Não foi possível carregar os favoritos.'));
    newsService.getCategories().then((result) => setAvailableCategories(dataOf(result) || [])).catch(() => {});
  }, []);

  async function saveProfile(event) {
    event.preventDefault(); setError('');
    try { await updateProfile(profile); setMessage('Seus dados foram atualizados.'); }
    catch (err) { setError(err.response?.data?.error || 'Não foi possível salvar o perfil.'); }
  }
  async function savePreferences(event) {
    event.preventDefault(); setError('');
    try { await updatePreferences(preferences); setMessage('Preferências salvas.'); }
    catch (err) { setError(err.response?.data?.error || 'Não foi possível salvar as preferências.'); }
  }
  async function changePassword(event) {
    event.preventDefault(); setError('');
    try { await userService.updatePassword(password); setPassword({ currentPassword: '', newPassword: '' }); setMessage('Senha alterada com sucesso.'); }
    catch (err) { setError(err.response?.data?.error || 'Não foi possível alterar a senha.'); }
  }
  function toggleFavoriteCategory(category) {
    const current = preferences.favoriteCategories;
    setPreferences({ ...preferences, favoriteCategories: current.includes(category) ? current.filter((item) => item !== category) : [...current, category] });
  }

  return <AccountFrame eyebrow="SUA CONTA" title={`Olá, ${user?.name?.split(' ')[0] || 'leitor'}.`} description="Escolha uma seção no menu para gerenciar sua conta.">
    <div className="account-workspace">
      <aside className="account-sidebar"><span>MINHA CONTA</span>
        {user?.role === 'ADMIN' && <Link className="account-admin-link" to="/admin"><IconShieldLock size={18} /> Painel administrativo <IconArrowRight size={15} /></Link>}
        <button className={activeSection === 'profile' ? 'active' : ''} onClick={() => setActiveSection('profile')}><IconUser size={18} /> Dados pessoais</button>
        <button className={activeSection === 'preferences' ? 'active' : ''} onClick={() => setActiveSection('preferences')}><IconSettings size={18} /> Preferências</button>
        <button className={activeSection === 'security' ? 'active' : ''} onClick={() => setActiveSection('security')}><IconShieldLock size={18} /> Segurança</button>
        <button className={activeSection === 'saved' ? 'active' : ''} onClick={() => setActiveSection('saved')}><IconBookmark size={18} /> Notícias salvas <span>{bookmarks.length}</span></button>
        <button className="account-sidebar-logout" onClick={async () => { await logout(); navigate('/'); }}><IconLogout size={18} /> Sair da conta</button>
      </aside>
      <div className="account-content">
        {message && <div className="form-success" role="status">{message}</div>}{error && <div className="form-error" role="alert">{error}</div>}
        {activeSection === 'profile' && <section className="account-panel"><div className="account-panel-heading"><IconUser size={20} /><div><h2>Dados pessoais</h2><p>Atualize as informações do seu perfil.</p></div></div><form className="settings-card" onSubmit={saveProfile}><label>Nome<input required minLength="2" value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} /></label><label>E-mail<input value={user?.email || ''} disabled /></label><label>Sobre você<textarea maxLength="500" value={profile.bio} onChange={(e) => setProfile({ ...profile, bio: e.target.value })} /></label><button className="small-save">Salvar dados</button></form></section>}
        {activeSection === 'preferences' && <section className="account-panel"><div className="account-panel-heading"><IconSettings size={20} /><div><h2>Preferências</h2><p>Escolha como quer receber e acompanhar notícias.</p></div></div><form className="settings-card" onSubmit={savePreferences}><label>Tema<select value={preferences.theme} onChange={(e) => setPreferences({ ...preferences, theme: e.target.value })}><option value="system">Seguir dispositivo</option><option value="light">Claro</option><option value="dark">Escuro</option></select></label><label className="check-setting"><input type="checkbox" checked={preferences.emailNotifications} onChange={(e) => setPreferences({ ...preferences, emailNotifications: e.target.checked })} /> Receber novidades por e-mail</label><label className="check-setting"><input type="checkbox" checked={preferences.newsletter} onChange={(e) => setPreferences({ ...preferences, newsletter: e.target.checked })} /> Assinar a carta New News</label><div className="preferred-categories"><strong>Notícias preferidas</strong><p>Escolha os assuntos que você quer acompanhar.</p><div>{availableCategories.map((category) => { const value = category.name || category.id; return <label className="check-setting" key={category.id || value}><input type="checkbox" checked={preferences.favoriteCategories.includes(value)} onChange={() => toggleFavoriteCategory(value)} /> {category.label || value}</label>; })}</div></div><button className="small-save">Salvar preferências</button></form></section>}
        {activeSection === 'security' && <section className="account-panel"><div className="account-panel-heading"><IconShieldLock size={20} /><div><h2>Segurança</h2><p>Altere a senha usada para entrar na sua conta.</p></div></div><form className="settings-card" onSubmit={changePassword}><label>Senha atual<input type="password" autoComplete="current-password" required value={password.currentPassword} onChange={(e) => setPassword({ ...password, currentPassword: e.target.value })} /></label><label>Nova senha<input type="password" autoComplete="new-password" minLength="8" required value={password.newPassword} onChange={(e) => setPassword({ ...password, newPassword: e.target.value })} /><small>Mínimo de 8 caracteres.</small></label><button className="small-save">Alterar senha</button></form></section>}
        {activeSection === 'saved' && <section className="account-panel"><div className="account-panel-heading"><IconBookmark size={20} /><div><h2>Notícias salvas</h2><p>Matérias que você guardou para ler depois.</p></div></div><div className="saved-section">{bookmarks.length ? bookmarks.map((item) => <Link className="saved-row" key={item.id} to={articleUrl(item)}><span>{item.title}</span><IconArrowRight size={16} /></Link>) : <p className="empty-saved">Suas notícias favoritas aparecerão aqui.</p>}</div></section>}
      </div>
    </div>
  </AccountFrame>;
}

export function AdminDashboardPage() {
  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [publishedNews, setPublishedNews] = useState([]);
  const [error, setError] = useState('');
  const [activeSection, setActiveSection] = useState('overview');
  useEffect(() => {
    Promise.all([adminService.getStats(), adminService.getUsers({ limit: 100 }), newsService.getNews({ limit: 12 })])
      .then(([statsResponse, usersResponse, newsResponse]) => {
        setStats(dataOf(statsResponse));
        setUsers(dataOf(usersResponse) || []);
        setPublishedNews(dataOf(newsResponse) || []);
      })
      .catch((err) => setError(err.response?.data?.error || 'Não foi possível carregar os dados administrativos.'));
  }, []);
  async function changeRole(user, role) {
    try {
      await adminService.updateUser(user.id, { role });
      setUsers((current) => current.map((item) => item.id === user.id ? { ...item, role } : item));
    } catch (err) { setError(err.response?.data?.error || 'Não foi possível alterar o perfil.'); }
  }

  return <AccountFrame eyebrow="VISÃO DA REDAÇÃO" title="Painel administrativo." description="Acompanhe a audiência e gerencie as contas da plataforma.">
    <div className="admin-toolbar"><Link to="/config" className="back-link"><IconArrowLeft size={16} /> Minha conta</Link><span><IconShieldLock size={16} /> Acesso de administrador</span></div>
    {error && <div className="form-error" role="alert">{error}</div>}
    {!stats && !error ? <div className="account-loading">Carregando indicadores…</div> : stats && <div className="admin-workspace">
      <aside className="admin-sidebar"><span>PAINEL ADMINISTRATIVO</span>
        <button className={activeSection === 'overview' ? 'active' : ''} onClick={() => setActiveSection('overview')}><IconChartBar size={18} /> Visão geral</button>
        <button className={activeSection === 'reads' ? 'active' : ''} onClick={() => setActiveSection('reads')}><IconEye size={18} /> Leituras</button>
        <button className={activeSection === 'saves' ? 'active' : ''} onClick={() => setActiveSection('saves')}><IconBookmark size={18} /> Favoritos</button>
        <button className={activeSection === 'published' ? 'active' : ''} onClick={() => setActiveSection('published')}><IconNews size={18} /> Publicadas</button>
        <button className={activeSection === 'users' ? 'active' : ''} onClick={() => setActiveSection('users')}><IconUsers size={18} /> Usuários</button>
      </aside>
      <div className="admin-main"><section className="admin-panel">
        {activeSection === 'overview' && <><div className="admin-panel-heading"><IconChartBar size={22} /><div><h2>Visão geral</h2><p>Resumo da atividade do portal.</p></div></div><div className="metric-grid"><Metric icon={<IconEye />} value={stats.news?.totalViews || 0} label="Leituras" /><Metric icon={<IconBookmark />} value={stats.bookmarks?.total || 0} label="Favoritos salvos" /><Metric icon={<IconUser />} value={stats.users?.total || 0} label="Contas cadastradas" /><Metric icon={<IconNews />} value={stats.news?.published || 0} label="Notícias publicadas" /></div></>}
        {activeSection === 'reads' && <><div className="admin-panel-heading"><IconEye size={22} /><div><h2>Notícias mais lidas</h2><p>Matérias com mais acessos no portal.</p></div></div><Ranking title="Ranking de leituras" icon={<IconEye />} items={stats.topViewed || []} metric={(item) => `${item.viewsCount || 0} leituras`} /></>}
        {activeSection === 'saves' && <><div className="admin-panel-heading"><IconBookmark size={22} /><div><h2>Notícias favoritas</h2><p>Matérias mais salvas pelos leitores.</p></div></div><Ranking title="Ranking de favoritos" icon={<IconBookmark />} items={stats.topSaved || []} metric={(item) => `${item.savedCount || 0} favoritos`} /></>}
        {activeSection === 'published' && <><div className="admin-panel-heading"><IconNews size={22} /><div><h2>Notícias publicadas</h2><p>{stats.news?.published || 0} notícias disponíveis para os leitores.</p></div></div><div className="published-news-grid">{publishedNews.map((item) => <Link className="published-news-card" key={item.id} to={articleUrl(item)}><img src={get(item, 'image_url', 'imageUrl') || ''} alt="" loading="lazy" /><span><small>{get(item.category, 'label', 'name') || 'Notícia'}</small><strong>{item.title}</strong><em>{dateOf(get(item, 'published_at', 'publishedAt'))}</em></span></Link>)}</div></>}
        {activeSection === 'users' && <><div className="admin-panel-heading"><IconUsers size={22} /><div><h2>Contas de usuários</h2><p>Consulte e gerencie o nível de acesso das contas.</p></div></div><div className="user-table">{users.map((item) => <div className="user-row" key={item.id}><div><strong>{item.name}</strong><span>{item.email}</span></div><span>{item._count?.bookmarks || 0} salvas</span><select aria-label={`Perfil de ${item.name}`} value={item.role} onChange={(e) => changeRole(item, e.target.value)}><option value="USER">Leitor</option><option value="ADMIN">Administrador</option></select></div>)}</div></>}
      </section></div>
    </div>}
  </AccountFrame>;
}

function Metric({ icon, value, label }) { return <div className="metric-card">{icon}<strong>{Number(value).toLocaleString('pt-BR')}</strong><span>{label}</span></div>; }
function Ranking({ title, icon, items, metric }) { return <section className="ranking-card"><h2>{icon}{title}</h2>{items.length ? items.map((item, index) => <Link className="ranking-row" key={item.id} to={articleUrl(item)}><span className="ranking-number">0{index + 1}</span><span className="ranking-title">{item.title}</span><span className="ranking-value">{metric(item)}</span></Link>) : <p className="empty-saved">Ainda não há dados de leitura.</p>}</section>; }
