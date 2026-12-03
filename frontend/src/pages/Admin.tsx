import QRCode from 'qrcode';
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
const cart = icone('cart'), lojaIcon = icone('loja'), tempo = icone('3'), dinheiro = icone('5');
const logo = icone('logo-header');

function Icone({ nome, fallback = '', classe = 'pm-admin-img' }: { nome: string; fallback?: string; classe?: string }) {

  const src = icone(nome, fallback);

  return src ? <img className={classe} src={src} alt="" /> : null;

}



type Loja = { url?: string; abertura_automatica?: boolean; id_loja: number; nome: string; caminho_logo: string | null; ativo: boolean };

type RespostaLoja = { possui_loja: boolean; loja: Loja | null; catalogo?: { categorias: number; produtos: number; disponiveis: number; indisponiveis: number } | null; indicadores?: Indicadores | null; pedidos?: Pedido[] | null };

type Indicadores = { hoje: number; preparando: number; prontos: number; faturamento: number; ticket: number };
type Pedido = { agendado_para?: string | null; id: number; numero_pedido: string; nome_cliente: string; total: number | string; situacao: string; criado_em: string; itens: number | null };
const moeda = (v: number | string) => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
function LogoLoja({ loja }: { loja: Loja }) {
  const [falhou, setFalhou] = useState(false);
  const src = imagem(loja.caminho_logo);
  useEffect(() => setFalhou(false), [src]);
  return src && !falhou ? <img src={src} alt={`Logo de ${loja.nome}`} onError={() => setFalhou(true)} /> : <span>{loja.nome.charAt(0).toUpperCase()}</span>;
}
type Tela = 'visao' | 'pedidos' | 'cardapio' | 'personalizacao' | 'configuracoes' | 'avaliacoes' | 'cupons';

