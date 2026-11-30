import { useEffect, useState } from 'react';

import '../styles/admin.css';









// Ícones opcionais: adicionar os PNGs em src/img/icons.

const arquivos = import.meta.glob<string>('../img/**/*.{png,jpg,jpeg,webp,svg}', { eager: true, query: '?url', import: 'default' });
function imagem(caminho: string | null): string {
  if (!caminho) return '';
  const valor = caminho.trim().replace(/\\/g, '/');
  if (/^https?:\/\//i.test(valor)) return valor;
  const relativo = valor.replace(/^\/+/, '').replace(/^(?:src\/)?img\//, '');
  return arquivos[`../img/${relativo}`] || `/${relativo}`;
}
const icone = (nome: string, fallback = '') => arquivos[`../img/icons/${nome}.png`] || arquivos[`../img/logos/${nome}.png`] || arquivos[`../img/${nome}.png`] || fallback;
const cart = icone('cart'), lojaIcon = icone('loja'), tempo = icone('3'), cozinha = icone('4'), dinheiro = icone('5');
const logo = icone('logo-header');

function Icone({ nome, fallback = '', classe = 'pm-admin-img' }: { nome: string; fallback?: string; classe?: string }) {

  const src = icone(nome, fallback);

  return src ? <img className={classe} src={src} alt="" /> : null;

}



type Loja = { abertura_automatica?: boolean; id_loja: number; nome: string; caminho_logo: string | null; ativo: boolean };

type RespostaLoja = { possui_loja: boolean; loja: Loja | null; catalogo?: { categorias: number; produtos: number; disponiveis: number; indisponiveis: number } | null; indicadores?: Indicadores | null; pedidos?: Pedido[] | null };

type Indicadores = { hoje: number; preparando: number; prontos: number; faturamento: number; ticket: number };
type Pedido = { id: number; numero_pedido: string; nome_cliente: string; total: number | string; situacao: string; criado_em: string; itens: number | null };
const moeda = (v: number | string) => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
function LogoLoja({ loja }: { loja: Loja }) {
  const [falhou, setFalhou] = useState(false);
  const src = imagem(loja.caminho_logo);
  useEffect(() => setFalhou(false), [src]);
  return src && !falhou ? <img src={src} alt={`Logo de ${loja.nome}`} onError={() => setFalhou(true)} /> : <span>{loja.nome.charAt(0).toUpperCase()}</span>;
}
type Tela = 'visao' | 'pedidos' | 'cardapio' | 'personalizacao' | 'configuracoes' | 'avaliacoes';

const menu: { id: Tela; icone: string; titulo: string }[] = [

  { id: 'visao', icone: icone('dashboard'), titulo: 'Visão geral' },

  { id: 'pedidos', icone: icone('pedidos', cart), titulo: 'Pedidos' },

  { id: 'cardapio', icone: icone('cardapio'), titulo: 'Cardápio' },

  { id: 'personalizacao', icone: icone('personalizacao'), titulo: 'Personalização' },

  { id: 'avaliacoes', icone: icone('avaliacoes', icone('check')), titulo: 'Avaliações' },
  { id: 'configuracoes', icone: icone('configuracoes'), titulo: 'Configurações' },

];

export default function Admin() {

  const [loja, setLoja] = useState<Loja | null>(null);



  const [indicadores, setIndicadores] = useState<Indicadores | null>(null);
  const [pedidos, setPedidos] = useState<Pedido[] | null>(null);
  const [carregando, setCarregando] = useState(true);

  const [erro, setErro] = useState('');

  const [tela, setTela] = useState<Tela>('visao');

  const [busca, setBusca] = useState('');

  const [menuAberto, setMenuAberto] = useState(false);

  const [salvando, setSalvando] = useState(false);
  const [erroOperacao, setErroOperacao] = useState('');
  async function alternarLoja() {
    if (!loja || salvando) return;
    setSalvando(true); setErroOperacao('');
    try {
      const r = await fetch('/api/admin/operacao', { method: 'PATCH', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ativo: !loja.ativo }) });
      if (!r.ok) throw new Error('Não foi possível alterar a operação.');
      const d = await r.json();
      setLoja(atual => atual ? { ...atual, ativo: d.ativo, abertura_automatica: d.abertura_automatica } : atual);
    } catch (e) { setErroOperacao(e instanceof Error ? e.message : 'Erro ao salvar.'); }
    finally { setSalvando(false); }
  }
  async function carregarLoja(signal?: AbortSignal, silencioso = false) {

    if (!silencioso) setCarregando(true);

    setErro('');

    try {

      const resposta = await fetch('/api/admin/loja', { credentials: 'include', signal });

      if (resposta.status === 401 || resposta.status === 403) {

        window.location.replace('/');

        return;

      }

      if (!resposta.ok) { const corpo = await resposta.json().catch(() => null); throw new Error(`API ${resposta.status}: ${corpo?.erro || 'Não foi possível consultar sua loja.'}`); }

      const dados: RespostaLoja = await resposta.json();

      if (!dados.possui_loja || !dados.loja) {

        window.location.replace('/');

        return;

      }

      if (!signal?.aborted) { setLoja(dados.loja); setIndicadores(dados.indicadores ?? null); setPedidos(dados.pedidos ?? null); }

    } catch (error) {

      if (silencioso) throw error;
      if (!signal?.aborted) setErro(error instanceof Error ? error.message : 'Erro ao carregar a loja.');

    } finally {

      if (!signal?.aborted) setCarregando(false);

    }

  }

  useEffect(() => {

    const controller = new AbortController();

    void carregarLoja(controller.signal);

    return () => controller.abort();

  }, []);

  useEffect(() => { if (tela !== "visao" || salvando) return; const c = new AbortController(); const atualizar = async () => { try { const r = await fetch("/api/admin/operacao", { credentials: "include", signal: c.signal }); if (r.ok) { const d = await r.json(); if (!c.signal.aborted) setLoja(l => l ? { ...l, ...d } : l); } } catch { } }; const timer = setInterval(() => void atualizar(), 15000); return () => { c.abort(); clearInterval(timer); }; }, [tela, salvando]);
  if (carregando) return <main className="pm-admin-estado">Carregando sua loja...</main>;

  if (erro) return <main className="pm-admin-estado"><h2>Não foi possível carregar o painel</h2><p>{erro}</p><button onClick={() => void carregarLoja()}>Tentar novamente</button></main>;

  if (!loja) return null;

  const titulo = tela === 'avaliacoes' ? 'Avaliações' : menu.find(item => item.id === tela)?.titulo ?? 'Visão geral';

  const hoje = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());

  return (

    <div className="pm-admin">

      <aside className={`pm-admin-sidebar ${menuAberto ? 'pm-admin-sidebar-aberta' : ''}`}>

        <div className="pm-admin-marca">{logo ? <img className="pm-admin-marca-imagem" src={logo} alt="Pastry Menu" /> : <strong>Pastry Menu</strong>}<div><small>GESTÃO DA UNIDADE</small></div></div>

        <nav className="pm-admin-menu" aria-label="Menu administrativo">

          {menu.map(item => <button key={item.id} type="button" className={tela === item.id ? 'ativo' : ''} onClick={() => { setTela(item.id); setMenuAberto(false); }}>{item.icone && <img className="pm-admin-menu-icone" src={item.icone} alt="" />}{item.titulo}{tela === item.id && <span className="pm-admin-menu-ponto" />}</button>)}

        </nav>


        <a className="pm-admin-voltar" href="/"><Icone nome="sair" fallback={lojaIcon} /> <span>Sair do painel</span></a>

      </aside>

      <div className="pm-admin-direita">

        <header className="pm-admin-barra">

          <button type="button" className="pm-admin-mobile-menu" onClick={() => setMenuAberto(!menuAberto)} aria-label="Abrir menu"><Icone nome="menu" />{!icone('menu') && 'Menu'}</button>

          <strong>Pastry Menu <span>Admin</span></strong>

          <label className="pm-admin-busca"><Icone nome="pesquisa" /><input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar pedidos ou itens..." aria-label="Busca (ainda não integrada)" disabled /><small>Em breve</small></label>





          <Icone nome="notificacao" classe="pm-admin-topo-icone" /><Icone nome="ajuda" classe="pm-admin-topo-icone" />

        </header>

        <main className="pm-admin-conteudo">

          <div className="pm-admin-cabecalho"><div><p className="pm-admin-data">{hoje}</p><h1>{titulo}</h1></div><div className="pm-admin-perfil"><LogoLoja loja={loja} /><div><strong>{loja.nome}</strong><small>Estabelecimento</small></div></div></div>

          {tela === 'visao' && <>

            <section className="pm-admin-operacao"><span className={`pm-admin-indicador ${loja.ativo ? '' : 'inativo'}`} /><div><strong>{loja.ativo ? 'Loja aberta' : 'Loja fechada'}</strong><span>{loja.ativo ? 'Recebendo pedidos' : 'Não recebendo novos pedidos'}</span>{erroOperacao && <span role="alert">{erroOperacao}</span>}</div><button type="button" className="pm-admin-switch" role="switch" aria-checked={!!loja.ativo} aria-label="Loja aberta" disabled={salvando} onClick={() => void alternarLoja()}><span /></button><HorarioResumo /></section>

            <div className="pm-admin-cards">

              <article className="pm-admin-card"><div><span>Pedidos hoje</span><b><Icone nome="cart" /></b></div><strong>{indicadores?.hoje ?? "—"}</strong><small>Pedidos de hoje</small></article>

              <article className="pm-admin-card"><div><span>Em preparação</span><b><Icone nome="4" /></b></div><strong className="laranja">{indicadores?.preparando ?? "—"}</strong><small>Pedidos em produção</small></article>

              <article className="pm-admin-card"><div><span>Faturamento</span><b><Icone nome="5" /></b></div><strong>{indicadores ? moeda(indicadores.faturamento) : "—"}</strong><small>Concluídos entre os pedidos de hoje</small></article>

              <article className="pm-admin-card"><div><span>Ticket médio</span><b><Icone nome="ticket" fallback={dinheiro} /></b></div><strong>{indicadores ? moeda(indicadores.ticket) : "—"}</strong><small>Média dos pedidos de hoje concluídos</small></article>

            </div>

            <GraficoVendas />
            <section className="pm-admin-painel pm-admin-grafico"><div className="pm-admin-painel-topo"><h2>Avaliações da loja</h2><button onClick={() => setTela('avaliacoes')}>Ver avaliações</button></div><Avaliacoes resumo /></section>

            <div className="pm-admin-dashboard-grid">

              <section className="pm-admin-painel"><div className="pm-admin-painel-topo"><div><h2>Pedidos recentes</h2><p>Acompanhamento de pedidos em fluxo na cozinha</p></div><button type="button" onClick={() => setTela('pedidos')}>Ver pedidos</button></div><div className="pm-admin-tabela-scroll"><table><thead><tr><th>ID</th><th>CLIENTE</th><th>ITENS</th><th>TOTAL</th><th>STATUS DO PEDIDO</th></tr></thead><tbody>{pedidos?.length ? pedidos.slice(0, 5).map(p => <tr key={p.id}><td>{p.numero_pedido}</td><td>{p.nome_cliente}</td><td>{p.itens ?? "—"}</td><td>{moeda(p.total)}</td><td>{p.situacao}</td></tr>) : <tr><td colSpan={5} className="pm-admin-tabela-vazia">{pedidos ? "Nenhum pedido cadastrado." : "Dados de pedidos indisponíveis."}</td></tr>}</tbody></table></div><div className="pm-admin-painel-rodape"><span>{pedidos ? `${pedidos.length} pedidos carregados` : "Dados indisponíveis"}</span><button type="button" onClick={() => setTela('pedidos')}>Ver todos os pedidos</button></div></section>

              <section className="pm-admin-painel pm-admin-resumo"><h2>Resumo da operação</h2><div className="pm-admin-resumo-item preparando"><span><Icone nome="4" /></span><div><strong>Em preparação</strong><small>Pedidos em produção</small></div><b>{indicadores?.preparando ?? "—"}</b></div><div className="pm-admin-resumo-item prontos">{icone('check') && <span><Icone nome="check" /></span>}<div><strong>Prontos</strong><small>Aguardando retirada</small></div><b>{indicadores?.prontos ?? "—"}</b></div><div className="pm-admin-resumo-item atrasados"><span><Icone nome="alerta" fallback={tempo} /></span><div><strong>Atrasados</strong><small>Pedidos em espera</small></div><b>—</b></div><div className="pm-admin-destaque"><strong>Destaques da cozinha</strong><p>Informações de produtos mais vendidos aparecerão aqui após a integração dos pedidos.</p></div><button type="button" className="pm-admin-acao" disabled>Lançar pedido manual · Em breve</button></section>

            </div>

          </>}

          {tela === 'avaliacoes' && <Avaliacoes />}
          {tela === 'pedidos' && <PedidosPainel pedidos={pedidos} atualizar={() => carregarLoja(undefined, true)} />}

          {tela === 'cardapio' && <section className="pm-admin-painel pm-admin-pagina"><h2>Cardápio</h2><p>Organize categorias, produtos e preços da sua loja.</p><div className="pm-admin-aviso">O gerenciamento de produtos será exibido aqui quando a API do cardápio estiver conectada. Nenhum produto fictício foi adicionado.</div></section>}

          {tela === 'personalizacao' && <Personalizacao atualizar={() => carregarLoja(undefined, true)} />}

          {tela === 'configuracoes' && <section className="pm-admin-painel pm-admin-pagina"><h2>Configurações da loja</h2><p>Dados atuais do seu estabelecimento.</p><div className="pm-admin-config-lista"><div><span>Nome da loja</span><strong>{loja.nome}</strong></div><div><span>ID do estabelecimento</span><strong>{loja.id_loja}</strong></div><div><span>Situação</span><strong>{loja.ativo ? 'Aberta' : 'Fechada'}</strong></div></div><div className="pm-admin-aviso">A edição será habilitada quando a rota de atualização do estabelecimento estiver confirmada. A criação de novas lojas permanece indisponível.</div></section>}



        </main>

      </div>

    </div>

  );

}


