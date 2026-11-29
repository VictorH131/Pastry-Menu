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



type Loja = { id_loja: number; nome: string; caminho_logo: string | null; ativo: boolean };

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
      setLoja(atual => atual ? { ...atual, ativo: d.ativo } : atual);
    } catch (e) { setErroOperacao(e instanceof Error ? e.message : 'Erro ao salvar.'); }
    finally { setSalvando(false); }
  }
  async function carregarLoja(signal?: AbortSignal) {

    setCarregando(true);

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

            <section className="pm-admin-operacao"><span className={`pm-admin-indicador ${loja.ativo ? '' : 'inativo'}`} /><div><strong>{loja.ativo ? 'Loja aberta' : 'Loja fechada'}</strong><span>{loja.ativo ? 'Recebendo pedidos' : 'Não recebendo novos pedidos'}</span>{erroOperacao && <span role="alert">{erroOperacao}</span>}</div><button type="button" className="pm-admin-switch" role="switch" aria-checked={!!loja.ativo} aria-label="Loja aberta" disabled={salvando} onClick={() => void alternarLoja()}><span /></button></section>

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

          {tela === 'avaliacoes' && <section className="pm-admin-painel"><Avaliacoes /></section>}
          {tela === 'pedidos' && <PedidosPainel pedidos={pedidos} atualizar={() => carregarLoja()} />}

          {tela === 'cardapio' && <section className="pm-admin-painel pm-admin-pagina"><h2>Cardápio</h2><p>Organize categorias, produtos e preços da sua loja.</p><div className="pm-admin-aviso">O gerenciamento de produtos será exibido aqui quando a API do cardápio estiver conectada. Nenhum produto fictício foi adicionado.</div></section>}

          {tela === 'personalizacao' && <section className="pm-admin-painel pm-admin-pagina"><h2>Personalização</h2><p>Identidade visual do estabelecimento.</p><div className="pm-admin-identidade"><LogoLoja loja={loja} /><div><strong>{loja.nome}</strong><small>Logo atual da loja</small></div></div><div className="pm-admin-aviso">A alteração da logo e das cores ficará disponível quando a rota de atualização estiver integrada.</div></section>}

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
function Avaliacoes({ resumo = false }: { resumo?: boolean }) {
  const [dados, setDados] = useState<{ media: number; total: number; avaliacoes: { id: string; nota: number; comentario: string }[] } | null>(null); const [erro, setErro] = useState('');
  useEffect(() => { const c = new AbortController(); fetch('/api/admin/avaliacoes', { credentials: 'include', signal: c.signal }).then(async r => { if (!r.ok) throw new Error('Avaliações indisponíveis no banco.'); return r.json(); }).then(d => { if (!c.signal.aborted) setDados(d); }).catch(e => { if (!c.signal.aborted) setErro(e.message); }); return () => c.abort(); }, []);
  return erro ? <p>{erro}</p> : !dados ? <p>Carregando avaliações...</p> : <><strong>{dados.total ? Number(dados.media).toFixed(1) : '—'} / 5</strong><p>{dados.total} avaliações</p>{!resumo && dados.avaliacoes.map(a => <article key={a.id} className="pm-admin-avaliacao"><strong>{a.nota}/5</strong><p>{a.comentario}</p></article>)}</>;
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
  return <article className="pm-pedido-cartao"><button type="button" className="pm-pedido-cabecalho" aria-expanded={aberto} onClick={() => { setAberto(!aberto); setConfirmacao(''); }}><span><strong>Pedido #{p.numero_pedido}</strong><small>{p.nome_cliente} · {new Date(p.criado_em).toLocaleString('pt-BR')}</small></span><span>{moeda(p.total)}</span><span className={`pm-admin-status status-${p.situacao}`}>{statusPedido[p.situacao] ?? p.situacao}</span><span>{aberto ? 'Recolher' : 'Detalhes'}</span></button>{aberto && <div className="pm-pedido-detalhes">{erro && <p role="alert">{erro}</p>}{!dados && !erro && <p>Carregando pedido...</p>}{dados && <><div className="pm-pedido-info"><span>Telefone: {dados.pedido.celular_cliente || 'Não informado'}</span><span>Modalidade: Retirada no balcão</span><span>Pagamento preferido: {dados.pedido.preferencia_pagamento || 'Não informado'}</span>{dados.pedido.agendado_para && <span>Agendado: {new Date(dados.pedido.agendado_para).toLocaleString('pt-BR')}</span>}</div><h3>Itens do pedido</h3>{dados.itens.map(i => <div className="pm-pedido-item" key={i.id_item_pedido}><div><strong>{i.quantidade} × {i.nome_produto}</strong>{i.adicionais.map(a => <small key={a.id_adicional_item}>{a.quantidade} × {a.nome_adicional} ({moeda(a.acrescimo_unitario)} / un.)</small>)}{i.observacoes && <small>{i.observacoes}</small>}</div><strong>{moeda(i.total_item)}</strong></div>)}{dados.pedido.observacoes && <p>Observações: {dados.pedido.observacoes}</p>}<div className="pm-pedido-info"><span>Subtotal: {moeda(dados.pedido.subtotal)}</span><span>Desconto: {moeda(dados.pedido.desconto)}</span><strong>Total: {moeda(dados.pedido.total)}</strong></div>{destino && (confirmacao ? <div className="pm-pedido-confirmacao"><strong>{confirmacao === 'pronto' ? 'Confirma que todos os itens estão prontos?' : 'Confirma o cancelamento do pedido?'}</strong><div className="pm-pedido-acoes"><button disabled={ocupado} onClick={() => setConfirmacao('')}>Voltar</button><button disabled={ocupado} onClick={() => void alterar(confirmacao)}>Confirmar</button></div></div> : <div className="pm-pedido-acoes"><button disabled={ocupado} onClick={() => destino === 'pronto' ? setConfirmacao(destino) : void alterar(destino)}>{({ confirmado: 'Confirmar pedido', preparando: 'Iniciar preparação', pronto: 'Marcar como pronto', concluido: 'Concluir pedido' } as Record<string, string>)[destino]}</button><button disabled={ocupado} onClick={() => setConfirmacao('cancelado')}>Cancelar pedido</button></div>)}</>}</div>}</article>;
}
function PedidosPainel({ pedidos, atualizar }: { pedidos: Pedido[] | null; atualizar: () => Promise<void> }) {
  const encerrado = (p: Pedido) => ['concluido', 'cancelado'].includes(p.situacao);
  return <div className="pm-admin-pedidos-grupos">{[{ titulo: 'Pedidos em andamento', lista: pedidos?.filter(p => !encerrado(p)), classe: 'andamento' }, { titulo: 'Histórico de pedidos', lista: pedidos?.filter(encerrado), classe: 'historico' }].map(g => <section key={g.classe} className={`pm-admin-painel pm-admin-pedidos-${g.classe}`}><div className="pm-admin-painel-topo"><h2>{g.titulo}</h2><strong>{g.lista?.length ?? '—'}</strong></div>{g.lista?.length ? g.lista.map(p => <PedidoCartao key={p.id} p={p} atualizar={atualizar} />) : <p>{pedidos === null ? 'Dados indisponíveis.' : 'Nenhum pedido nesta seção.'}</p>}</section>)}</div>;
}