const menu: { id: Tela; icone: string; titulo: string }[] = [

  { id: 'visao', icone: icone('dashboard'), titulo: 'Visão geral' },

  { id: 'pedidos', icone: icone('pedidos', cart), titulo: 'Pedidos' },

  { id: 'cardapio', icone: icone('cardapio'), titulo: 'Cardápio' },

  { id: 'cupons', icone: icone('cupom'), titulo: 'Cupons' },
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
  const [atalho,setAtalho]=useState<{tipo:CatTipo|'pedidos';nome:string;id:string}|null>(null);
  const [topo,setTopo]=useState<'busca'|'notificacoes'|'ajuda'|null>(null);
  const [resultados,setResultados]=useState<{tipo:CatTipo|'pedidos';nome:string;id:string}[]>([]);
  const [buscaErro,setBuscaErro]=useState('');
  const [lidos,setLidos]=useState<string[]>([]);
  const [avisos,setAvisos]=useState<{id:string;nome:string;tipo:CatTipo|'pedidos';alvo:string}[]>([]);
  useEffect(()=>{if(!loja)return;let ativo=true;const consultar=async()=>{try{const d=await catRequest('notificacoes');if(ativo)setAvisos(d);}catch{}};void consultar();const t=setInterval(consultar,15000);return()=>{ativo=false;clearInterval(t)}},[loja?.id_loja]);
  useEffect(()=>{setResultados([]);setBuscaErro('');if(!busca.trim()||topo!=='busca')return;const c=new AbortController();const t=setTimeout(async()=>{try{const d=await catRequest('busca?q='+encodeURIComponent(busca.trim()),{signal:c.signal});if(!c.signal.aborted)setResultados(d);}catch(e){if(!c.signal.aborted)setBuscaErro((e as Error).message)}},250);return()=>{clearTimeout(t);c.abort()}},[busca,topo]);
  useEffect(()=>{if(!topo)return;const fechar=(e:KeyboardEvent)=>{if(e.key==='Escape')setTopo(null)};window.addEventListener('keydown',fechar);return()=>window.removeEventListener('keydown',fechar)},[topo]);
  function navegar(r:{tipo:CatTipo|'pedidos';nome:string;id:string}){setAtalho(r);setTela(r.tipo==='pedidos'?'pedidos':'cardapio');setTopo(null);setBusca('');}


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

          {menu.map(item => <button key={item.id} type="button" className={tela === item.id ? 'ativo' : ''} onClick={() => { setAtalho(null); setTela(item.id); setMenuAberto(false); }}>{item.id === 'cupons' ? <span className="pm-cup-sidebar-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 6h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4z"/><path d="M15 6v2m0 3v2m0 3v2"/></svg></span> : item.icone && <img className="pm-admin-menu-icone" src={item.icone} alt="" />}{item.titulo}{tela === item.id && <span className="pm-admin-menu-ponto" />}</button>)}

        </nav>


        <a className="pm-admin-voltar" href="/"><Icone nome="sair" fallback={lojaIcon} /> <span>Sair do painel</span></a>

      </aside>

      <div className="pm-admin-direita">

        <header className="pm-admin-barra">

          <button type="button" className="pm-admin-mobile-menu" onClick={() => setMenuAberto(!menuAberto)} aria-label="Abrir menu"><Icone nome="menu" />{!icone('menu') && 'Menu'}</button>

          <strong>Pastry Menu <span>Admin</span></strong>

          <div className="pm-top-search"><label className="pm-admin-busca"><Icone nome="pesquisa"/><input value={busca} onFocus={()=>setTopo('busca')} onChange={e=>{setBusca(e.target.value);setTopo('busca')}} placeholder="Buscar pedidos ou itens..." aria-label="Pesquisa global"/></label></div>
          <button className="pm-top-action" aria-label="Notificações" onClick={()=>setTopo(topo==='notificacoes'?null:'notificacoes')}><Icone nome="notificacao" classe="pm-admin-topo-icone"/>{avisos.filter(a=>!lidos.includes(a.id)).length>0&&<b>{avisos.filter(a=>!lidos.includes(a.id)).length}</b>}</button>
          <button className="pm-top-action" aria-label="Ajuda" onClick={()=>setTopo(topo==='ajuda'?null:'ajuda')}><Icone nome="ajuda" classe="pm-admin-topo-icone"/></button>
          {topo&&<><div className="pm-top-backdrop" onClick={()=>setTopo(null)}/><section className="pm-top-pop"><header><strong>{topo==='busca'?'Pesquisa global':topo==='ajuda'?'Central de ajuda':'Notificações'}</strong><button onClick={()=>setTopo(null)} aria-label="Fechar">×</button></header>{topo==='busca'?<>{buscaErro&&<p>{buscaErro}</p>}{resultados.map(r=><button key={r.tipo+r.id} onClick={()=>navegar(r)}><small>{r.tipo}</small>{r.nome}</button>)}{!resultados.length&&!buscaErro&&<p>{busca.trim()?'Nenhum resultado encontrado ou pesquisando…':'Digite um nome ou número de pedido.'}</p>}</>:topo==='notificacoes'?<><button onClick={()=>setLidos(avisos.map(a=>a.id))}>Marcar todas como lidas</button>{avisos.map(a=><button key={a.id} onClick={()=>{setLidos(v=>[...v,a.id]);if(a.tipo==='pedidos')navegar({tipo:a.tipo,nome:a.nome,id:a.alvo});else{setTela('avaliacoes');setTopo(null)}}}>{!lidos.includes(a.id)&&<small>Novo</small>}{a.nome}</button>)}{!avisos.length&&<p>Nenhum aviso recente.</p>}</>:<>{[['Pedidos','Confirme, prepare e finalize retiradas.'],['Cardápio','Edite produtos, categorias e adicionais.'],['Precificação','Calcule custos e aplique o preço sugerido no editor do produto.'],['Agendamentos','Configure a antecedência e os horários em Configurações.'],['Divulgação','Copie o link ou baixe o QR Code.']].map(([t,d])=><div className="pm-top-help" key={t}><strong>{t}</strong><p>{d}</p></div>)}</>}</section></>}

        </header>

        <main className="pm-admin-conteudo">

          <div className="pm-admin-cabecalho"><div><p className="pm-admin-data">{hoje}</p><h1>{titulo}</h1></div><div className="pm-admin-perfil"><LogoLoja loja={loja} /><div><strong>{loja.nome}</strong><small>Estabelecimento</small></div></div></div>

          {tela === 'visao' && <div className="pm-visao">

            <section className="pm-admin-operacao"><span className={`pm-admin-indicador ${loja.ativo ? '' : 'inativo'}`} /><div><strong>{loja.ativo ? 'Loja aberta' : 'Loja fechada'}</strong><span>{loja.ativo ? 'Recebendo pedidos' : 'Não recebendo novos pedidos'}</span>{erroOperacao && <span role="alert">{erroOperacao}</span>}</div><button type="button" className="pm-admin-switch" role="switch" aria-checked={!!loja.ativo} aria-label="Loja aberta" disabled={salvando} onClick={() => void alternarLoja()}><span /></button><HorarioResumo /></section>

            <div className="pm-admin-cards">

              <article className="pm-admin-card"><div><span>Pedidos hoje</span><b><Icone nome="cart" /></b></div><strong>{indicadores?.hoje ?? "—"}</strong><small>Pedidos de hoje</small></article>

              <article className="pm-admin-card"><div><span>Em preparação</span><b><Icone nome="4" /></b></div><strong className="laranja">{indicadores?.preparando ?? "—"}</strong><small>Pedidos em produção</small></article>

              <article className="pm-admin-card"><div><span>Faturamento</span><b><Icone nome="5" /></b></div><strong>{indicadores ? moeda(indicadores.faturamento) : "—"}</strong><small>Concluídos entre os pedidos de hoje</small></article>

              <article className="pm-admin-card"><div><span>Ticket médio</span><b><Icone nome="ticket" fallback={dinheiro} /></b></div><strong>{indicadores ? moeda(indicadores.ticket) : "—"}</strong><small>Média dos pedidos de hoje concluídos</small></article>

            </div>

            <GraficoVendas />


            <div className="pm-admin-dashboard-grid">

              <section className="pm-admin-painel"><div className="pm-admin-painel-topo"><div><h2>Pedidos recentes</h2><p>Últimos pedidos registrados no estabelecimento</p></div><button type="button" onClick={() => setTela('pedidos')}>Ver pedidos</button></div><div className="pm-admin-tabela-scroll"><table><thead><tr><th>ID</th><th>CLIENTE</th><th>ITENS</th><th>TOTAL</th><th>STATUS DO PEDIDO</th></tr></thead><tbody>{pedidos?.length ? pedidos.slice(0, 5).map(p => <tr key={p.id}><td><strong>#{p.numero_pedido}</strong></td><td>{p.nome_cliente}</td><td>{p.itens ?? "—"}</td><td><strong>{moeda(p.total)}</strong></td><td><span className={`pm-admin-status status-${p.situacao}`}>{statusPedido[p.situacao] ?? p.situacao}</span></td></tr>) : <tr><td colSpan={5} className="pm-admin-tabela-vazia">{pedidos ? "Nenhum pedido cadastrado." : "Dados de pedidos indisponíveis."}</td></tr>}</tbody></table></div><div className="pm-admin-painel-rodape"><span>{pedidos ? `${pedidos.length} pedidos carregados` : "Dados indisponíveis"}</span><button type="button" onClick={() => setTela('pedidos')}>Ver todos os pedidos</button></div></section>

              <section className="pm-admin-painel pm-admin-resumo"><h2>Resumo da operação</h2><div className="pm-admin-resumo-item preparando"><span><Icone nome="4" /></span><div><strong>Em preparação</strong><small>Pedidos em produção</small></div><b>{indicadores?.preparando ?? "—"}</b></div><div className="pm-admin-resumo-item prontos">{icone('check') && <span><Icone nome="check" /></span>}<div><strong>Prontos</strong><small>Aguardando retirada</small></div><b>{indicadores?.prontos ?? "—"}</b></div><div className="pm-admin-resumo-item atrasados"><span><Icone nome="alerta" fallback={tempo} /></span><div><strong>Atrasados</strong><small>Pedidos em espera</small></div><b>—</b></div><button type="button" className="pm-admin-acao" disabled>Lançar pedido manual · Em breve</button></section>

            </div>

            <section className="pm-admin-painel pm-admin-grafico"><div className="pm-admin-painel-topo"><h2>Avaliações da loja</h2><button onClick={() => setTela('avaliacoes')}>Ver avaliações</button></div><Avaliacoes resumo /></section>
            <Compartilhar loja={loja}/>
          </div>}

          {tela === 'avaliacoes' && <Avaliacoes />}
          {tela === 'cupons' && <Cupons />}
          {tela === 'pedidos' && <PedidosPainel key={atalho?.id||"pedidos"} inicial={atalho?.tipo==='pedidos'?atalho.id:undefined} pedidos={pedidos} atualizar={() => carregarLoja(undefined, true)} />}

          {tela === 'cardapio' && <Cardapio key={atalho?.tipo+":"+atalho?.id} inicial={atalho&&atalho.tipo!=='pedidos'?{...atalho,tipo:atalho.tipo as CatTipo}:null} atualizar={() => carregarLoja(undefined, true)} />}

          {tela === 'personalizacao' && <Personalizacao atualizar={() => carregarLoja(undefined, true)} />}

          {tela === 'configuracoes' && <Configuracoes loja={loja} />}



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
type DetalhesPedido = { pedido: { situacao: string; pagamento_momento?:string; pagamento_estado?:string; modalidade: string; celular_cliente: string | null; preferencia_pagamento: string | null; observacoes: string | null; subtotal: string; taxa_entrega: string; desconto: string; total: string; agendado_para: string | null }; itens: { id_item_pedido: number; nome_produto: string; quantidade: number; total_item: string; observacoes: string | null; adicionais: { id_adicional_item: number; nome_adicional: string; quantidade: number; acrescimo_unitario: string }[] }[] };
function PedidoCartao({ p, atualizar }: { p: Pedido; atualizar: () => Promise<void> }) {
  const [aberto, setAberto] = useState(false), [dados, setDados] = useState<DetalhesPedido | null>(null), [erro, setErro] = useState(''), [ocupado, setOcupado] = useState(false), [confirmacao, setConfirmacao] = useState('');
  useEffect(() => { if (!aberto) return; const c = new AbortController(); setDados(null); setErro(''); fetch(`/api/admin/pedidos/${p.id}`, { credentials: 'include', signal: c.signal }).then(async r => { const d = await r.json(); if (!r.ok) throw new Error(d.erro || 'Erro ao consultar pedido.'); return d; }).then(d => { if (!c.signal.aborted) setDados(d); }).catch(e => { if (!c.signal.aborted) setErro(e.message); }); return () => c.abort(); }, [aberto, p.id, p.situacao]);
  async function alterar(destino: string) { if (ocupado || !dados) return; setOcupado(true); setErro(''); try { const r = await fetch(`/api/admin/pedidos/${p.id}/status`, { method: 'PATCH', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ situacao: destino, anterior: dados.pedido.situacao, confirmado: confirmacao === destino,pagamento_recebido:destino==='concluido'&&confirmacao==='concluido' }) }); const d = await r.json(); if (!r.ok) throw new Error(d.erro || 'Erro ao atualizar.'); setConfirmacao(''); await atualizar(); } catch (e) { setErro(e instanceof Error ? e.message : 'Erro ao atualizar.'); } finally { setOcupado(false); } }
  const atual = dados?.pedido.situacao ?? p.situacao;
  const proximo: Record<string, string> = { pendente: 'confirmado', confirmado: 'preparando', preparando: 'pronto', pronto: 'concluido' };
  const destino = proximo[atual];
  return <article className="pm-pedido-cartao"><button type="button" className="pm-pedido-cabecalho" aria-expanded={aberto} onClick={() => { setAberto(!aberto); setConfirmacao(''); }}><span><strong>Pedido #{p.numero_pedido}</strong><small>{p.nome_cliente} · {new Date(p.criado_em).toLocaleString('pt-BR')}</small></span><span className="pm-pedido-valor">{moeda(p.total)}<small>{p.itens ?? '—'} itens</small></span><span className={`pm-admin-status status-${p.situacao}`}>{statusPedido[p.situacao] ?? p.situacao}</span><span className="pm-pedido-link">{aberto ? 'Recolher' : 'Ver pedido'}</span></button>{aberto && <div className="pm-pedido-detalhes">{atual !== 'cancelado' && <div className="pm-etapas">{['pendente', 'confirmado', 'preparando', 'pronto', 'concluido'].map((etapa, i, lista) => <div key={etapa} className={i <= lista.indexOf(atual) ? 'feito' : ''}><span>{i + 1}</span><small>{statusPedido[etapa]}</small></div>)}</div>}{erro && <p role="alert">{erro}</p>}{!dados && !erro && <p>Carregando pedido...</p>}{dados && <><div className="pm-pedido-info"><span>Telefone: {dados.pedido.celular_cliente || 'Não informado'}</span><span>Modalidade: Retirada no balcão</span><span>Pagamento: {dados.pedido.preferencia_pagamento || 'Não informado'} · {dados.pedido.pagamento_momento==='online'?'Online':'Na retirada'} · {dados.pedido.pagamento_estado==='aprovado'?'Pago':dados.pedido.pagamento_estado||'Não informado'}</span>{dados.pedido.agendado_para && <span>Agendado: {new Date(dados.pedido.agendado_para).toLocaleString('pt-BR')}</span>}</div><h3>Itens do pedido</h3>{dados.itens.map(i => <div className="pm-pedido-item" key={i.id_item_pedido}><div><strong>{i.quantidade} × {i.nome_produto}</strong>{i.adicionais.map(a => <small key={a.id_adicional_item}>{a.quantidade} × {a.nome_adicional} ({moeda(a.acrescimo_unitario)} / un.)</small>)}{i.observacoes && <small className="pm-item-obs">Instruções: {i.observacoes}</small>}</div><strong>{moeda(i.total_item)}</strong></div>)}{dados.pedido.observacoes && <p>Observações: {dados.pedido.observacoes}</p>}<div className="pm-pedido-info"><span>Subtotal: {moeda(dados.pedido.subtotal)}</span><span>Desconto: {moeda(dados.pedido.desconto)}</span><strong>Total: {moeda(dados.pedido.total)}</strong></div>{destino && (confirmacao ? <div className="pm-pedido-confirmacao"><strong>{confirmacao === 'pronto' ? 'Confirma que todos os itens estão prontos?' : confirmacao==='concluido'?'Confirma a retirada e que o pagamento foi recebido?':'Confirma o cancelamento do pedido?'}</strong><div className="pm-pedido-acoes"><button disabled={ocupado} onClick={() => setConfirmacao('')}>Voltar</button><button disabled={ocupado} onClick={() => void alterar(confirmacao)}>Confirmar</button></div></div> : <div className="pm-pedido-acoes"><button disabled={ocupado} onClick={() => destino === 'pronto'||destino==='concluido' ? setConfirmacao(destino) : void alterar(destino)}>{({ confirmado: 'Confirmar pedido', preparando: 'Iniciar preparação', pronto: 'Marcar como pronto', concluido: 'Concluir pedido' } as Record<string, string>)[destino]}</button><button disabled={ocupado||dados.pedido.pagamento_momento==='online'} title={dados.pedido.pagamento_momento==='online'?'Pedido pago online requer estorno manual.':undefined} onClick={() => setConfirmacao('cancelado')}>Cancelar pedido</button></div>)}</>}</div>}</article>;
}
function PedidosPainel({ pedidos, atualizar,inicial }: { inicial?:string; pedidos: Pedido[] | null; atualizar: () => Promise<void> }) {
  const [busca, setBusca] = useState(pedidos?.find(p=>String(p.id)===inicial)?.numero_pedido||''), [filtro, setFiltro] = useState('todos'), [pagina, setPagina] = useState(1), [ordem, setOrdem] = useState('recentes'), [ocupado, setOcupado] = useState(false), [erro, setErro] = useState('');
  const etapas = ['pendente', 'confirmado', 'preparando', 'pronto'];
  const lista = pedidos ?? [];
  const contar = (status: string) => lista.filter(p => p.situacao === status).length;
  const encerrado = (p: Pedido) => ['concluido', 'cancelado'].includes(p.situacao);
  const filtrados = lista.filter(p => (filtro === 'todos' || p.situacao === filtro) && `${p.numero_pedido} ${p.nome_cliente}`.toLowerCase().includes(busca.trim().toLowerCase())).sort((a, b) => (ordem === 'recentes' ? -1 : 1) * (new Date(a.criado_em).getTime() - new Date(b.criado_em).getTime()));
  const agendados = filtrados.filter(p => !encerrado(p) && p.agendado_para && ['pendente','confirmado'].includes(p.situacao)); const ativos = filtrados.filter(p => !encerrado(p) && !agendados.includes(p)); const historico = filtrados.filter(encerrado);
  const paginas = Math.max(1, Math.ceil(historico.length / 8)), atual = Math.min(pagina, paginas);
  async function recarregar() { setOcupado(true); setErro(''); try { await atualizar() } catch (e) { setErro(e instanceof Error ? e.message : 'Erro ao atualizar pedidos.') } finally { setOcupado(false) } }
  return <div className="pm-ped-novo">
    <div className="pm-av-intro"><div><small>OPERAÇÃO DA LOJA</small><h2>Central de pedidos</h2><p>Acompanhe a cozinha e organize as retiradas no balcão.</p></div><button disabled={ocupado} onClick={() => void recarregar()}>{ocupado ? 'Atualizando...' : 'Atualizar pedidos'}</button></div>
    {erro && <p role="alert">{erro}</p>}
    <div className="pm-ped-metricas">{etapas.map(e => <button key={e} aria-pressed={filtro === e} className={'pm-ped-metrica ' + e} onClick={() => { setFiltro(filtro === e ? 'todos' : e); setPagina(1) }}><small>{statusPedido[e]}</small><strong>{pedidos ? contar(e) : '—'}</strong><span>{e === 'pronto' ? 'Aguardando retirada' : e === 'pendente' ? 'Aguardando confirmação' : e === 'confirmado' ? 'Na fila da cozinha' : 'Em produção'}</span></button>)}</div>
    <div className="pm-ped-filtros"><input aria-label="Buscar pedidos" placeholder="Buscar número do pedido ou cliente" value={busca} onChange={e => { setBusca(e.target.value); setPagina(1) }} /><select aria-label="Filtrar situação" value={filtro} onChange={e => { setFiltro(e.target.value); setPagina(1) }}><option value="todos">Todas as situações</option>{Object.entries(statusPedido).map(([id, nome]) => <option key={id} value={id}>{nome}</option>)}</select><select aria-label="Ordenar pedidos" value={ordem} onChange={e => { setOrdem(e.target.value); setPagina(1) }}><option value="recentes">Mais recentes</option><option value="antigos">Mais antigos</option></select></div>
    <section className="pm-admin-painel"><h2>Pedidos agendados ({agendados.length})</h2>{agendados.map(p => <div key={p.id}><strong>Retirada: {new Date(p.agendado_para!).toLocaleString('pt-BR')}</strong><PedidoCartao p={p} atualizar={atualizar}/></div>)}{!agendados.length && <p>Nenhum agendamento.</p>}</section><section className="pm-admin-painel pm-admin-pedidos-andamento"><div className="pm-admin-painel-topo"><div><h2>Pedidos em andamento</h2><p>Selecione um pedido para consultar os itens e avançar a preparação.</p></div><strong>{ativos.length}</strong></div>{ativos.length ? ativos.map(p => <PedidoCartao key={p.id} p={p} atualizar={atualizar} />) : <div className="pm-av-vazio">{pedidos ? 'Nenhum pedido ativo neste filtro.' : 'Dados indisponíveis.'}</div>}</section>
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
  const [abaPers,setAbaPers]=useState(false);
  useEffect(() => { const c = new AbortController(); consultarPersonalizacao(c.signal).then(v => { if (!c.signal.aborted) setD(v) }).catch(e => { if (!c.signal.aborted) setErro(e.message) }); return () => c.abort(); }, []);
  if (!d) return <section className="pm-admin-painel">{erro || 'Carregando personalização...'}</section>;
  const campo = (k: string, v: string) => { setD(a => a ? { ...a, campos: { ...a.campos, [k]: v } } : a); setOk(''); };
  const horario = (i: number, v: Partial<HorarioLoja>) => setD(a => a ? { ...a, horarios: a.horarios.map(h => h.dia_semana === i ? { ...h, ...v } : h) } : a);
  async function enviarImagem(tipo: "logo" | "capa", arquivo: File) { setErro(''); setOk(''); setTipoEnvio(tipo); setEnviando(true); try { const mime = arquivo.type || ({png:"image/png",jpg:"image/jpeg",jpeg:"image/jpeg",webp:"image/webp"} as Record<string,string>)[arquivo.name.split(".").pop()?.toLowerCase() || ""]; if (!arquivo.size || arquivo.size > 5 * 1024 * 1024 || !["image/png", "image/jpeg", "image/webp"].includes(mime)) throw new Error("Use PNG, JPEG ou WebP de até 5 MB."); const r = await fetch(`/api/admin/personalizacao/imagem/${tipo}`, { method: "POST", credentials: "include", headers: { "Content-Type": mime }, body: arquivo }); const j = await r.json(); if (!r.ok) throw new Error(j.erro || "Falha no upload"); campo(`caminho_${tipo}`, j.caminho); } catch (e) { setErro(e instanceof Error ? e.message : "Falha no upload"); } finally { setEnviando(false); setTipoEnvio(''); } }
  async function salvar() { if (enviando) return; setSalvando(true); setErro(''); setOk(''); try { const r = await fetch('/api/admin/personalizacao', { method: 'PATCH', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) }); const j = await r.json(); if (!r.ok) throw new Error(j.erro || 'Erro ao salvar'); await atualizar(); setOk('Alterações salvas.'); } catch (e) { setErro(e instanceof Error ? e.message : 'Erro ao salvar'); } finally { setSalvando(false) } }
  const campos = (grupo: keyof typeof camposLoja) => <div className="pm-pers-grid">{camposLoja[grupo].map(([k,t]) => <label key={k} className={k === 'descricao' || k === 'logradouro' ? 'pm-pers-largo' : ''}>{t}{k === 'descricao' ? <><textarea maxLength={160} value={d.campos[k] || ''} onChange={e => campo(k,e.target.value)} /><small>{(d.campos[k] || '').length}/160 caracteres</small></> : <input required={k === 'nome' || k === 'tempo_preparo'} value={d.campos[k] || ''} onChange={e => campo(k,e.target.value)} />}</label>)}</div>;
  return <section className="pm-pers pm-pers-v2">
    <header className="pm-pers-hero"><small>GESTÃO DA UNIDADE</small><h2>Personalização da loja</h2><p>Gerencie a identidade, os dados comerciais e o funcionamento do estabelecimento.</p></header>
    <div className="pm-div-tabs"><button type="button" className={!abaPers?"ativo":""} onClick={()=>setAbaPers(false)}>Dados da loja</button><button type="button" className={abaPers?"ativo":""} onClick={()=>setAbaPers(true)}>Página de divulgação</button></div>
    {abaPers?<EditorDivulgacao/>:<form className="pm-pers-form" onSubmit={e => { e.preventDefault(); void salvar(); }}>
      <section className="pm-pers-card pm-pers-identidade"><div className="pm-pers-titulo"><small>01 / APARÊNCIA</small><h2>Identidade visual</h2><p>Como sua loja aparece para os clientes.</p></div>
        <div className="pm-pers-ident-grid"><div><div className="pm-pers-preview"><div className="pm-pers-banner">{d.campos.caminho_capa ? <img className="pm-pers-capa" src={imagem(d.campos.caminho_capa)} alt="Capa da loja" /> : <span>Sem capa</span>}</div><div className="pm-pers-perfil">{d.campos.caminho_logo ? <img src={imagem(d.campos.caminho_logo)} alt="Logo da loja" /> : <span className="pm-pers-logo-vazio">Logo</span>}<section><h3>{d.campos.nome || 'Nome da loja'}</h3><p>{d.campos.descricao || 'Descrição da loja'}</p></section></div></div><small className="pm-pers-legenda">Prévia da identidade visual</small></div>
        <div className="pm-pers-edicao">{campos('Visual')}<div className="pm-pers-upload">{(['logo','capa'] as const).map(tipo => <label className="pm-pers-upload-card" key={tipo}><strong>{tipo === 'logo' ? 'Logo da loja' : 'Imagem de capa'}</strong><small>{tipo === 'logo' ? 'Recomendado: 512 × 512 px' : 'Recomendado: 1600 × 600 px'}</small><input type="file" accept="image/png,image/jpeg,image/webp" disabled={enviando || salvando} onChange={e => { const ar=e.target.files?.[0]; e.target.value=''; if(ar) void enviarImagem(tipo,ar); }} /><span className="pm-pers-upload-btn">{tipoEnvio === tipo ? 'Enviando...' : `Alterar ${tipo}`}</span><small>PNG, JPEG ou WebP · até 5 MB</small></label>)}</div><small>As imagens enviadas serão aplicadas ao salvar as alterações.</small></div></div>
      </section>
      <section className="pm-pers-card"><div className="pm-pers-titulo"><small>02 / CADASTRO</small><h2>Informações comerciais</h2><p>Dados de identificação, contato e endereço.</p></div>{campos('Informações')}</section>
      <section className="pm-pers-card"><div className="pm-pers-titulo"><small>03 / HORÁRIOS</small><h2>Funcionamento</h2><p>Defina quando sua loja recebe pedidos.</p></div><label className="pm-pers-check pm-pers-switch"><input type="checkbox" checked={d.abertura_automatica} onChange={e => setD({...d,abertura_automatica:e.target.checked})}/> Abertura automática</label><div className="pm-pers-horarios">{d.horarios.map(h => <div className="pm-pers-dia" key={h.dia_semana}><label><input type="checkbox" checked={h.aberto} onChange={e => horario(h.dia_semana,{aberto:e.target.checked})}/>{diasSemana[h.dia_semana]}</label><label>Abertura<input type="time" disabled={!h.aberto} required={h.aberto} value={h.horario_abertura} onChange={e=>horario(h.dia_semana,{horario_abertura:e.target.value})}/></label><label>Fechamento<input type="time" disabled={!h.aberto} required={h.aberto} value={h.horario_fechamento} onChange={e=>horario(h.dia_semana,{horario_fechamento:e.target.value})}/></label></div>)}</div></section>
      <section className="pm-pers-card pm-pers-pedidos"><div className="pm-pers-titulo"><small>04 / OPERAÇÃO</small><h2>Configuração dos pedidos</h2><p>Retirada no estabelecimento.</p></div>{campos('Pedidos')}<label className="pm-pers-check pm-pers-switch"><input type="checkbox" checked={d.exigir_pedido_minimo} onChange={e=>setD({...d,exigir_pedido_minimo:e.target.checked})}/> Exigir pedido mínimo</label><label className="pm-pers-check pm-pers-switch"><input type="checkbox" checked={d.pedidos_agendados} onChange={e=>setD({...d,pedidos_agendados:e.target.checked})}/> Permitir pedidos agendados</label></section>
      <footer><div>{erro && <p role="alert">{erro}</p>}{!erro && ok && <p role="status">{ok}</p>}</div><button disabled={salvando || enviando} type="submit">{salvando ? 'Salvando...' : 'Salvar alterações'}</button></footer>
    </form>}</section>;

}