type Periodo = 'dia' | 'semana' | 'mes';
type Serie = { nome: string; valores: number[]; receitas?: number[] };
function GraficoVendas() {
  const [periodo, setPeriodo] = useState<Periodo>('semana');
  const [dados, setDados] = useState<{ rotulos: string[]; series: Serie[] } | null>(null);
  const [foco, setFoco] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [erro, setErro] = useState('');
  useEffect(() => {
    const c = new AbortController(); setDados(null); setErro(''); setFoco(null); setHover(null);
    fetch(`/api/admin/vendas?periodo=${periodo}`, { credentials: 'include', signal: c.signal }).then(async r => { if (!r.ok) throw new Error('Dados de vendas indisponíveis.'); return r.json(); }).then(d => { if (!c.signal.aborted) setDados(d); }).catch(e => { if (!c.signal.aborted) setErro(e.message); }); return () => c.abort();
  }, [periodo]);
  const cores = ['#2878e8', '#d53b32', '#d89b00', '#219653', '#8855bb'];
  const max = Math.max(4, ...(dados?.series.flatMap(s => s.valores) ?? [0])); const teto = Math.ceil(max / 4) * 4;
  const x = (i: number) => 55 + i * 900 / Math.max(1, (dados?.rotulos.length ?? 1) - 1); const y = (v: number) => 250 - v / teto * 220;
  return <section className="pm-admin-painel pm-admin-grafico"><div className="pm-admin-painel-topo"><div><h2><Icone nome="grafico" /> Produtos mais vendidos</h2><p>Unidades em pedidos concluídos, por data de criação</p></div><div className="pm-admin-periodos">{(['dia', 'semana', 'mes'] as Periodo[]).map((p, i) => <button key={p} className={periodo === p ? 'ativo' : ''} onClick={() => setPeriodo(p)}>{['Dia', 'Semana', 'Mês'][i]}</button>)}</div></div>
    {erro ? <p role="alert">{erro}</p> : !dados ? <p>Carregando vendas...</p> : !dados.series.length ? <p>Nenhuma venda concluída no período.</p> : <><div className="pm-admin-legenda">{dados.series.map((s, i) => <button key={i} aria-pressed={foco === i} onClick={() => setFoco(foco === i ? null : i)} style={{ opacity: foco === null || foco === i ? 1 : .4 }}><span style={{ background: cores[i] }} />{s.nome}</button>)}</div><div className="pm-admin-chart-scroll" onMouseLeave={() => setHover(null)}><svg viewBox="0 0 1000 295" role="img" aria-label="Gráfico de linhas de unidades vendidas">{[0, 1, 2, 3, 4].map(i => <g key={i}><line x1="55" x2="955" y1={y(teto * i / 4)} y2={y(teto * i / 4)} stroke="#ded5d3" /><text x="45" y={y(teto * i / 4) + 4} textAnchor="end">{teto * i / 4}</text></g>)}{dados.rotulos.map((r, i) => <text key={i} x={x(i)} y="275" textAnchor="middle">{r}</text>)}{dados.series.map((s, i) => (foco === null || foco === i) && <g key={i}><polyline fill="none" stroke={cores[i]} strokeWidth="2.5" points={s.valores.map((v, j) => `${x(j)},${y(v)}`).join(' ')} />{s.valores.map((v, j) => <circle key={j} cx={x(j)} cy={y(v)} r="3" fill={cores[i]}><title>{s.nome}: {v} unidades — {dados.rotulos[j]}</title></circle>)}</g>)}{dados.rotulos.map((r, j) => <rect key={`hover-${j}`} x={Math.max(0, x(j) - 450 / Math.max(1, dados.rotulos.length - 1))} y="15" width={900 / Math.max(1, dados.rotulos.length - 1)} height="245" fill="transparent" tabIndex={0} aria-label={r} onMouseEnter={() => setHover(j)} onFocus={() => setHover(j)} onBlur={() => setHover(null)} />)}{hover !== null && <line x1={x(hover)} x2={x(hover)} y1="30" y2="250" stroke="#9a817b" strokeDasharray="4 4" pointerEvents="none" />}</svg>{hover !== null && <div className="pm-admin-tooltip" role="status"><strong>{dados.rotulos[hover]}</strong>{dados.series.map((s, i) => (foco === null || foco === i) && <div key={i}><span style={{ color: cores[i] }}>{s.nome}</span><small>{s.valores[hover]} un. · {s.receitas ? moeda(s.receitas[hover]) : 'Faturamento indisponível'}</small></div>)}</div>}</div></>}</section>;
}
type Avaliacao = { id: string; nota: number; cliente: string; foto: string | null; numero_pedido: string; comentario: string | null; classificacao: 'positiva' | 'negativa' | null; resposta: string | null; respondido_em: string | null; criado_em: string; produtos: string[] };
type DadosAvaliacoes = { total: number; media: number; avaliacoes: Avaliacao[] };
function Avaliacoes({ resumo = false }: { resumo?: boolean }) {
  const [dados, setDados] = useState<DadosAvaliacoes | null>(null);
  const [erro, setErro] = useState('');
  const [versao, setVersao] = useState(0);
  const [filtro, setFiltro] = useState('todas');
  const [nota, setNota] = useState('0');
  const [ordem, setOrdem] = useState('recentes');
  const [busca, setBusca] = useState('');
  const [pagina, setPagina] = useState(1);
  useEffect(() => {
    const c = new AbortController(); setErro(''); setDados(null);
    fetch('/api/admin/avaliacoes', { credentials: 'include', signal: c.signal })
      .then(async r => { if (!r.ok) throw new Error('Não foi possível carregar as avaliações.'); return r.json(); })
      .then(d => { if (!c.signal.aborted) setDados(d); })
      .catch(e => { if (!c.signal.aborted) setErro(e.message); });
    return () => c.abort();
  }, [versao]);
  if (erro) return <div role="alert"><p>{erro}</p><button className="pm-admin-acao" onClick={() => setVersao(v => v + 1)}>Tentar novamente</button></div>;
  if (!dados) return <p>Carregando avaliações...</p>;
  const lista = dados.avaliacoes;
  const positivas = lista.filter(a => a.classificacao === 'positiva').length;
  const negativas = lista.filter(a => a.classificacao === 'negativa').length;
  const respondidas = lista.filter(a => a.resposta !== null).length;
  const media = dados.total ? Number(dados.media).toFixed(1).replace('.', ',') : '—';
  if (resumo) return <div className="pm-av-resumo"><strong>{media} / 5</strong><p>{dados.total} avaliações · {positivas} positivas · {negativas} negativas</p></div>;
  const filtradas = lista.filter(a => (filtro === 'todas' || filtro === a.classificacao || (filtro === 'respondidas' && a.resposta !== null) || (filtro === 'pendentes' && a.resposta === null) || (filtro === 'sem-classificacao' && a.classificacao === null)) && (nota === '0' || Number(nota) === Number(a.nota)) && [a.cliente, a.numero_pedido, a.comentario].some(v => String(v ?? '').toLowerCase().includes(busca.toLowerCase().trim()))).sort((a, b) => ordem === 'maiores' ? b.nota - a.nota : ordem === 'menores' ? a.nota - b.nota : new Date(b.criado_em).getTime() - new Date(a.criado_em).getTime());
  const paginas = Math.max(1, Math.ceil(filtradas.length / 6)); const atual = Math.min(pagina, paginas);
  return <div className="pm-av">
    <div className="pm-av-intro"><div><small>RELACIONAMENTO COM O CLIENTE</small><h2>Reputação da sua loja</h2><p>Acompanhe a experiência dos clientes e responda às avaliações.</p></div><button onClick={() => setVersao(v => v + 1)}>Atualizar</button></div>
    <div className="pm-av-metricas">{[['Avaliações', dados.total], ['Positivas', positivas], ['Negativas', negativas], ['Sem resposta', lista.length - respondidas]].map(([nome, valor], i) => <div key={nome} className={'pm-av-metrica m' + i}><small>{nome}</small><strong>{valor}</strong><span>{i === 0 ? 'Total recebido' : i === 3 ? 'Aguardando retorno' : `${dados.total ? Math.round(Number(valor) / dados.total * 100) : 0}% do total`}</span></div>)}</div>
    <div className="pm-av-notas"><div className="pm-av-media"><small>NOTA GERAL</small><strong>{media}<span> / 5</span></strong><div className="pm-av-estrelas" aria-label={`Nota média ${media}`}>{[1, 2, 3, 4, 5].map(n => <span key={n} className={n <= Math.round(Number(dados.media)) ? 'cheia' : ''}>★</span>)}</div><p>{dados.total} avaliações recebidas</p></div><div className="pm-av-distribuicao"><h3>Distribuição das notas</h3>{[5, 4, 3, 2, 1].map(n => { const qtd = lista.filter(a => Number(a.nota) === n).length; return <div className="pm-av-barra" key={n}><span>{n} estrelas</span><div><i style={{ width: `${lista.length ? qtd / lista.length * 100 : 0}%` }} /></div><b>{qtd} · {lista.length ? Math.round(qtd / lista.length * 100) : 0}%</b></div> })}</div></div>
    <div className="pm-av-filtros"><div className="pm-av-tabs">{[['todas', 'Todas'], ['positiva', 'Positivas'], ['negativa', 'Negativas'], ['respondidas', 'Respondidas'], ['pendentes', 'Sem resposta'], ['sem-classificacao', 'Sem classificação']].map(([id, nome]) => <button key={id} className={filtro === id ? 'ativo' : ''} onClick={() => { setFiltro(id); setPagina(1) }}>{nome}</button>)}</div><div className="pm-av-controles"><input aria-label="Buscar avaliações" placeholder="Buscar cliente, pedido ou comentário" value={busca} onChange={e => { setBusca(e.target.value); setPagina(1) }} /><select aria-label="Filtrar nota" value={nota} onChange={e => { setNota(e.target.value); setPagina(1) }}><option value="0">Todas as notas</option>{[5, 4, 3, 2, 1].map(n => <option key={n} value={n}>{n} estrela(s)</option>)}</select><select aria-label="Ordenar" value={ordem} onChange={e => { setOrdem(e.target.value); setPagina(1) }}><option value="recentes">Mais recentes</option><option value="maiores">Maiores notas</option><option value="menores">Menores notas</option></select></div></div>
    <div className="pm-av-resultados"><h2>Comentários dos clientes</h2><span>{filtradas.length} avaliações encontradas</span></div>
    <div className="pm-av-lista">{filtradas.slice((atual - 1) * 6, atual * 6).map(a => <AvaliacaoCartao key={a.id} a={a} atualizar={(resposta, respondido_em) => setDados(d => d ? { ...d, avaliacoes: d.avaliacoes.map(v => v.id === a.id ? { ...v, resposta, respondido_em } : v) } : d)} />)}{!filtradas.length && <div className="pm-av-vazio">Nenhuma avaliação encontrada.</div>}</div>
    <div className="pm-av-paginacao"><button disabled={atual === 1} onClick={() => setPagina(atual - 1)}>Anterior</button><span>Página {atual} de {paginas}</span><button disabled={atual === paginas} onClick={() => setPagina(atual + 1)}>Próxima</button></div>
  </div>;
}
function AvaliacaoCartao({ a, atualizar }: { a: Avaliacao; atualizar: (resposta: string, data: string) => void }) {
  const [editando, setEditando] = useState(false), [texto, setTexto] = useState(''), [salvando, setSalvando] = useState(false), [erro, setErro] = useState(''), [fotoFalhou, setFotoFalhou] = useState(false);
  async function salvar() { if (salvando || !texto.trim()) return; setSalvando(true); setErro(''); try { const r = await fetch(`/api/admin/avaliacoes/${a.id}/resposta`, { method: 'PATCH', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ resposta: texto.trim() }) }); const d = await r.json(); if (!r.ok) throw new Error(d.erro || 'Não foi possível salvar.'); atualizar(d.resposta, d.respondido_em); setEditando(false); } catch (e) { setErro(e instanceof Error ? e.message : 'Erro ao salvar.'); } finally { setSalvando(false); } }
  return <article className={"pm-av-cartao " + (a.classificacao || "neutra")}><div className="pm-av-cabecalho"><div className="pm-av-avatar">{a.foto && !fotoFalhou ? <img src={imagem(a.foto)} alt="" onError={() => setFotoFalhou(true)} /> : a.cliente.split(' ').slice(0, 2).map(n => n[0]).join('').toUpperCase()}</div><div className="pm-av-cliente"><strong>{a.cliente}</strong><small>Pedido #{a.numero_pedido} · {new Date(a.criado_em).toLocaleString('pt-BR')}</small></div><span className={'pm-av-classificacao ' + (a.classificacao || 'neutra')}>{a.classificacao === 'positiva' ? 'Positiva' : a.classificacao === 'negativa' ? 'Negativa' : 'Sem classificação'}</span></div><div className="pm-av-estrelas" aria-label={`${a.nota} de 5 estrelas`}>{[1, 2, 3, 4, 5].map(n => <span key={n} className={n <= a.nota ? 'cheia' : ''}>★</span>)} <b>{a.nota}/5</b></div><div className="pm-av-produtos">{(a.produtos ?? []).map((p, i) => <span key={i}>{p}</span>)}</div><p className="pm-av-comentario">{a.comentario || 'Cliente não deixou comentário.'}</p>{a.resposta !== null && <div className="pm-av-resposta"><strong>Resposta do estabelecimento</strong><p>{a.resposta}</p>{a.respondido_em && <small>{new Date(a.respondido_em).toLocaleString('pt-BR')}</small>}</div>}{editando ? <div className="pm-av-editor"><label>Resposta ao cliente<textarea maxLength={2000} rows={4} value={texto} disabled={salvando} onChange={e => setTexto(e.target.value)} /></label><small>{texto.length}/2000</small>{erro && <p role="alert">{erro}</p>}<div><button disabled={salvando} onClick={() => { setEditando(false); setErro('') }}>Cancelar</button><button className="principal" disabled={salvando || !texto.trim()} onClick={() => void salvar()}>{salvando ? 'Salvando...' : 'Publicar resposta'}</button></div></div> : <button className="pm-av-responder" onClick={() => { setTexto(a.resposta || ''); setEditando(true) }}>{a.resposta !== null ? 'Editar resposta' : 'Responder avaliação'}</button>}</article>;
}