type CatTipo = 'produtos'|'categorias'|'grupos'|'adicionais';
type CatRegistro = { [k:string]: any; nome:string };
type CatDados = Record<CatTipo,CatRegistro[]> & {vinculos:{id_produto:number|string;id_grupo:number|string}[]};
const catChave:Record<CatTipo,string>={produtos:'id_produto',categorias:'id_categoria',grupos:'id_grupo',adicionais:'id_adicional'};
const catNome:Record<CatTipo,string>={produtos:'produto',categorias:'categoria',grupos:'grupo',adicionais:'adicional'};
async function catRequest(rota:string,op:RequestInit={}){const r=await fetch('/api/admin/'+rota,{credentials:'include',...op});const d=await r.json().catch(()=>null);if(!r.ok)throw new Error(d?.erro||`Não foi possível concluir a operação (${r.status}).`);return d;}
function Cardapio({atualizar,inicial}:{atualizar:()=>void;inicial?:{tipo:CatTipo;id:string;nome:string}|null}){
  const [dados,setDados]=useState<CatDados|null>(null),[aba,setAba]=useState<CatTipo>(inicial?.tipo==='grupos'?'adicionais':inicial?.tipo||'produtos'),[busca,setBusca]=useState(inicial?.nome||''),[categoria,setCategoria]=useState(''),[disp,setDisp]=useState(''),[erro,setErro]=useState(''),[ok,setOk]=useState(''),[ocupado,setOcupado]=useState(false);
  const [confirmacao,setConfirmacao]=useState<{tipo:CatTipo;r:CatRegistro}|null>(null);
  const [arrastado,setArrastado]=useState<string|null>(null);
  const [buscaProdutos,setBuscaProdutos]=useState('');
  const [movido,setMovido]=useState<string|null>(null);
  useEffect(()=>{if(!movido)return;const timer=window.setTimeout(()=>setMovido(null),1800);return()=>window.clearTimeout(timer);},[movido]);
  const [editor,setEditor]=useState<{tipo:CatTipo;id:string|null;campos:CatRegistro}|null>(null);
  useEffect(()=>{if(!editor&&!confirmacao)return;const anterior=document.body.style.overflow;document.body.style.overflow='hidden';const fechar=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!ocupado){setEditor(null);setConfirmacao(null);setErro('');}};window.addEventListener('keydown',fechar);return()=>{document.body.style.overflow=anterior;window.removeEventListener('keydown',fechar);};},[editor,confirmacao,ocupado]);
  async function carregar(){try{setDados(await catRequest('cardapio'));}catch(e){setErro((e as Error).message);}}
  useEffect(()=>{void carregar();},[]);
  useEffect(()=>{if(dados&&inicial){const r=dados[inicial.tipo].find(r=>String(r[catChave[inicial.tipo]])===inicial.id);if(r)abrir(inicial.tipo,r)}},[Boolean(dados)]);
  function abrir(tipo:CatTipo,r?:CatRegistro,grupo?:string){setBuscaProdutos('');setErro('');setOk('');const base:Record<CatTipo,CatRegistro>={produtos:{nome:'',descricao:'',id_categoria:null,preco_base:'',caminho_imagem:null,disponivel:true,grupos:[]},categorias:{nome:'',ordem:Math.max(0,...(dados?.categorias.map(c=>Number(c.ordem))||[]))+1},grupos:{nome:'',minimo_escolhas:0,maximo_escolhas:1,ativo:true},adicionais:{nome:'',id_grupo:grupo||String(dados?.grupos[0]?.id_grupo||''),acrescimo_preco:'0.00',disponivel:true,tipo:'unico',numero_maximo:2}};const campos={...base[tipo],...r};for(const k of ['ativo','disponivel'])if(k in campos)campos[k]=Boolean(campos[k]);if(tipo==='produtos'){campos.descricao=campos.descricao||'';campos.grupos=dados?.vinculos.filter(v=>String(v.id_produto)===String(r?.id_produto)).map(v=>String(v.id_grupo))||[];}if(tipo==='categorias')campos.produtos=dados?.produtos.filter(p=>r&&String(p.id_categoria)===String(r.id_categoria)).map(p=>String(p.id_produto))||[];setEditor({tipo,id:r?String(r[catChave[tipo]]):null,campos});}
  function campo(k:string,v:any){setEditor(e=>e?{...e,campos:{...e.campos,[k]:v}}:e);}
  async function salvar(){if(!editor||ocupado)return;setOcupado(true);setErro('');setOk('');try{await catRequest(`cardapio/${editor.tipo}${editor.id?'/'+editor.id:''}`,{method:editor.id?'PATCH':'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(editor.campos)});setEditor(null);await carregar();atualizar();setOk('Alterações salvas.');}catch(e){setErro((e as Error).message);}finally{setOcupado(false);}}
  async function excluir(tipo:CatTipo,r:CatRegistro){if(ocupado)return;setOcupado(true);setErro('');setOk('');try{await catRequest(`cardapio/${tipo}/${r[catChave[tipo]]}`,{method:'DELETE'});setConfirmacao(null);await carregar();atualizar();setOk('Registro excluído.');}catch(e){setErro((e as Error).message);}finally{setOcupado(false);}}
  async function enviar(f:File){setErro('');setOcupado(true);try{const mime=f.type||({png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp'} as Record<string,string>)[f.name.split('.').pop()?.toLowerCase()||''];if(!['image/png','image/jpeg','image/webp'].includes(mime)||f.size>5*1024*1024)throw new Error('Selecione PNG, JPEG ou WebP de até 5 MB.');const d=await catRequest('personalizacao/imagem/produto',{method:'POST',headers:{'Content-Type':mime},body:f});campo('caminho_imagem',d.caminho);}catch(e){setErro((e as Error).message);}finally{setOcupado(false);}}
  const lista=(dados?.[aba]||[]).filter(r=>r.nome.toLowerCase().includes(busca.toLowerCase())&&(aba!=='produtos'||(!categoria||String(r.id_categoria)===categoria)&&(!disp||Boolean(r.disponivel)===(disp==='sim'))));
  const nomeCat=(id:any)=>dados?.categorias.find(c=>String(c.id_categoria)===String(id))?.nome||'Sem categoria';
  async function alternar(t:CatTipo,r:CatRegistro){if(ocupado||t==='categorias')return;setOcupado(true);setErro('');setOk('');try{await catRequest(`cardapio/${t}/${r[catChave[t]]}/estado`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({ativo:!Boolean(r[t==='grupos'?'ativo':'disponivel'])})});await carregar();atualizar();}catch(e){setErro((e as Error).message);}finally{setOcupado(false);}}
  async function ordenar(origem:string,destino:string){if(!dados||ocupado||origem===destino||busca)return;const ids=dados.categorias.map(c=>String(c.id_categoria));const a=ids.indexOf(origem),b=ids.indexOf(destino);if(a<0||b<0)return;ids.splice(a,1);ids.splice(b,0,origem);setOcupado(true);setErro('');setOk('');try{await catRequest('cardapio/categorias/ordem',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({ids})});setDados(anterior=>anterior?{...anterior,categorias:ids.map((id,i)=>({...anterior.categorias.find(c=>String(c.id_categoria)===id)!,ordem:i+1}))}:anterior);setMovido(origem);atualizar();setOk('Ordem atualizada.');}catch(e){setErro((e as Error).message);}finally{setOcupado(false);setArrastado(null);}}
  const acoes=(t:CatTipo,r:CatRegistro)=><div className="pm-cat-acoes">{t!=='categorias'&&<button className="pm-cat-toggle" role="switch" aria-checked={Boolean(r[t==='grupos'?'ativo':'disponivel'])} aria-label={`Disponibilidade de ${r.nome}`} disabled={ocupado} onClick={()=>void alternar(t,r)}><span className="pm-cat-track"/>{r[t==='grupos'?'ativo':'disponivel']?'Ativo':'Inativo'}</button>}<button disabled={ocupado} onClick={()=>abrir(t,r)}>Editar</button><button disabled={ocupado} className="pm-cat-excluir" onClick={()=>{setErro('');setOk('');setConfirmacao({tipo:t,r});}}>Excluir</button></div>;
  return <section className="pm-cat"><header className="pm-cat-hero"><div><h2>Gerenciar cardápio</h2><p>Produtos, categorias e adicionais da sua loja.</p></div><button className="pm-cat-primary" disabled={!dados||ocupado} onClick={()=>abrir(aba==='adicionais'?'grupos':aba)}>+ Novo {catNome[aba==='adicionais'?'grupos':aba]}</button></header>
  <div className="pm-cat-metricas">{(['produtos','categorias','adicionais'] as CatTipo[]).map(t=><button key={t} onClick={()=>{setAba(t);setBusca('');}}><span>{t==='produtos'?'Produtos':t==='categorias'?'Categorias':'Adicionais'}</span><strong>{dados?.[t].length??'—'}</strong></button>)}</div>
  <div className="pm-cat-painel"><nav className="pm-cat-tabs">{(['produtos','categorias','adicionais'] as CatTipo[]).map(t=><button key={t} className={aba===t?'ativo':''} onClick={()=>{setAba(t);setBusca('');}}>{t==='produtos'?'Produtos':t==='categorias'?'Categorias':'Adicionais'}</button>)}</nav>
  {!editor&&!confirmacao&&erro&&<p role="alert" className="pm-cat-erro">{erro} <button onClick={()=>void carregar()}>Tentar novamente</button></p>}{!erro&&ok&&<p role="status" className="pm-cat-ok">{ok}</p>}
  <div className="pm-cat-filtros"><input placeholder="Buscar pelo nome..." aria-label="Buscar" value={busca} onChange={e=>setBusca(e.target.value)}/>{aba==='produtos'&&<><select aria-label="Categoria" value={categoria} onChange={e=>setCategoria(e.target.value)}><option value="">Todas as categorias</option>{dados?.categorias.map(c=><option key={c.id_categoria} value={c.id_categoria}>{c.nome}</option>)}</select><select aria-label="Disponibilidade" value={disp} onChange={e=>setDisp(e.target.value)}><option value="">Todos os estados</option><option value="sim">Disponíveis</option><option value="nao">Indisponíveis</option></select></>}</div>
  {!dados?<p>Carregando cardápio...</p>:aba==='adicionais'?<div className="pm-cat-adicionais"><div className="pm-cat-section-head"><div><h2>Grupos de adicionais</h2><p>Organize as opções disponíveis para seus produtos.</p></div><button className="pm-cat-primary" disabled={ocupado} onClick={()=>abrir('grupos')}>+ Novo grupo</button></div><div className="pm-cat-grupos">{dados.grupos.filter(g=>!busca||g.nome.toLowerCase().includes(busca.toLowerCase())||lista.some(a=>String(a.id_grupo)===String(g.id_grupo))).map(g=><article className="pm-cat-grupo" key={g.id_grupo}><header><div><h3>{g.nome}</h3><p>{g.minimo_escolhas} a {g.maximo_escolhas} escolhas · {g.ativo?'Ativo':'Inativo'}</p></div>{acoes('grupos',g)}</header><div className="pm-cat-add-head"><strong>Adicionais</strong><small>{dados.adicionais.filter(a=>String(a.id_grupo)===String(g.id_grupo)).length} opções</small></div>{dados.adicionais.filter(a=>String(a.id_grupo)===String(g.id_grupo)).map(a=><div className="pm-cat-linha" key={a.id_adicional}><div><strong>{a.nome}</strong><small>{moeda(a.acrescimo_preco)} · {a.tipo==='unico'?'Único':`Até ${a.numero_maximo}`} · {a.disponivel?'Disponível':'Indisponível'}</small></div>{acoes('adicionais',a)}</div>)}<button className="pm-cat-novo" disabled={ocupado} onClick={()=>abrir('adicionais',undefined,String(g.id_grupo))}>+ Novo adicional</button></article>)}{!dados.grupos.length&&<p>Nenhum grupo cadastrado.</p>}</div></div>:<div className={aba==='produtos'?'pm-cat-produtos':'pm-cat-categorias'}>{lista.map(r=><article className={aba==='produtos'?'pm-cat-produto':'pm-cat-linha pm-cat-ordenavel'+(movido===String(r.id_categoria)?' pm-cat-movido':'')+(arrastado===String(r.id_categoria)?' pm-cat-arrastado':'')} key={r[catChave[aba]]} draggable={aba==='categorias'&&!ocupado&&!busca} onDragStart={e=>{if(aba!=='categorias')return;const id=String(r.id_categoria);setArrastado(id);e.dataTransfer.setData('text/plain',id);e.dataTransfer.effectAllowed='move';}} onDragEnd={()=>setArrastado(null)} onDragOver={e=>{if(aba==='categorias'&&arrastado&&!busca)e.preventDefault();}} onDrop={e=>{e.preventDefault();if(aba==='categorias'&&arrastado)void ordenar(arrastado,String(r.id_categoria));}} >{aba==='produtos'?<><div className="pm-cat-foto">{r.caminho_imagem?<img src={imagem(r.caminho_imagem)} alt={r.nome}/>:<span>Sem imagem</span>}</div><div className="pm-cat-corpo"><small>{nomeCat(r.id_categoria)}</small><h3>{r.nome}</h3><p>{r.descricao||'Sem descrição'}</p><strong>{moeda(r.preco_base)}</strong><span className={'pm-cat-status '+(r.disponivel?'sim':'nao')}>{r.disponivel?'Disponível':'Indisponível'}</span>{acoes(aba,r)}</div></>:<><div className="pm-cat-ordem"><span className="pm-cat-grip" aria-hidden="true"/><span className="pm-cat-posicao">{dados.categorias.findIndex(c=>String(c.id_categoria)===String(r.id_categoria))+1}</span><div><strong>{r.nome}</strong>{movido===String(r.id_categoria)&&<small className="pm-cat-movido-texto">Posição atualizada</small>}</div></div><div className="pm-cat-mover">{[-1,1].map(delta=>{const i=dados.categorias.findIndex(c=>String(c.id_categoria)===String(r.id_categoria));const alvo=dados.categorias[i+delta];return <button className="pm-cat-seta" aria-label={delta<0?'Mover para cima':'Mover para baixo'} title={delta<0?'Mover para cima':'Mover para baixo'} key={delta} disabled={!alvo||ocupado||!!busca} onClick={()=>alvo&&void ordenar(String(r.id_categoria),String(alvo.id_categoria))}><span className={'pm-cat-chevron '+(delta<0?'cima':'baixo')} aria-hidden="true"/></button>;})}</div>{acoes(aba,r)}</>}</article>)}{!lista.length&&<p>Nenhum registro encontrado.</p>}</div>}</div>
  {confirmacao&&<div className="pm-cat-overlay" onClick={e=>{if(e.target===e.currentTarget&&!ocupado){setConfirmacao(null);setErro('');}}}><section className="pm-cat-modal pm-cat-confirm" role="dialog" aria-modal="true" aria-label="Confirmar exclusão"><header><h2>Excluir {catNome[confirmacao.tipo]}?</h2><button disabled={ocupado} onClick={()=>{setConfirmacao(null);setErro('');}}>Fechar</button></header><div className="pm-cat-confirm-body"><p>Deseja excluir <strong>{confirmacao.r.nome}</strong>?</p><p>{confirmacao.tipo==='grupos'?'Os adicionais deste grupo também serão excluídos.':'Esta ação não poderá ser desfeita.'}</p>{erro&&<p className="pm-cat-erro" role="alert">{erro}</p>}</div><footer><button disabled={ocupado} onClick={()=>{setConfirmacao(null);setErro('');}}>Cancelar</button><button className="pm-cat-primary" disabled={ocupado} onClick={()=>void excluir(confirmacao.tipo,confirmacao.r)}>{ocupado?'Excluindo...':'Excluir'}</button></footer></section></div>}{editor&&<div className="pm-cat-overlay" onClick={e=>{if(e.target===e.currentTarget&&!ocupado){setEditor(null);setErro('');}}}><section className={"pm-cat-modal pm-cat-modal-"+editor.tipo} role="dialog" aria-modal="true" aria-label="Editar cardápio"><header><h2>{editor.id?'Editar':'Cadastrar'} {catNome[editor.tipo]}</h2><button disabled={ocupado} onClick={()=>setEditor(null)}>Fechar</button></header><form onSubmit={e=>{e.preventDefault();void salvar();}}><div className="pm-cat-modal-body"><label>Nome<input required maxLength={editor.tipo==='produtos'?160:editor.tipo==='categorias'?100:120} value={editor.campos.nome} onChange={e=>campo('nome',e.target.value)}/></label>
  {editor.tipo==='produtos'&&<><Precificador key={editor.id||'novo'} inicial={editor.campos.precificacao} aplicar={(f,preco)=>setEditor(e=>e?{...e,campos:{...e.campos,precificacao:f,preco_base:preco}}:e)}/><label>Descrição<textarea value={editor.campos.descricao} onChange={e=>campo('descricao',e.target.value)}/></label><div className="pm-cat-form-grid"><label>Categoria<select value={editor.campos.id_categoria??''} onChange={e=>campo('id_categoria',e.target.value||null)}><option value="">Sem categoria</option>{dados?.categorias.map(c=><option key={c.id_categoria} value={c.id_categoria}>{c.nome}</option>)}</select></label><label>Preço (R$)<input required type="number" min="0" step="0.01" value={editor.campos.preco_base} onChange={e=>campo('preco_base',e.target.value)}/></label></div><div className="pm-cat-upload">{editor.campos.caminho_imagem&&<img src={imagem(editor.campos.caminho_imagem)} alt="Prévia"/>}<label className="pm-cat-novo">Selecionar imagem<input disabled={ocupado} type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{const f=e.target.files?.[0];if(f)void enviar(f);e.target.value='';}}/></label>{editor.campos.caminho_imagem&&<button type="button" disabled={ocupado} onClick={()=>campo('caminho_imagem',null)}>Remover imagem</button>}<small>PNG, JPEG ou WebP · Até 5 MB</small></div><fieldset><legend>Grupos de adicionais</legend>{dados?.grupos.map(g=><label className="pm-cat-check" key={g.id_grupo}><input type="checkbox" checked={editor.campos.grupos.includes(String(g.id_grupo))} onChange={e=>campo('grupos',e.target.checked?[...editor.campos.grupos,String(g.id_grupo)]:editor.campos.grupos.filter((v:string)=>v!==String(g.id_grupo)))}/>{g.nome}</label>)}</fieldset></>}
  {editor.tipo==='categorias'&&<fieldset className="pm-cat-members"><legend>Produtos da categoria</legend><div className="pm-cat-member-tools"><input type="search" aria-label="Pesquisar produtos da categoria" placeholder="Pesquisar produtos..." value={buscaProdutos} onChange={e=>setBuscaProdutos(e.target.value)}/><span>{editor.campos.produtos.length} selecionados</span></div>{!dados?.produtos.some(p=>p.nome.toLowerCase().includes(buscaProdutos.trim().toLowerCase()))&&<p>Nenhum produto encontrado.</p>}{dados?.produtos.filter(p=>p.nome.toLowerCase().includes(buscaProdutos.trim().toLowerCase())).map(p=>{const id=String(p.id_produto),marcado=editor.campos.produtos.includes(id);return <label className={"pm-cat-member"+(marcado?" selecionado":"")} key={id}><input type="checkbox" checked={marcado} onChange={e=>campo('produtos',e.target.checked?[...editor.campos.produtos,id]:editor.campos.produtos.filter((v:string)=>v!==id))}/><span><strong>{p.nome}</strong><small>{nomeCat(p.id_categoria)}</small></span><span>{moeda(p.preco_base)}</span></label>;})}</fieldset>}

  {editor.tipo==='grupos'&&<div className="pm-cat-form-grid">{['minimo_escolhas','maximo_escolhas'].map((k,i)=><label key={k}>{i?'Máximo':'Mínimo'} de escolhas<input required type="number" min="0" value={editor.campos[k]} onChange={e=>campo(k,Number(e.target.value))}/></label>)}</div>}
  {editor.tipo==='adicionais'&&<><label>Grupo<select required value={editor.campos.id_grupo} onChange={e=>campo('id_grupo',e.target.value)}>{dados?.grupos.map(g=><option key={g.id_grupo} value={g.id_grupo}>{g.nome}</option>)}</select></label><label>Acréscimo (R$)<input required type="number" min="0" step="0.01" value={editor.campos.acrescimo_preco} onChange={e=>campo('acrescimo_preco',e.target.value)}/></label><label>Tipo<select value={editor.campos.tipo} onChange={e=>{campo('tipo',e.target.value);if(e.target.value==='multiplo'&&!editor.campos.numero_maximo)campo('numero_maximo',2);}}><option value="unico">Único</option><option value="multiplo">Múltiplo</option></select></label>{editor.campos.tipo==='multiplo'&&<label>Quantidade máxima<input type="number" min="2" required value={editor.campos.numero_maximo??2} onChange={e=>campo('numero_maximo',Number(e.target.value))}/></label>}</>}
  {editor.tipo!=='categorias'&&<label className="pm-cat-check"><input type="checkbox" checked={Boolean(editor.campos[editor.tipo==='grupos'?'ativo':'disponivel'])} onChange={e=>campo(editor.tipo==='grupos'?'ativo':'disponivel',e.target.checked)}/>{editor.tipo==='grupos'?'Grupo ativo':'Disponível no cardápio'}</label>}{erro&&<p role="alert" className="pm-cat-erro">{erro}</p>}</div><footer><button type="button" disabled={ocupado} onClick={()=>setEditor(null)}>Cancelar</button><button className="pm-cat-primary" disabled={ocupado} type="submit">{ocupado?'Aguarde...':'Salvar alterações'}</button></footer></form></section></div>}</section>;
}

function Compartilhar({loja}:{loja:Loja}){
 const [msg,setMsg]=useState(''),[qr,setQr]=useState('');
 const link=loja.id_loja?`${window.location.origin}/?loja=${encodeURIComponent(String(loja.id_loja))}`:'';
 useEffect(()=>{let ativo=true;setQr('');if(link) QRCode.toDataURL(link,{width:768,margin:4,errorCorrectionLevel:'M'}).then(v=>{if(ativo)setQr(v)}).catch(()=>{if(ativo)setMsg('Não foi possível gerar o QR Code.')});return()=>{ativo=false}},[link]);
 return <section className="pm-admin-painel pm-conf-card pm-conf-share"><header><small>DIVULGAÇÃO</small><h2>Compartilhamento</h2><p>Seu cardápio digital, pronto para compartilhar.</p></header><div className="pm-conf-share-grid"><div className="pm-conf-qr">{qr?<img src={qr} alt="QR Code do cardápio"/>:<span>{link?'Gerando QR Code...':'Link indisponível'}</span>}{qr&&<a download={`${loja.url}-qrcode.png`} href={qr}>Baixar QR Code PNG</a>}</div><div className="pm-conf-share-info"><label>Link do estabelecimento<input readOnly value={link} aria-label="Link do cardápio"/></label><div className="pm-conf-row"><button disabled={!link} onClick={async()=>{try{await navigator.clipboard.writeText(link);setMsg('Link copiado!')}catch{setMsg('Não foi possível copiar.')}}}>Copiar link</button>{link&&<><a href={'https://wa.me/?text='+encodeURIComponent(link)} target="_blank" rel="noreferrer">WhatsApp</a><a href={link} target="_blank" rel="noreferrer">Abrir cardápio</a></>}</div>{msg&&<p role="status">{msg}</p>}{/^(localhost|127\.0\.0\.1)$/.test(window.location.hostname)&&<p>O link local não funciona em outros dispositivos. Em produção, o QR Code utilizará o domínio do site.</p>}</div></div></section>;
}
type ConfigLoja={agendamento_antecedencia_min:number;agendamento_limite_dias:number;agendamento_intervalo_min:number;agendamento_limite_pedidos:number;agendamento_loja_fechada:boolean;nome:string;tipo_operacao:string;pedidos_agendados:boolean;suspenso:boolean;usar_gps:boolean;latitude:number|null;longitude:number|null};
function Configuracoes({loja}:{loja:Loja}){
 const [d,setD]=useState<ConfigLoja|null>(null),[msg,setMsg]=useState(''),[erro,setErro]=useState(''),[busy,setBusy]=useState(false),[modal,setModal]=useState<string|false>(false),[nome,setNome]=useState('');
 async function req(method='GET',body?:unknown){const r=await fetch('/api/admin/configuracoes',{method,headers:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});const j=await r.json();if(!r.ok)throw new Error(j.erro||'Erro ao processar configurações.');return j;}
 useEffect(()=>{req().then(j=>setD({...j,agendamento_loja_fechada:!!j.agendamento_loja_fechada,pedidos_agendados:!!j.pedidos_agendados,suspenso:!!j.suspenso,usar_gps:!!j.usar_gps,latitude:j.latitude===null?null:Number(j.latitude),longitude:j.longitude===null?null:Number(j.longitude)})).catch(e=>setErro(e.message));},[]);
 useEffect(()=>{const f=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!busy)setModal(false)};window.addEventListener('keydown',f);return()=>window.removeEventListener('keydown',f)},[busy]);
 async function salvar(){setBusy(true);setErro('');setMsg('');try{await req('PATCH',d);setMsg('Configurações salvas.')}catch(e){setErro((e as Error).message)}finally{setBusy(false)}}
 async function excluir(){setBusy(true);setErro('');try{if(modal==='loja'){await req('DELETE',{nome});window.location.replace('/')}else{const r=await fetch('/api/admin/configuracoes/acao',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({acao:modal,confirmacao:nome})});const j=await r.json();if(!r.ok)throw new Error(j.erro||'Falha na operação.');setMsg(`${j.total} registros afetados.`);setModal(false)}}catch(e){setErro((e as Error).message);setModal(false)}finally{setBusy(false)}}
 if(!d)return <section className="pm-admin-painel">{erro||'Carregando configurações...'}</section>;
 return <div className="pm-conf pm-conf-v2"><header className="pm-conf-hero"><div><small>ADMINISTRAÇÃO DO ESTABELECIMENTO</small><h1>Configurações</h1><p>Gerencie a operação e as preferências da sua loja.</p></div><div className="pm-conf-ident"><LogoLoja loja={loja}/><strong>{loja.nome}</strong></div></header>
 <Compartilhar loja={loja}/>
 <section className="pm-admin-painel pm-conf-card"><header><small>01 / OPERAÇÃO</small><h2>Tipo de estabelecimento</h2></header><div className="pm-conf-tipos">{[['tradicional','Tradicional','Endereço fixo e retirada no balcão.'],['dark_kitchen','Dark Kitchen','Cozinha exclusiva para pedidos e retirada.'],['ponto_movel','Ponto móvel','Localização variável ou endereço padrão.']].map(([id,t,desc],i)=><button disabled={busy} key={id} aria-pressed={d.tipo_operacao===id} className={d.tipo_operacao===id?'selecionado':''} onClick={()=>setD({...d,tipo_operacao:id,usar_gps:id===d.tipo_operacao?d.usar_gps:false})}><span className="pm-conf-type-top"><span>0{i+1}</span><span className="pm-conf-radio"/></span><strong>{t}</strong><small>{desc}</small><span className="pm-conf-type-status">{d.tipo_operacao===id?'Selecionado':'Selecionar'}</span></button>)}</div>{d.tipo_operacao==='ponto_movel'&&<div className="pm-conf-location"><h3>Localização operacional</h3><div className="pm-conf-row"><button disabled={busy} aria-pressed={!d.usar_gps} onClick={()=>setD({...d,usar_gps:false})}>Endereço padrão</button><button disabled={busy} aria-pressed={d.usar_gps} onClick={()=>{setErro('');if(!navigator.geolocation){setErro('GPS indisponível.');return;}navigator.geolocation.getCurrentPosition(p=>setD(v=>v?.tipo_operacao==='ponto_movel'?{...v,usar_gps:true,latitude:p.coords.latitude,longitude:p.coords.longitude}:v),()=>setErro('Localização indisponível ou não autorizada.'),{timeout:15000})}}>Usar localização atual</button></div><p>{d.usar_gps?`${d.latitude}, ${d.longitude}`:'Endereço padrão selecionado'}</p></div>}</section>
 <div className="pm-conf-pair"><section className="pm-admin-painel pm-conf-card"><header><small>02 / RETIRADA</small><h2>Pedidos agendados</h2></header><label className="pm-conf-setting"><span><strong>Permitir agendamentos</strong><small>Retirada em data e horário escolhidos.</small></span><input disabled={busy} className="pm-conf-toggle" type="checkbox" checked={d.pedidos_agendados} onChange={e=>setD({...d,pedidos_agendados:e.target.checked})}/></label><fieldset className="pm-conf-agenda" disabled={busy||!d.pedidos_agendados}><legend>Regras de agendamento</legend><div className="pm-conf-agenda-grid"><label><strong>Tempo mínimo de antecedência</strong><input type="number" min={1} max={43200} value={d.agendamento_antecedencia_min} onChange={e=>setD({...d,agendamento_antecedencia_min:Number(e.target.value)})}/><small>Minutos antes da retirada</small></label><label><strong>Prazo máximo de agendamento</strong><input type="number" min={1} max={365} value={d.agendamento_limite_dias} onChange={e=>setD({...d,agendamento_limite_dias:Number(e.target.value)})}/><small>Dias disponíveis para agendar</small></label><label><strong>Intervalo entre horários</strong><input type="number" min={1} max={1440} value={d.agendamento_intervalo_min} onChange={e=>setD({...d,agendamento_intervalo_min:Number(e.target.value)})}/><small>Minutos entre opções de retirada</small></label><label><strong>Limite de pedidos por horário</strong><input type="number" min={1} max={1000} value={d.agendamento_limite_pedidos} onChange={e=>setD({...d,agendamento_limite_pedidos:Number(e.target.value)})}/><small>Quantidade máxima por horário</small></label></div><label className="pm-conf-setting"><span><strong>Agendar com a loja fechada</strong><small>Permitir pedidos antecipados fora do expediente.</small></span><input className="pm-conf-toggle" type="checkbox" checked={d.agendamento_loja_fechada} onChange={e=>setD({...d,agendamento_loja_fechada:e.target.checked})}/></label></fieldset>{d.pedidos_agendados&&<div className="pm-conf-exemplo"><h3>Exemplo de horários disponíveis</h3><p>Simulação de funcionamento a partir das 18h.</p><div className="pm-conf-horarios">{Array.from({length:8},(_,i)=>1080+i*Math.max(1,Math.min(1440,Math.floor(Number(d.agendamento_intervalo_min)||30)))).filter(m=>m<1440).map(m=><span key={m}>{String(Math.floor(m/60)).padStart(2,'0')}:{String(m%60).padStart(2,'0')}</span>)}</div></div>}</section><section className="pm-admin-painel pm-conf-card pm-conf-locked"><header><small>03 / LOGÍSTICA</small><h2>Entregas</h2></header><span className="pm-conf-pill">Em desenvolvimento</span><label className="pm-conf-setting"><span><strong>Delivery próprio</strong><small>Taxas e área de atendimento indisponíveis.</small></span><input className="pm-conf-toggle" type="checkbox" disabled/></label></section></div>
 <section className="pm-admin-painel pm-conf-card pm-conf-perigo"><header><small>04 / SEGURANÇA</small><h2>Zona de perigo</h2></header><label className="pm-conf-setting"><span><strong>Suspender estabelecimento</strong><small>Preserva os dados e o acesso administrativo.</small></span><input disabled={busy} className="pm-conf-toggle" type="checkbox" checked={d.suspenso} onChange={e=>setD({...d,suspenso:e.target.checked})}/></label>{[['cancelar','Cancelar pedidos pendentes','Cancela pedidos que aguardam confirmação.','Cancelar pedidos'],['desativar','Desativar todos os produtos','Preserva o cardápio e torna os produtos indisponíveis.','Desativar produtos'],['produtos','Excluir todos os produtos','Remove produtos sem apagar o histórico de vendas.','Excluir produtos']].map(([id,t,desc,b])=><div className="pm-conf-setting" key={id}><span><strong>{t}</strong><small>{desc}</small></span><button className="pm-conf-danger-outline" disabled={busy} onClick={()=>{setNome('');setModal(id)}}>{b}</button></div>)}<div className="pm-conf-setting"><span><strong>Excluir estabelecimento</strong><small>Ação permanente, sujeita à verificação de pedidos.</small></span><button disabled={busy} onClick={()=>{setNome('');setModal('loja')}}>Excluir loja</button></div></section>
 <div className="pm-conf-footer"><div>{erro?<span role="alert">{erro}</span>:msg?<span role="status">{msg}</span>:<span>Configurações do estabelecimento</span>}</div><button disabled={busy} onClick={()=>void salvar()}>{busy?'Aguarde...':'Salvar configurações'}</button></div>{modal&&<div className="pm-conf-overlay" onClick={()=>!busy&&setModal(false)}><section role="dialog" aria-modal="true" aria-label="Confirmar ação administrativa" className="pm-conf-dialog" onClick={e=>e.stopPropagation()}><header><h2>Confirmar {modal==='loja'?'exclusão da loja':modal==='produtos'?'exclusão dos produtos':modal==='cancelar'?'cancelamento dos pedidos':'desativação dos produtos'}?</h2><button aria-label="Fechar" disabled={busy} onClick={()=>setModal(false)}>×</button></header><p>Digite {modal==='loja'?d.nome:modal==='produtos'?'EXCLUIR PRODUTOS':'CONFIRMAR'} para confirmar. {modal==='loja'&&'Lojas com histórico de pedidos não podem ser excluídas.'}</p><input value={nome} onChange={e=>setNome(e.target.value)} placeholder={modal==='loja'?d.nome:modal==='produtos'?'EXCLUIR PRODUTOS':'CONFIRMAR'}/><footer className="pm-conf-row"><button disabled={busy} onClick={()=>setModal(false)}>Cancelar</button><button disabled={busy||nome!==(modal==='loja'?d.nome:modal==='produtos'?'EXCLUIR PRODUTOS':'CONFIRMAR')} onClick={()=>void excluir()}>Confirmar ação</button></footer></section></div>}</div>;
}

 type FichaPreco={ingredientes:{nome:string;compra:string;quantidade:string;uso:string;perda:string}[];embalagem:string;fixos:string;vendas:string;taxa:string;imposto:string;margem:string};
 function Precificador({inicial,aplicar}:{inicial?:FichaPreco|string|null;aplicar:(f:FichaPreco,p:string)=>void}){
 const [aberto,setAberto]=useState(false);const [f,setF]=useState<FichaPreco>(()=>{try{if(inicial)return typeof inicial==='string'?JSON.parse(inicial):inicial}catch{}return {ingredientes:[{nome:'',compra:'0',quantidade:'1000',uso:'100',perda:'0'}],embalagem:'0',fixos:'0',vendas:'1000',taxa:'0',imposto:'0',margem:'30'}});const [aplicado,setAplicado]=useState(false);
 const n=(v:string)=>Number(v);const custo=f.ingredientes.reduce((a,i)=>a+n(i.compra)*n(i.uso)/(n(i.quantidade)*(1-n(i.perda)/100)),0)+n(f.embalagem);const operacional=n(f.fixos)/n(f.vendas);const total=custo+operacional;const taxas=(n(f.taxa)+n(f.imposto))/100;const margem=n(f.margem)/100;const valido=f.ingredientes.every(i=>i.nome.trim()&&[i.compra,i.quantidade,i.uso,i.perda].every(v=>v!==''&&Number.isFinite(n(v))&&n(v)>=0)&&n(i.quantidade)>0&&n(i.perda)<100)&&[f.embalagem,f.fixos,f.vendas,f.taxa,f.imposto,f.margem].every(v=>v!==''&&Number.isFinite(n(v))&&n(v)>=0)&&n(f.vendas)>0&&taxas+margem<1&&Number.isFinite(total)&&total>0;const preco=valido?Math.ceil(total/(1-taxas-margem)*100)/100:0;
 const mudar=(k:keyof FichaPreco,v:string)=>{setF(a=>({...a,[k]:v}));setAplicado(false)};
 return <section className="pm-price"><button type="button" className="pm-price-open" onClick={()=>setAberto(!aberto)}>{aberto?'Ocultar calculadora':'Calcular preço de venda'}</button>{aberto&&<><h3>Ficha técnica e precificação</h3><p>Use a mesma unidade de medida na quantidade comprada e utilizada (g, ml ou unidades).</p>{f.ingredientes.map((i,j)=><div className="pm-price-item" key={j}><label>Ingrediente<input value={i.nome} onChange={e=>{setF(a=>({...a,ingredientes:a.ingredientes.map((x,k)=>k===j?{...x,nome:e.target.value}:x)}));setAplicado(false)}}/></label>{([['compra','Preço de compra (R$)'],['quantidade','Quantidade comprada'],['uso','Quantidade utilizada'],['perda','Desperdício (%)']] as const).map(([k,t])=><label key={k}>{t}<input type="number" min="0" step="any" value={i[k]} onChange={e=>{setF(a=>({...a,ingredientes:a.ingredientes.map((x,l)=>l===j?{...x,[k]:e.target.value}:x)}));setAplicado(false)}}/></label>)}<button type="button" onClick={()=>{setF(a=>({...a,ingredientes:a.ingredientes.filter((_,k)=>k!==j)}));setAplicado(false)}}>Remover</button></div>)}<button type="button" onClick={()=>{setF(a=>({...a,ingredientes:[...a.ingredientes,{nome:'',compra:'0',quantidade:'1000',uso:'100',perda:'0'}]}));setAplicado(false)}}>+ Ingrediente</button><div className="pm-price-grid">{([['embalagem','Embalagem (R$)'],['fixos','Despesas mensais (R$)'],['vendas','Unidades vendidas por mês'],['taxa','Taxa de pagamento (%)'],['imposto','Impostos (%)'],['margem','Margem desejada (%)']] as const).map(([k,t])=><label key={k}>{t}<input type="number" min="0" step="any" value={f[k]} onChange={e=>mudar(k,e.target.value)}/></label>)}</div>{valido&&preco<=99999999.99?<div className="pm-price-result"><small>PREÇO SUGERIDO</small><strong>{moeda(preco)}</strong><span>Custo direto: {moeda(custo)} · Operacional: {moeda(operacional)}</span><span>Taxas e impostos: {moeda(preco*taxas)} · Lucro estimado: {moeda(preco*(1-taxas)-total)}</span><button type="button" onClick={()=>{aplicar(f,preco.toFixed(2));setAplicado(true)}}>{aplicado?'Preço aplicado — salve o produto':'Aplicar preço ao produto'}</button></div>:<p>Confira os custos, quantidades e percentuais. Taxas e margem devem somar menos de 100%.</p>}</>}</section>;
 }

function EditorDivulgacao(){
 const [d,setD]=useState({titulo:'',subtitulo:'',banner:'',galeria:[] as string[],promocoes:[] as string[],instagram:'',facebook:'',whatsapp:''});
 const [pronto,setPronto]=useState(false),[busy,setBusy]=useState(false),[msg,setMsg]=useState('');
 useEffect(()=>{let ativo=true;catRequest('divulgacao').then(v=>{if(ativo){setD(a=>({...a,...v}));setPronto(true)}}).catch(e=>{if(ativo)setMsg(e.message)});return()=>{ativo=false}},[]);
 async function upload(k:'banner'|'galeria'|'promocoes',f:File){setBusy(true);setMsg('');try{if(!['image/png','image/jpeg','image/webp'].includes(f.type)||f.size>5242880)throw new Error('Use PNG, JPEG ou WebP de até 5 MB.');const r=await catRequest('personalizacao/imagem/capa',{method:'POST',headers:{'Content-Type':f.type},body:f});setD(a=>({...a,[k]:k==='banner'?r.caminho:[...a[k],r.caminho].slice(0,12)}))}catch(e){setMsg((e as Error).message)}finally{setBusy(false)}}
 async function salvar(){setBusy(true);setMsg('');try{await catRequest('divulgacao',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)});setMsg('Divulgação salva.')}catch(e){setMsg((e as Error).message)}finally{setBusy(false)}}
 if(!pronto)return <section className="pm-pers-card">{msg||'Carregando divulgação...'}</section>;
 return <form className="pm-div-editor" onSubmit={e=>{e.preventDefault();void salvar()}}><section className="pm-pers-card"><h2>Banner principal</h2><div className="pm-pers-grid"><label>Título<input maxLength={100} value={d.titulo} onChange={e=>setD({...d,titulo:e.target.value})}/></label><label>Texto promocional<textarea maxLength={240} value={d.subtitulo} onChange={e=>setD({...d,subtitulo:e.target.value})}/></label></div></section>{(['banner','promocoes','galeria'] as const).map(k=>{const lista=k==='banner'?(d.banner?[d.banner]:[]):d[k];return <section className="pm-pers-card" key={k}><h2>{{banner:'Imagem principal',promocoes:'Promoções e novidades',galeria:'Galeria de fotografias'}[k]}</h2><div className="pm-div-fotos">{lista.map((url,i)=><article key={i}><img src={imagem(url)} alt="Prévia"/><div>{k!=='banner'&&<><button type="button" disabled={busy||i===0} onClick={()=>setD(a=>{const l=[...a[k]];[l[i-1],l[i]]=[l[i],l[i-1]];return {...a,[k]:l}})}>←</button><button type="button" disabled={busy||i===lista.length-1} onClick={()=>setD(a=>{const l=[...a[k]];[l[i+1],l[i]]=[l[i],l[i+1]];return {...a,[k]:l}})}>→</button></>}<button type="button" disabled={busy} onClick={()=>setD(a=>({...a,[k]:k==='banner'?'':a[k].filter((_,j)=>j!==i)}))}>Remover</button></div></article>)}</div><label>Enviar imagem<input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy||(k!=='banner'&&lista.length>=12)} onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void upload(k,f)}}/></label></section>})}<section className="pm-pers-card"><h2>Redes sociais</h2><div className="pm-pers-grid">{(['instagram','facebook','whatsapp'] as const).map(k=><label key={k}>{k}<input type="url" placeholder="https://" value={d[k]} onChange={e=>setD({...d,[k]:e.target.value})}/></label>)}</div></section><div className="pm-div-save"><span role="status">{msg}</span><button disabled={busy} type="submit">{busy?'Aguarde...':'Salvar divulgação'}</button></div></form>
}