const statusPedido: Record<string, string> = { pendente: 'Pendente', confirmado: 'Confirmado', preparando: 'Em preparação', pronto: 'Pronto', concluido: 'Concluído', cancelado: 'Cancelado' };
type DetalhesPedido = { pedido: { situacao: string; modalidade: string; celular_cliente: string | null; preferencia_pagamento: string | null; observacoes: string | null; subtotal: string; taxa_entrega: string; desconto: string; total: string; agendado_para: string | null }; itens: { id_item_pedido: number; nome_produto: string; quantidade: number; total_item: string; observacoes: string | null; adicionais: { id_adicional_item: number; nome_adicional: string; quantidade: number; acrescimo_unitario: string }[] }[] };
function PedidoCartao({ p, atualizar }: { p: Pedido; atualizar: () => Promise<void> }) {
  const [aberto, setAberto] = useState(false), [dados, setDados] = useState<DetalhesPedido | null>(null), [erro, setErro] = useState(''), [ocupado, setOcupado] = useState(false), [confirmacao, setConfirmacao] = useState('');
  useEffect(() => { if (!aberto) return; const c = new AbortController(); setDados(null); setErro(''); fetch(`/api/admin/pedidos/${p.id}`, { credentials: 'include', signal: c.signal }).then(async r => { const d = await r.json(); if (!r.ok) throw new Error(d.erro || 'Erro ao consultar pedido.'); return d; }).then(d => { if (!c.signal.aborted) setDados(d); }).catch(e => { if (!c.signal.aborted) setErro(e.message); }); return () => c.abort(); }, [aberto, p.id, p.situacao]);
  async function alterar(destino: string) { if (ocupado || !dados) return; setOcupado(true); setErro(''); try { const r = await fetch(`/api/admin/pedidos/${p.id}/status`, { method: 'PATCH', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ situacao: destino, anterior: dados.pedido.situacao, confirmado: confirmacao === destino }) }); const d = await r.json(); if (!r.ok) throw new Error(d.erro || 'Erro ao atualizar.'); setConfirmacao(''); await atualizar(); } catch (e) { setErro(e instanceof Error ? e.message : 'Erro ao atualizar.'); } finally { setOcupado(false); } }
  const atual = dados?.pedido.situacao ?? p.situacao;
  const proximo: Record<string, string> = { pendente: 'confirmado', confirmado: 'preparando', preparando: 'pronto', pronto: 'concluido' };
  const destino = proximo[atual];
  return <article className="pm-pedido-cartao"><button type="button" className="pm-pedido-cabecalho" aria-expanded={aberto} onClick={() => { setAberto(!aberto); setConfirmacao(''); }}><span><strong>Pedido #{p.numero_pedido}</strong><small>{p.nome_cliente} · {new Date(p.criado_em).toLocaleString('pt-BR')}</small></span><span className="pm-pedido-valor">{moeda(p.total)}<small>{p.itens ?? '—'} itens</small></span><span className={`pm-admin-status status-${p.situacao}`}>{statusPedido[p.situacao] ?? p.situacao}</span><span className="pm-pedido-link">{aberto ? 'Recolher' : 'Ver pedido'}</span></button>{aberto && <div className="pm-pedido-detalhes">{atual !== 'cancelado' && <div className="pm-etapas">{['pendente', 'confirmado', 'preparando', 'pronto', 'concluido'].map((etapa, i, lista) => <div key={etapa} className={i <= lista.indexOf(atual) ? 'feito' : ''}><span>{i + 1}</span><small>{statusPedido[etapa]}</small></div>)}</div>}{erro && <p role="alert">{erro}</p>}{!dados && !erro && <p>Carregando pedido...</p>}{dados && <><div className="pm-pedido-info"><span>Telefone: {dados.pedido.celular_cliente || 'Não informado'}</span><span>Modalidade: Retirada no balcão</span><span>Pagamento preferido: {dados.pedido.preferencia_pagamento || 'Não informado'}</span>{dados.pedido.agendado_para && <span>Agendado: {new Date(dados.pedido.agendado_para).toLocaleString('pt-BR')}</span>}</div><h3>Itens do pedido</h3>{dados.itens.map(i => <div className="pm-pedido-item" key={i.id_item_pedido}><div><strong>{i.quantidade} × {i.nome_produto}</strong>{i.adicionais.map(a => <small key={a.id_adicional_item}>{a.quantidade} × {a.nome_adicional} ({moeda(a.acrescimo_unitario)} / un.)</small>)}{i.observacoes && <small>{i.observacoes}</small>}</div><strong>{moeda(i.total_item)}</strong></div>)}{dados.pedido.observacoes && <p>Observações: {dados.pedido.observacoes}</p>}<div className="pm-pedido-info"><span>Subtotal: {moeda(dados.pedido.subtotal)}</span><span>Desconto: {moeda(dados.pedido.desconto)}</span><strong>Total: {moeda(dados.pedido.total)}</strong></div>{destino && (confirmacao ? <div className="pm-pedido-confirmacao"><strong>{confirmacao === 'pronto' ? 'Confirma que todos os itens estão prontos?' : 'Confirma o cancelamento do pedido?'}</strong><div className="pm-pedido-acoes"><button disabled={ocupado} onClick={() => setConfirmacao('')}>Voltar</button><button disabled={ocupado} onClick={() => void alterar(confirmacao)}>Confirmar</button></div></div> : <div className="pm-pedido-acoes"><button disabled={ocupado} onClick={() => destino === 'pronto' ? setConfirmacao(destino) : void alterar(destino)}>{({ confirmado: 'Confirmar pedido', preparando: 'Iniciar preparação', pronto: 'Marcar como pronto', concluido: 'Concluir pedido' } as Record<string, string>)[destino]}</button><button disabled={ocupado} onClick={() => setConfirmacao('cancelado')}>Cancelar pedido</button></div>)}</>}</div>}</article>;
}
function PedidosPainel({ pedidos, atualizar }: { pedidos: Pedido[] | null; atualizar: () => Promise<void> }) {
  const [busca, setBusca] = useState(''), [filtro, setFiltro] = useState('todos'), [pagina, setPagina] = useState(1), [ordem, setOrdem] = useState('recentes'), [ocupado, setOcupado] = useState(false), [erro, setErro] = useState('');
  const etapas = ['pendente', 'confirmado', 'preparando', 'pronto'];
  const lista = pedidos ?? [];
  const contar = (status: string) => lista.filter(p => p.situacao === status).length;
  const encerrado = (p: Pedido) => ['concluido', 'cancelado'].includes(p.situacao);
  const filtrados = lista.filter(p => (filtro === 'todos' || p.situacao === filtro) && `${p.numero_pedido} ${p.nome_cliente}`.toLowerCase().includes(busca.trim().toLowerCase())).sort((a, b) => (ordem === 'recentes' ? -1 : 1) * (new Date(a.criado_em).getTime() - new Date(b.criado_em).getTime()));
  const ativos = filtrados.filter(p => !encerrado(p)); const historico = filtrados.filter(encerrado);
  const paginas = Math.max(1, Math.ceil(historico.length / 8)), atual = Math.min(pagina, paginas);
  async function recarregar() { setOcupado(true); setErro(''); try { await atualizar() } catch (e) { setErro(e instanceof Error ? e.message : 'Erro ao atualizar pedidos.') } finally { setOcupado(false) } }
  return <div className="pm-ped-novo">
    <div className="pm-av-intro"><div><small>OPERAÇÃO DA LOJA</small><h2>Central de pedidos</h2><p>Acompanhe a cozinha e organize as retiradas no balcão.</p></div><button disabled={ocupado} onClick={() => void recarregar()}>{ocupado ? 'Atualizando...' : 'Atualizar pedidos'}</button></div>
    {erro && <p role="alert">{erro}</p>}
    <div className="pm-ped-metricas">{etapas.map(e => <button key={e} aria-pressed={filtro === e} className={'pm-ped-metrica ' + e} onClick={() => { setFiltro(filtro === e ? 'todos' : e); setPagina(1) }}><small>{statusPedido[e]}</small><strong>{pedidos ? contar(e) : '—'}</strong><span>{e === 'pronto' ? 'Aguardando retirada' : e === 'pendente' ? 'Aguardando confirmação' : e === 'confirmado' ? 'Na fila da cozinha' : 'Em produção'}</span></button>)}</div>
    <div className="pm-ped-filtros"><input aria-label="Buscar pedidos" placeholder="Buscar número do pedido ou cliente" value={busca} onChange={e => { setBusca(e.target.value); setPagina(1) }} /><select aria-label="Filtrar situação" value={filtro} onChange={e => { setFiltro(e.target.value); setPagina(1) }}><option value="todos">Todas as situações</option>{Object.entries(statusPedido).map(([id, nome]) => <option key={id} value={id}>{nome}</option>)}</select><select aria-label="Ordenar pedidos" value={ordem} onChange={e => { setOrdem(e.target.value); setPagina(1) }}><option value="recentes">Mais recentes</option><option value="antigos">Mais antigos</option></select></div>
    <section className="pm-admin-painel pm-admin-pedidos-andamento"><div className="pm-admin-painel-topo"><div><h2>Pedidos em andamento</h2><p>Selecione um pedido para consultar os itens e avançar a preparação.</p></div><strong>{ativos.length}</strong></div>{ativos.length ? ativos.map(p => <PedidoCartao key={p.id} p={p} atualizar={atualizar} />) : <div className="pm-av-vazio">{pedidos ? 'Nenhum pedido ativo neste filtro.' : 'Dados indisponíveis.'}</div>}</section>
    <section className="pm-admin-painel"><div className="pm-admin-painel-topo"><div><h2>Histórico de pedidos</h2><p>Pedidos concluídos e cancelados</p></div><strong>{historico.length}</strong></div>{historico.length ? historico.slice((atual - 1) * 8, atual * 8).map(p => <PedidoCartao key={p.id} p={p} atualizar={atualizar} />) : <div className="pm-av-vazio">Nenhum pedido no histórico deste filtro.</div>}<div className="pm-av-paginacao"><button disabled={atual === 1} onClick={() => setPagina(atual - 1)}>Anterior</button><span>Página {atual} de {paginas}</span><button disabled={atual === paginas} onClick={() => setPagina(atual + 1)}>Próxima</button></div></section></div>;
}

const diasSemana = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
type HorarioLoja = { dia_semana: number; aberto: boolean; horario_abertura: string; horario_fechamento: string };
type PersonalizacaoDados = { dia_atual: number; campos: Record<string, string>; abertura_automatica: boolean; exigir_pedido_minimo: boolean; pedidos_agendados: boolean; horarios: HorarioLoja[] };
const camposLoja = { Visual: [['nome', 'Nome da loja'], ['descricao', 'Descrição']], Informações: [['razao_social', 'Razão social'], ['cpf_cnpj', 'CPF/CNPJ'], ['telefone', 'Telefone'], ['email', 'E-mail'], ['cep', 'CEP'], ['logradouro', 'Logradouro'], ['numero', 'Número'], ['complemento', 'Complemento'], ['bairro', 'Bairro'], ['cidade', 'Cidade'], ['estado', 'Estado']], Pedidos: [['tempo_preparo', 'Tempo de preparo'], ['valor_pedido_minimo', 'Valor mínimo (R$)']] };
async function consultarPersonalizacao(signal?: AbortSignal): Promise<PersonalizacaoDados> { const r = await fetch('/api/admin/personalizacao', { credentials: 'include', signal }); const d = await r.json(); if (!r.ok) throw new Error(d.erro || 'Não foi possível carregar a loja.'); return d; }
function HorarioResumo() { const [d, setD] = useState<PersonalizacaoDados | null>(null); useEffect(() => { const c = new AbortController(); const atualizar = () => consultarPersonalizacao(c.signal).then(v => { if (!c.signal.aborted) setD(v) }).catch(() => { }); void atualizar(); const t = setInterval(atualizar, 15000); return () => { c.abort(); clearInterval(t); }; }, []); const h = d?.horarios.find(h => h.dia_semana === d.dia_atual); return <div className="pm-pers-resumo"><strong>Funcionamento automático</strong><span>{!d ? 'Horários indisponíveis' : !d.abertura_automatica ? 'Desativado · controle manual' : h?.aberto ? `Hoje: ${h.horario_abertura.slice(0, 5)} às ${h.horario_fechamento.slice(0, 5)}` : 'Hoje: fechado'}</span></div>; }
function Personalizacao({ atualizar }: { atualizar: () => Promise<void> }) {
  const [d, setD] = useState<PersonalizacaoDados | null>(null), [erro, setErro] = useState(''), [ok, setOk] = useState(''), [salvando, setSalvando] = useState(false), [enviando, setEnviando] = useState(false);
  const [tipoEnvio, setTipoEnvio] = useState('');
  useEffect(() => { const c = new AbortController(); consultarPersonalizacao(c.signal).then(v => { if (!c.signal.aborted) setD(v) }).catch(e => { if (!c.signal.aborted) setErro(e.message) }); return () => c.abort(); }, []);
  if (!d) return <section className="pm-admin-painel">{erro || 'Carregando personalização...'}</section>;
  const campo = (k: string, v: string) => { setD(a => a ? { ...a, campos: { ...a.campos, [k]: v } } : a); setOk(''); };
  const horario = (i: number, v: Partial<HorarioLoja>) => setD(a => a ? { ...a, horarios: a.horarios.map(h => h.dia_semana === i ? { ...h, ...v } : h) } : a);
  async function enviarImagem(tipo: "logo" | "capa", arquivo: File) { setErro(''); setOk(''); setTipoEnvio(tipo); setEnviando(true); try { const mime = arquivo.type || ({ png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp" } as Record<string, string>)[arquivo.name.split(".").pop()?.toLowerCase() || ""]; if (!arquivo.size || arquivo.size > 5 * 1024 * 1024 || !["image/png", "image/jpeg", "image/webp"].includes(mime)) throw new Error("Use PNG, JPEG ou WebP de até 5 MB."); const r = await fetch(`/api/admin/personalizacao/imagem/${tipo}`, { method: "POST", credentials: "include", headers: { "Content-Type": mime }, body: arquivo }); const j = await r.json(); if (!r.ok) throw new Error(j.erro || "Falha no upload"); campo(`caminho_${tipo}`, j.caminho); } catch (e) { setErro(e instanceof Error ? e.message : "Falha no upload"); } finally { setEnviando(false); setTipoEnvio(''); } }
  async function salvar() { if (enviando) return; setSalvando(true); setErro(''); setOk(''); try { const r = await fetch('/api/admin/personalizacao', { method: 'PATCH', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) }); const j = await r.json(); if (!r.ok) throw new Error(j.erro || 'Erro ao salvar'); await atualizar(); setOk('Alterações salvas.'); } catch (e) { setErro(e instanceof Error ? e.message : 'Erro ao salvar'); } finally { setSalvando(false) } }
  const campos = (grupo: keyof typeof camposLoja) => <div className="pm-pers-grid">{camposLoja[grupo].map(([k, t]) => <label key={k} className={k === 'descricao' || k === 'logradouro' ? 'pm-pers-largo' : ''}>{t}{k === 'descricao' ? <><textarea maxLength={160} value={d.campos[k] || ''} onChange={e => campo(k, e.target.value)} /><small>{(d.campos[k] || '').length}/160 caracteres</small></> : <input required={k === 'nome' || k === 'tempo_preparo'} value={d.campos[k] || ''} onChange={e => campo(k, e.target.value)} />}</label>)}</div>;
  return <section className="pm-pers pm-pers-v2">
    <header className="pm-pers-hero"><small>GESTÃO DA UNIDADE</small><h2>Personalização da loja</h2><p>Gerencie a identidade, os dados comerciais e o funcionamento do estabelecimento.</p></header>
    <form className="pm-pers-form" onSubmit={e => { e.preventDefault(); void salvar(); }}>
      <section className="pm-pers-card pm-pers-identidade"><div className="pm-pers-titulo"><small>01 / APARÊNCIA</small><h2>Identidade visual</h2><p>Como sua loja aparece para os clientes.</p></div>
        <div className="pm-pers-ident-grid"><div><div className="pm-pers-preview"><div className="pm-pers-banner">{d.campos.caminho_capa ? <img className="pm-pers-capa" src={imagem(d.campos.caminho_capa)} alt="Capa da loja" /> : <span>Sem capa</span>}</div><div className="pm-pers-perfil">{d.campos.caminho_logo ? <img src={imagem(d.campos.caminho_logo)} alt="Logo da loja" /> : <span className="pm-pers-logo-vazio">Logo</span>}<section><h3>{d.campos.nome || 'Nome da loja'}</h3><p>{d.campos.descricao || 'Descrição da loja'}</p></section></div></div><small className="pm-pers-legenda">Prévia da identidade visual</small></div>
          <div className="pm-pers-edicao">{campos('Visual')}<div className="pm-pers-upload">{(['logo', 'capa'] as const).map(tipo => <label className="pm-pers-upload-card" key={tipo}><strong>{tipo === 'logo' ? 'Logo da loja' : 'Imagem de capa'}</strong><small>{tipo === 'logo' ? 'Recomendado: 512 × 512 px' : 'Recomendado: 1600 × 600 px'}</small><input type="file" accept="image/png,image/jpeg,image/webp" disabled={enviando || salvando} onChange={e => { const ar = e.target.files?.[0]; e.target.value = ''; if (ar) void enviarImagem(tipo, ar); }} /><span className="pm-pers-upload-btn">{tipoEnvio === tipo ? 'Enviando...' : `Alterar ${tipo}`}</span><small>PNG, JPEG ou WebP · até 5 MB</small></label>)}</div><small>As imagens enviadas serão aplicadas ao salvar as alterações.</small></div></div>
      </section>
      <section className="pm-pers-card"><div className="pm-pers-titulo"><small>02 / CADASTRO</small><h2>Informações comerciais</h2><p>Dados de identificação, contato e endereço.</p></div>{campos('Informações')}</section>
      <section className="pm-pers-card"><div className="pm-pers-titulo"><small>03 / HORÁRIOS</small><h2>Funcionamento</h2><p>Defina quando sua loja recebe pedidos.</p></div><label className="pm-pers-check pm-pers-switch"><input type="checkbox" checked={d.abertura_automatica} onChange={e => setD({ ...d, abertura_automatica: e.target.checked })} /> Abertura automática</label><div className="pm-pers-horarios">{d.horarios.map(h => <div className="pm-pers-dia" key={h.dia_semana}><label><input type="checkbox" checked={h.aberto} onChange={e => horario(h.dia_semana, { aberto: e.target.checked })} />{diasSemana[h.dia_semana]}</label><label>Abertura<input type="time" disabled={!h.aberto} required={h.aberto} value={h.horario_abertura} onChange={e => horario(h.dia_semana, { horario_abertura: e.target.value })} /></label><label>Fechamento<input type="time" disabled={!h.aberto} required={h.aberto} value={h.horario_fechamento} onChange={e => horario(h.dia_semana, { horario_fechamento: e.target.value })} /></label></div>)}</div></section>
      <section className="pm-pers-card pm-pers-pedidos"><div className="pm-pers-titulo"><small>04 / OPERAÇÃO</small><h2>Configuração dos pedidos</h2><p>Retirada no estabelecimento.</p></div>{campos('Pedidos')}<label className="pm-pers-check pm-pers-switch"><input type="checkbox" checked={d.exigir_pedido_minimo} onChange={e => setD({ ...d, exigir_pedido_minimo: e.target.checked })} /> Exigir pedido mínimo</label><label className="pm-pers-check pm-pers-switch"><input type="checkbox" checked={d.pedidos_agendados} onChange={e => setD({ ...d, pedidos_agendados: e.target.checked })} /> Permitir pedidos agendados</label></section>
      <footer><div>{erro && <p role="alert">{erro}</p>}{!erro && ok && <p role="status">{ok}</p>}</div><button disabled={salvando || enviando} type="submit">{salvando ? 'Salvando...' : 'Salvar alterações'}</button></footer>
    </form></section>;

}