type Cupom = {id_cupom?:number;codigo:string;tipo:'percentual'|'fixo';valor:string;pedido_minimo:string;validade:string|null;limite_usos:string|null;usos:number;ativo:boolean};
const cupomNovo=():Cupom=>({codigo:'',tipo:'percentual',valor:'10',pedido_minimo:'0',validade:null,limite_usos:null,usos:0,ativo:true});
function Cupons(){
 const [lista,setLista]=useState<Cupom[]>([]),[editor,setEditor]=useState<Cupom|null>(null),[excluir,setExcluir]=useState<Cupom|null>(null),[erro,setErro]=useState(''),[ok,setOk]=useState(''),[ocupado,setOcupado]=useState(false),[busca,setBusca]=useState(''),[carregando,setCarregando]=useState(true);
 async function carregar(){setCarregando(true);try{setLista(await catRequest('cupons'));}catch(e){setErro((e as Error).message);}finally{setCarregando(false);}}
 useEffect(()=>{void carregar();},[]);
 useEffect(()=>{if(!editor&&!excluir)return;const anterior=document.body.style.overflow;document.body.style.overflow='hidden';const fechar=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!ocupado){setEditor(null);setExcluir(null);}};window.addEventListener('keydown',fechar);return()=>{document.body.style.overflow=anterior;window.removeEventListener('keydown',fechar);};},[Boolean(editor),Boolean(excluir),ocupado]);
 async function gravar(c:Cupom){setOcupado(true);setErro('');setOk('');try{await catRequest('cupons'+(c.id_cupom?'/'+c.id_cupom:''),{method:c.id_cupom?'PATCH':'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...c,ativo:Boolean(c.ativo)})});setEditor(null);await carregar();setOk('Cupom salvo.');}catch(e){setErro((e as Error).message);}finally{setOcupado(false);}}
 async function remover(){if(!excluir)return;setOcupado(true);setErro('');setOk('');try{await catRequest('cupons/'+excluir.id_cupom,{method:'DELETE'});setExcluir(null);await carregar();setOk('Cupom excluído.');}catch(e){setErro((e as Error).message);}finally{setOcupado(false);}}
 const hoje=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date());
 const estado=(c:Cupom)=>!c.ativo?'Inativo':c.validade&&c.validade<hoje?'Expirado':c.limite_usos!=null&&c.usos>=Number(c.limite_usos)?'Esgotado':'Ativo';
 return <section className="pm-cupons"><header className="pm-cup-hero"><div><small>GESTÃO DE DESCONTOS</small><h2>Cupons da loja</h2><p>Crie descontos exclusivos para seu estabelecimento.</p></div><button onClick={()=>{setErro('');setEditor(cupomNovo());}}>+ Criar cupom</button></header><div className="pm-cup-metricas">{[['Total de cupons',lista.length],['Ativos',lista.filter(c=>estado(c)==='Ativo').length],['Utilizações',lista.reduce((n,c)=>n+Number(c.usos),0)]].map(([t,n])=><div key={t}><small>{t}</small><strong>{n}</strong></div>)}</div><div className="pm-cup-lista"><div className="pm-cup-tools"><h3>Cupons cadastrados</h3><input placeholder="Buscar código..." value={busca} onChange={e=>setBusca(e.target.value)}/></div>{!editor&&!excluir&&erro&&<p role="alert" className="pm-cup-erro">{erro}</p>}{ok&&!erro&&<p role="status">{ok}</p>}{carregando?<p>Carregando cupons...</p>:<div className="pm-cup-scroll"><table><thead><tr>{['Código','Desconto','Pedido mínimo','Validade','Usos','Situação','Ações'].map(t=><th key={t}>{t}</th>)}</tr></thead><tbody>{lista.filter(c=>c.codigo.includes(busca.toUpperCase())).map(c=><tr key={c.id_cupom}><td><strong className="pm-cup-code">{c.codigo}</strong></td><td><div className="pm-cup-discount"><strong>{c.tipo==='percentual'?Number(c.valor)+'%':moeda(c.valor)}</strong><small>{c.tipo==='percentual'?'Percentual':'Valor fixo'}</small></div></td><td>{moeda(c.pedido_minimo)}</td><td>{c.validade?c.validade.split('-').reverse().join('/'):'Sem validade'}</td><td><div className="pm-cup-usage"><span><strong>{c.usos}</strong> / {c.limite_usos??'Ilimitado'}</span>{c.limite_usos!=null&&Number(c.limite_usos)>0&&<progress aria-label="Utilizações do cupom" value={Math.min(Number(c.usos),Number(c.limite_usos))} max={Number(c.limite_usos)}/>}</div></td><td><span className={'pm-cup-status '+estado(c).toLowerCase()}>{estado(c)}</span></td><td><div className="pm-cup-acoes"><button disabled={ocupado} onClick={()=>{setErro('');setEditor({...c,ativo:Boolean(c.ativo)});}}>Editar</button><button disabled={ocupado} onClick={()=>void gravar({...c,ativo:!c.ativo})}>{c.ativo?'Desativar':'Ativar'}</button><button disabled={ocupado||Number(c.usos)>0} onClick={()=>{setErro('');setExcluir(c);}}>Excluir</button></div></td></tr>)}</tbody></table>{!lista.filter(c=>c.codigo.includes(busca.toUpperCase())).length&&<p>Nenhum cupom encontrado.</p>}</div>}</div>
 {editor&&<div className="pm-cup-overlay" onClick={()=>{if(!ocupado)setEditor(null);}}><form className="pm-cup-modal pm-cup-editor" role="dialog" aria-modal="true" aria-labelledby="pm-cup-titulo" onClick={e=>e.stopPropagation()} onSubmit={e=>{e.preventDefault();void gravar(editor);}}><header><div className="pm-cup-heading"><span className="pm-cup-heading-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 6h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4z"/><path d="M15 6v2m0 3v2m0 3v2"/></svg></span><div><small>GESTÃO DE DESCONTOS</small><h2 id="pm-cup-titulo">{editor.id_cupom?'Editar cupom':'Criar cupom'}</h2><p>Configure uma oferta exclusiva para sua loja.</p></div></div><button className="pm-cup-close" type="button" aria-label="Fechar" disabled={ocupado} onClick={()=>setEditor(null)} /></header><div className="pm-cup-body pm-cup-editor-body"><div className="pm-cup-fields"><label>Código<input required minLength={3} maxLength={40} pattern="[A-Za-z0-9_\-]+" placeholder="EX.: ESTRELA10" value={editor.codigo} onChange={e=>setEditor({...editor,codigo:e.target.value.toUpperCase()})}/></label><fieldset className="pm-cup-tipos"><legend>Tipo de desconto</legend>{(['percentual','fixo'] as const).map(tipo=><button key={tipo} type="button" aria-pressed={editor.tipo===tipo} className={editor.tipo===tipo?'selecionado':''} onClick={()=>setEditor({...editor,tipo})}><strong>{tipo==='percentual'?'%':'R$'}</strong><span>{tipo==='percentual'?'Percentual':'Valor fixo'}</span></button>)}</fieldset><label>Valor do desconto ({editor.tipo==='percentual'?'%':'R$'})<input required type="number" min="0.01" max={editor.tipo==='percentual'?100:99999999.99} step="0.01" value={editor.valor} onChange={e=>setEditor({...editor,valor:e.target.value})}/></label><label>Pedido mínimo (R$)<input required type="number" min="0" step="0.01" value={editor.pedido_minimo} onChange={e=>setEditor({...editor,pedido_minimo:e.target.value})}/></label><label>Validade (opcional)<input type="date" value={editor.validade??''} onChange={e=>setEditor({...editor,validade:e.target.value||null})}/></label><label>Limite de usos (opcional)<input type="number" min="1" step="1" value={editor.limite_usos??''} onChange={e=>setEditor({...editor,limite_usos:e.target.value||null})}/></label><label className="pm-cup-check"><input type="checkbox" checked={editor.ativo} onChange={e=>setEditor({...editor,ativo:e.target.checked})}/> Cupom ativo</label><small className="pm-cup-hint">Deixe validade e limite de usos vazios para não restringir o cupom.</small>{erro&&<p role="alert" className="pm-cup-erro">{erro}</p>}</div><aside className="pm-cup-preview"><small>PRÉVIA DO CUPOM</small><div className="pm-cup-ticket"><span>DESCONTO EXCLUSIVO</span><strong>{editor.tipo==='percentual'?`${Number(editor.valor)||0}%`:moeda(editor.valor||0)}</strong><span>DE DESCONTO</span><div className="pm-cup-ticket-code">{editor.codigo||'SEU CUPOM'}</div></div><dl><div><dt>Pedido mínimo</dt><dd>{moeda(editor.pedido_minimo||0)}</dd></div><div><dt>Validade</dt><dd>{editor.validade?editor.validade.split('-').reverse().join('/'):'Sem validade'}</dd></div><div><dt>Limite</dt><dd>{editor.limite_usos||'Ilimitado'}</dd></div><div><dt>Situação</dt><dd>{editor.ativo?'Ativo':'Inativo'}</dd></div></dl><p>Válido exclusivamente neste estabelecimento.</p></aside></div><footer><button type="button" disabled={ocupado} onClick={()=>setEditor(null)}>Cancelar</button><button disabled={ocupado} type="submit">{ocupado?'Salvando...':'Salvar cupom'}</button></footer></form></div>}
 {excluir&&<div className="pm-cup-overlay" onClick={()=>{if(!ocupado)setExcluir(null);}}><div className="pm-cup-modal" role="dialog" aria-modal="true" aria-label="Excluir cupom" onClick={e=>e.stopPropagation()}><header><h2>Excluir cupom</h2></header><div className="pm-cup-body"><p>Deseja excluir o cupom {excluir.codigo}?</p>{erro&&<p role="alert" className="pm-cup-erro">{erro}</p>}</div><footer><button disabled={ocupado} onClick={()=>setExcluir(null)}>Cancelar</button><button disabled={ocupado} onClick={()=>void remover()}>Excluir</button></footer></div></div>}
 </section>;
}
