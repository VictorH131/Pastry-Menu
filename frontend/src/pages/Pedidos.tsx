import { useEffect, useRef, useState } from 'react';
import { requisicao } from '../services/api';
import { moeda, type ItemSacola } from './Catalogo';
import '../styles/cliente.css';

type Extra = { id_adicional: number | null; nome_adicional: string; quantidade: number };
type Item = { id_item_pedido: number; id_produto: number | null; nome_produto: string; quantidade: number; total_item: string; observacoes?: string | null; caminho_imagem?: string | null; extras: Extra[] };
type Pedido = { id_pedido: number; id_loja: number; numero_pedido: string; situacao: string; total: string; criado_em: string; agendado_para?: string | null; preferencia_pagamento?: string | null; pagamento_momento?:'online'|'retirada'; pagamento_estado?:string|null; loja: string; telefone?: string | null; caminho_logo?: string | null; observacoes?: string | null; nota?: number | null; comentario?: string | null; itens: Item[] };
type Catalogo = { loja: { id_loja: number; nome:string; ativo: boolean; pedidos_agendados: boolean }; produtos: { id_produto: number; nome: string; preco_base: string; caminho_imagem?:string|null }[]; grupos: { id_grupo: number; minimo_escolhas: number; maximo_escolhas: number }[]; adicionais: { id_adicional: number; id_grupo: number; nome: string; acrescimo_preco: string; tipo: string; numero_maximo: number | null }[]; vinculos: { id_produto: number; id_grupo: number }[] };
type Props = { logged: boolean; usuario?: { nome: string; foto?: string | null }; onLogin: () => void; onCatalogo: () => void; onAjuda: () => void; onRepetir: (itens: ItemSacola[]) => void };
type Filtro = 'todos' | 'andamento' | 'concluido' | 'cancelado';
type Modal = { tipo: 'detalhes' | 'ajuda'; id: number | null };
const etapas = ['pendente', 'confirmado', 'preparando', 'pronto', 'concluido'];
const nomes: Record<string, string> = { pendente: 'Aguardando confirmação', confirmado: 'Confirmado', preparando: 'Em preparo', pronto: 'Pronto para retirada', concluido: 'Concluído', cancelado: 'Cancelado' };
const etapaCurta = ['Recebido', 'Confirmado', 'Em preparo', 'Pronto', 'Retirado'];
const descricoes: Record<string, string> = { pendente: 'A loja recebeu seu pedido e ainda precisa confirmá-lo.', confirmado: 'Seu pedido foi confirmado pela loja.', preparando: 'A cozinha está preparando os seus itens.', pronto: 'Seu pedido está pronto. Você já pode ir ao balcão para retirar.', concluido: 'Este pedido foi concluído.', cancelado: 'Este pedido foi cancelado.' };
const pagamentos: Record<string, string> = { pix: 'Pix', credito: 'Cartão de crédito', debito: 'Cartão de débito', dinheiro: 'Dinheiro', outro: 'Outro método' };
const icones: Record<string, string> = {
 pedido: 'M5 3h14v18l-3-2-4 2-4-2-3 2z M8 8h8 M8 12h8 M8 16h5',
 relogio: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20 M12 6v6l4 2',
 check: 'M5 12l4 4L19 6', loja: 'M3 9l2-6h14l2 6v3H3z M5 12v9h14v-9 M9 21v-6h6v6',
 ajuda: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20 M9 9a3 3 0 1 1 4 3c-1 1-1 2-1 3 M12 18h.01',
 mensagem: 'M3 4h18v13H9l-6 4V4z M7 8h10 M7 12h7',
 whatsapp: 'M20.5 11.7a8.5 8.5 0 0 1-12.7 7.4L3 20.5l1.4-4.7A8.5 8.5 0 1 1 20.5 11.7z M8 7.5c-2 1.5.5 6.5 4 8 2.5 1 4-.5 4-1.5l-3-1.5-1 1c-1.5-.7-2.5-1.7-3-3l1-1-1.5-2.5z',
 repetir: 'M3 11a9 9 0 1 1 3 7 M3 4v7h7', busca: 'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14 M15 15l6 6',
 cartao: 'M3 5h18v14H3z M3 10h18 M6 15h5', sacola: 'M4 8h16l1 13H3L4 8z M9 9V6a3 3 0 0 1 6 0v3',
 seta: 'M9 5l7 7-7 7', copiar: 'M8 8h13v13H8z M16 8V3H3v13h5', x: 'M6 6l12 12 M18 6 6 18',
 user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M4 21v-2a8 8 0 0 1 16 0v2',
 local: 'M12 22S4 14 4 10a8 8 0 0 1 16 0c0 4-8 12-8 12z M12 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6'
};
function Icon({ nome }: { nome: string }) { return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d={icones[nome] || icones.pedido} /></svg>; }
const imgs = import.meta.glob<string>('../img/**/*.{png,jpg,jpeg,webp,svg}', { eager: true, query: '?url', import: 'default' });
function Foto({ caminho, nome, icone = 'sacola', classe = '' }: { caminho?: string | null; nome: string; icone?: string; classe?: string }) {
 const [falhou, setFalhou] = useState(false);
 useEffect(() => setFalhou(false), [caminho]);
 const r = caminho?.replace(/^\/+/, '').replace(/^(?:src\/)?img\//, '');
 const url = r ? imgs[`../img/${r}`] || (/^https:\/\//.test(caminho || '') || caminho?.startsWith('/api/imagens-loja/') ? caminho : null) : null;
 return <span className={`pp-foto ${classe}`}>{url && !falhou ? <img src={url} alt={nome} onError={() => setFalhou(true)} referrerPolicy="no-referrer" /> : <Icon nome={icone} />}</span>;
}
const igual = (a: unknown, b: unknown) => String(a) === String(b);
const data = (s: string) => { const d = new Date(s); return Number.isNaN(d.getTime()) ? 'Data indisponível' : d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }); };
const normalizar = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const pagamento = (p: Pedido) => `${pagamentos[p.preferencia_pagamento || ''] || 'Não informado'}${p.pagamento_momento==='online'?' · Online':p.pagamento_momento==='retirada'?' · Na retirada':''}${p.pagamento_estado==='aprovado'?' · Pago':p.pagamento_estado==='pendente'?' · Pendente':''}`;
const aguardaPagamento=(p:Pedido)=>p.pagamento_momento==='online'&&p.pagamento_estado==='pendente'&&p.situacao==='pendente';
const finalizado = (p: Pedido) => ['concluido', 'cancelado'].includes(p.situacao);
const temas = [
 { id: 'status', icon: 'relogio', nome: 'Acompanhar ou retirar', desc: 'Situação, horário e retirada no balcão.', orientacao: 'Consulte a situação atual do pedido. Se houver atraso ou dúvida sobre a retirada, confirme diretamente com a loja.' },
 { id: 'itens', icon: 'sacola', nome: 'Problema com os itens', desc: 'Item faltando, incorreto ou qualidade.', orientacao: 'Informe à loja quais itens precisam de correção. Se possível, guarde o comprovante e fotos dos produtos para apresentar no atendimento.' },
 { id: 'cancelar', icon: 'x', nome: 'Alterar ou cancelar', desc: 'Solicitar mudanças no pedido.', orientacao: 'A possibilidade de alteração ou cancelamento depende da situação do pedido. Entre em contato com a loja antes de realizar outro pedido.' },
 { id: 'pagamento', icon: 'cartao', nome: 'Cobrança e reembolso', desc: 'Pagamento, cobrança ou devolução.', orientacao: 'Informe a forma de pagamento e descreva o problema. A loja deve confirmar o pagamento e orientar sobre eventual reembolso. Não envie senhas ou dados completos do cartão.' },
 { id: 'outro', icon: 'mensagem', nome: 'Outra dúvida', desc: 'Falar diretamente com o estabelecimento.', orientacao: 'Descreva sua dúvida e inclua o número do pedido para facilitar o atendimento.' }
];
function whatsapp(p: Pedido, assunto: string) {
 const d = (p.telefone || '').replace(/\D/g, '');
 const n = d.length === 10 || d.length === 11 ? `55${d}` : d;
 if (!/^55[1-9]\d{9,10}$/.test(n)) return null;
 const msg = `Olá! Preciso de ajuda com o pedido #${p.numero_pedido}. Assunto: ${assunto}.`;
 return `https://wa.me/${n}?text=${encodeURIComponent(msg)}`;
}

export default function Pedidos({ logged, usuario, onLogin, onCatalogo, onAjuda, onRepetir }: Props) {
 const [lista, setLista] = useState<Pedido[]>([]);
 const [filtro, setFiltro] = useState<Filtro>('todos');
 const [periodo, setPeriodo] = useState('todos');
 const [busca, setBusca] = useState('');
 const [erro, setErro] = useState('');
 const [carregando, setCarregando] = useState(true);
 const [tentativa, setTentativa] = useState(0);
 const [ocupado, setOcupado] = useState<number | null>(null);
 const [modal, setModal] = useState<Modal | null>(null);
 const [tema, setTema] = useState('status');
 const [aviso, setAviso] = useState<{ texto: string; erro: boolean } | null>(null);
 const [copiado, setCopiado] = useState('');
 const [limite, setLimite] = useState(6);
 const [atualizacao, setAtualizacao] = useState<number | null>(null);
 const modalRef = useRef<HTMLElement>(null);
 const repetindo = useRef(false);
 useEffect(() => {
  if (!logged) { setLista([]); setModal(null); setCarregando(false); return; }
  let vivo = true;
  let consultando = false;
  const c = new AbortController();
  const carregar = async () => {
   if (consultando) return;
   consultando = true;
   try { const p = await requisicao<Pedido[]>('/cliente/pedidos', { signal: c.signal }); if (vivo) { setLista(p); setErro(''); setAtualizacao(Date.now()); } }
   catch { if (vivo) setErro('Não foi possível atualizar os pedidos. Confira a conexão e tente novamente.'); }
   finally { consultando = false; if (vivo) setCarregando(false); }
  };
  void carregar();
  const t = window.setInterval(carregar, 15000);
  return () => { vivo = false; c.abort(); clearInterval(t); };
 }, [logged, tentativa]);
 const modalAberto = !!modal;
 useEffect(() => {
  if (!modalAberto) return;
  const anterior = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const overflow = document.body.style.overflow;
  document.body.style.overflow = 'hidden';
  modalRef.current?.focus();
  const teclado = (e: KeyboardEvent) => {
   if (e.key === 'Escape') setModal(null);
   if (e.key === 'Tab') {
    const els = Array.from(modalRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],select,input:not(:disabled),[tabindex="0"]') || []);
    const primeiro = els[0], ultimo = els[els.length - 1];
    if (!primeiro) { e.preventDefault(); return; }
    if (e.shiftKey && (document.activeElement === primeiro || document.activeElement === modalRef.current)) { e.preventDefault(); ultimo.focus(); }
    else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primeiro.focus(); }
   }
  };
  window.addEventListener('keydown', teclado);
  return () => { document.body.style.overflow = overflow; window.removeEventListener('keydown', teclado); if (anterior?.isConnected) anterior.focus(); };
 }, [modalAberto]);
 useEffect(() => { setLimite(6); }, [filtro, periodo, busca]);
 const ativos = lista.filter(p => !finalizado(p));
 const historico = lista.filter(finalizado);
 const concluidos = lista.filter(p => p.situacao === 'concluido');
 const cancelados = lista.filter(p => p.situacao === 'cancelado');
 const corresponde = (p: Pedido) => {
  const texto = normalizar([p.numero_pedido, p.loja, ...p.itens.map(i => i.nome_produto)].join(' '));
  return texto.includes(normalizar(busca.trim())) && (filtro === 'todos' || (filtro === 'andamento' ? !finalizado(p) : p.situacao === filtro));
 };
 const ativosVisiveis = ativos.filter(corresponde);
 const historicoVisivel = historico.filter(p => corresponde(p) && (periodo === 'todos' || Date.now() - new Date(p.criado_em).getTime() <= Number(periodo) * 86400000));
 const selecionado = lista.find(p => igual(p.id_pedido, modal?.id));
 const temaAtual = temas.find(t => t.id === tema) || temas[0];
 const abrirAjuda = (p?: Pedido) => { setTema('status'); setCopiado(''); setModal({ tipo: 'ajuda', id: p?.id_pedido ?? ativos[0]?.id_pedido ?? lista[0]?.id_pedido ?? null }); };
 async function pagar(p:Pedido){if(repetindo.current)return;repetindo.current=true;setOcupado(p.id_pedido);setAviso(null);try{const r=await requisicao<{estado:string;url:string|null}>(`/cliente/pedidos/${p.id_pedido}/pagamento`,{method:'POST'});if(r.url){window.location.assign(r.url);return;}setTentativa(n=>n+1);}catch(e){setAviso({texto:e instanceof Error?e.message:'Não foi possível abrir o pagamento.',erro:true});}finally{setOcupado(null);repetindo.current=false;}}
 const abrirDetalhes = (p: Pedido) => { setCopiado(''); setModal({ tipo: 'detalhes', id: p.id_pedido }); };
 async function copiar(p: Pedido) {
  try { await navigator.clipboard.writeText(p.numero_pedido); setCopiado('Número copiado.'); }
  catch { setCopiado(`Não foi possível copiar. Número: ${p.numero_pedido}`); }
 }
 async function repetir(p: Pedido) {
  if (repetindo.current) return;
  repetindo.current = true; setOcupado(p.id_pedido); setAviso(null);
  try {
   const c = await requisicao<Catalogo>(`/cliente/catalogo?loja=${p.id_loja}`);
   if (!igual(c.loja.id_loja, p.id_loja)) throw Error('Este pedido pertence a outra loja.');
   if (!c.loja.ativo && !c.loja.pedidos_agendados) throw Error('A loja está fechada.');
   const novos = p.itens.map(i => {
    const pr = c.produtos.find(x => igual(x.id_produto, i.id_produto));
    if (!pr) throw Error(`${i.nome_produto} não está disponível.`);
    if (!Number.isInteger(Number(i.quantidade)) || Number(i.quantidade) < 1) throw Error('Quantidade inválida no pedido anterior.');
    const grupos = c.grupos.filter(g => c.vinculos.some(v => igual(v.id_produto, pr.id_produto) && igual(v.id_grupo, g.id_grupo)));
    const extras = i.extras.map(a => {
     const atual = c.adicionais.find(x => igual(x.id_adicional, a.id_adicional) && grupos.some(g => igual(g.id_grupo, x.id_grupo)));
     const q = Number(a.quantidade);
     if (!atual || !Number.isInteger(q) || q < 1 || q > (atual.tipo === 'multiplo' ? Number(atual.numero_maximo) : 1)) throw Error(`O adicional ${a.nome_adicional} mudou ou está indisponível.`);
     return { ...atual, quantidade: q };
    });
    for (const g of grupos) {
     const n = extras.filter(a => igual(a.id_grupo, g.id_grupo)).reduce((s, a) => s + a.quantidade, 0);
     if (n < g.minimo_escolhas || n > g.maximo_escolhas) throw Error(`As opções de ${pr.nome} mudaram. Selecione novamente no cardápio.`);
    }
    return { chave:crypto.randomUUID(),id_loja:Number(p.id_loja),loja:p.loja,imagem:pr.caminho_imagem,observacoes:(i.observacoes||'').slice(0,300),adicionais:extras.map(a=>({id_adicional:Number(a.id_adicional),quantidade:a.quantidade})),id: Number(pr.id_produto), nome: pr.nome, quantidade: Number(i.quantidade), unitario: Number(pr.preco_base) + extras.reduce((s, a) => s + Number(a.acrescimo_preco) * a.quantidade, 0), extras: extras.map(a => `${a.quantidade}× ${a.nome}`) };
   });
   if (!novos.length) throw Error('Pedido sem itens.');
   onRepetir(novos); setModal(null);
   setAviso({ texto: 'Itens adicionados à sacola com os preços atuais.', erro: false });
  } catch (e) { setAviso({ texto: e instanceof Error ? e.message : 'Não foi possível repetir o pedido.', erro: true }); }
  finally { setOcupado(null); repetindo.current = false; }
 }
 const itens = (p: Pedido) => <div className="pp-itens">{p.itens.map(i => <div key={i.id_item_pedido} className="pp-item"><Foto caminho={i.caminho_imagem} nome={i.nome_produto} /><div className="pp-item-info"><b><span className="pp-quantidade">{i.quantidade}×</span> {i.nome_produto}</b>{i.extras.map((a, j) => <small key={j}>+ {a.quantidade}× {a.nome_adicional}</small>)}{i.observacoes && <small className="pp-observacao">Obs.: {i.observacoes}</small>}</div><strong>{moeda(Number(i.total_item))}</strong></div>)}</div>;
 const progresso = (p: Pedido) => {
  if(aguardaPagamento(p))return <div className="pp-tracking"><b>Aguardando pagamento online</b><p>A loja receberá o pedido após a confirmação do pagamento.</p><button disabled={ocupado!==null} onClick={()=>void pagar(p)}>Continuar pagamento</button></div>;
  const indice = etapas.indexOf(p.situacao);
  if (indice < 0) return null;
  return <div className="pp-tracking"><div className="pp-progress-head"><span><Icon nome="relogio" /> <b>Acompanhamento do pedido</b></span><small>Etapa {indice + 1} de {etapas.length}</small></div><p className="pp-tracking-desc">{descricoes[p.situacao]}</p><div className="pp-progresso">{etapas.map((e, i) => <div key={e} className={i === indice ? 'feito atual' : i < indice ? 'feito' : ''} aria-current={i === indice ? 'step' : undefined}><span>{i < indice ? <Icon nome="check" /> : i + 1}</span><small>{etapaCurta[i]}</small></div>)}</div></div>;
 };
 const card = (p: Pedido, ativo: boolean) => <article className={`pp-card pp-order-card ${ativo ? 'pp-ativo' : ''} ${p.situacao === 'pronto' ? 'pp-ready' : ''}`} key={p.id_pedido}>
  <header><div className="pp-loja"><Foto caminho={p.caminho_logo} nome={p.loja} icone="loja" /><div><h3>{p.loja}</h3><p><span className="pp-numero">#{p.numero_pedido}</span> <span>·</span> {data(p.criado_em)}</p></div></div><span className={`pp-status pp-status-${p.situacao}`}>{aguardaPagamento(p)?'Aguardando pagamento':nomes[p.situacao] || 'Situação indisponível'}</span></header>
  {ativo && progresso(p)}
  {p.agendado_para && <div className="pp-agendamento"><Icon nome="relogio" /><span>Retirada agendada <b>{data(p.agendado_para)}</b></span></div>}
  <div className="pp-item-heading"><h4 className="pp-item-title">Itens do pedido</h4><small>{p.itens.reduce((s, i) => s + Number(i.quantidade), 0)} unidades</small></div>
  {itens(p)}
  {p.nota != null && <div className="pp-nota"><span aria-label={`${p.nota} de 5 estrelas`}>{'★'.repeat(Math.min(5, Math.max(0, Number(p.nota))))}</span><div><b>Sua avaliação</b>{p.comentario && <p>{p.comentario}</p>}</div></div>}
  <footer><div className="pp-total"><small>Total do pedido</small><strong>{moeda(Number(p.total))}</strong><span><Icon nome="cartao" /> {pagamento(p)}</span></div><div className="pp-card-actions"><button className="pp-sec" onClick={() => abrirAjuda(p)}><Icon nome="ajuda" /> Ajuda</button><button className="pp-sec" onClick={() => abrirDetalhes(p)}><Icon nome="pedido" /> Detalhes</button>{!ativo && <button disabled={ocupado !== null} onClick={() => void repetir(p)}><Icon nome="repetir" /> {igual(ocupado, p.id_pedido) ? 'Adicionando...' : 'Pedir novamente'}</button>}</div></footer>
 </article>;
 const filtros: { id: Filtro; label: string; qtd: number }[] = [{ id: 'todos', label: 'Todos', qtd: lista.length }, { id: 'andamento', label: 'Em andamento', qtd: ativos.length }, { id: 'concluido', label: 'Concluídos', qtd: concluidos.length }, { id: 'cancelado', label: 'Cancelados', qtd: cancelados.length }];
 if (!logged) return <main className="pp-page pp-v3"><section className="pp-empty pp-login"><span className="pp-tile-icon"><Icon nome="user" /></span><h1>Meus pedidos</h1><p>Entre na sua conta para acompanhar seus pedidos e consultar seu histórico.</p><button onClick={onLogin}>Entrar na minha conta</button></section></main>;
 return <main className="pp-page pp-v3">
  <section className="pp-top"><div className="pp-identidade"><Foto caminho={usuario?.foto} nome={usuario?.nome || 'Cliente'} icone="user" classe="pp-avatar" /><div><small className="pp-kicker">MINHA CONTA / PEDIDOS</small><h1>Meus pedidos</h1><p>Acompanhe suas compras e peça seus favoritos novamente.</p></div></div><button className="pp-top-help" onClick={onAjuda}><Icon nome="ajuda" /> Preciso de ajuda</button></section>
  <section className="pp-stats" aria-label="Resumo dos pedidos">{[{ n: 'Pedidos registrados', v: lista.length, i: 'pedido', cor: 'total' }, { n: 'Em andamento', v: ativos.length, i: 'relogio', cor: 'active' }, { n: 'Concluídos', v: concluidos.length, i: 'check', cor: 'done' }, { n: 'Prontos para retirada', v: ativos.filter(p => p.situacao === 'pronto').length, i: 'sacola', cor: 'ready' }].map(s => <div className={`pp-stat pp-stat-${s.cor}`} key={s.n}><span className="pp-tile-icon"><Icon nome={s.i} /></span><div><small>{s.n}</small><strong>{carregando || (erro && !atualizacao) ? '—' : s.v}</strong></div></div>)}</section>
  <section className="pp-toolbar"><nav aria-label="Filtrar pedidos">{filtros.map(f => <button key={f.id} aria-pressed={filtro === f.id} className={filtro === f.id ? 'selecionado' : ''} onClick={() => setFiltro(f.id)}>{f.label} <span>{f.qtd}</span></button>)}</nav><div className="pp-search"><Icon nome="busca" /><input aria-label="Buscar pedidos" placeholder="Buscar número ou produto..." value={busca} onChange={e => setBusca(e.target.value)} /></div></section>
  {aviso && <div className={`pp-feedback ${aviso.erro ? 'pp-feedback-error' : ''}`} role={aviso.erro ? 'alert' : 'status'}><span>{aviso.texto}</span><button aria-label="Dispensar aviso" onClick={() => setAviso(null)}><Icon nome="x" /></button></div>}
  {erro && <div className="pp-feedback pp-feedback-error" role="alert"><span>{erro}</span><button onClick={() => setTentativa(t => t + 1)}>Tentar novamente</button></div>}
  <div className="pp-layout"><div className="pp-main">
   {carregando ? <div className="pp-empty" role="status">Carregando seus pedidos...</div> : <>
    {(filtro === 'todos' || filtro === 'andamento') && <><div className="pp-section-head"><h2>Pedidos em andamento <span>{ativosVisiveis.length}</span></h2><small>{atualizacao ? `Atualizado às ${new Date(atualizacao).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : 'Atualização automática'}</small></div>{ativosVisiveis.map(p => card(p, true))}{!ativosVisiveis.length && <div className="pp-empty pp-empty-small"><Icon nome="relogio" /><p>{erro && !atualizacao ? 'Não foi possível consultar os pedidos.' : 'Nenhum pedido em andamento encontrado.'}</p></div>}</>}
    {filtro !== 'andamento' && <><div className="pp-historico"><div><h2>Histórico de pedidos <span>{historicoVisivel.length}</span></h2><p>Reveja suas compras e adicione os itens à sacola.</p></div><select aria-label="Período do histórico" value={periodo} onChange={e => setPeriodo(e.target.value)}><option value="todos">Todo o período</option><option value="7">Últimos 7 dias</option><option value="30">Últimos 30 dias</option><option value="90">Últimos 90 dias</option></select></div>{historicoVisivel.slice(0, limite).map(p => card(p, false))}{historicoVisivel.length > limite && <button className="pp-load pp-sec" onClick={() => setLimite(l => l + 6)}>Carregar mais pedidos ({historicoVisivel.length - limite} restantes)</button>}{!historicoVisivel.length && <div className="pp-empty"><span className="pp-tile-icon"><Icon nome="pedido" /></span><h3>{erro && !atualizacao ? 'Histórico indisponível' : 'Nenhum pedido encontrado'}</h3><p>Altere os filtros ou explore o cardápio da loja.</p><button onClick={onCatalogo}>Explorar cardápio</button></div>}</>}
   </>}
  </div><aside className="pp-side"><section className="pp-side-help"><span className="pp-tile-icon"><Icon nome="mensagem" /></span><small className="pp-kicker">ATENDIMENTO AO CLIENTE</small><h2>Como podemos ajudar?</h2><p>Escolha um pedido e encontre orientações ou fale diretamente com a loja.</p><button onClick={onAjuda}><Icon nome="ajuda" /> Ajuda com um pedido <Icon nome="seta" /></button></section><section className="pp-card pp-side-info"><span className="pp-tile-icon"><Icon nome="local" /></span><h3>Retirada no balcão</h3><p>Aguarde a confirmação de que seu pedido está pronto para retirada.</p><div className="pp-side-line"><Icon nome="check" /><span>Confira o número do pedido ao chegar.</span></div><div className="pp-side-line"><Icon nome="relogio" /><span>Se estiver agendado, confira o horário.</span></div></section><section className="pp-card pp-side-info"><span className="pp-tile-icon"><Icon nome="repetir" /></span><h3>Peça novamente</h3><p>Repita os itens e adicionais de uma compra anterior. Os valores são recalculados pelo cardápio atual.</p><button className="pp-sec" onClick={() => { setFiltro('concluido'); setBusca(''); setPeriodo('todos'); }}>Ver pedidos concluídos <Icon nome="seta" /></button></section></aside></div>
  {modal && <div className="pp-overlay" onMouseDown={e => { if (e.target === e.currentTarget) setModal(null); }}><section ref={modalRef} tabIndex={-1} className={`pp-modal ${modal.tipo === 'ajuda' ? 'pp-help-modal' : ''}`} role="dialog" aria-modal="true" aria-labelledby="pp-dialog-title"><header><span className="pp-tile-icon"><Icon nome={modal.tipo === 'ajuda' ? 'ajuda' : 'pedido'} /></span><div><small>MINHA CONTA / {modal.tipo === 'ajuda' ? 'ATENDIMENTO' : 'HISTÓRICO'}</small><h2 id="pp-dialog-title">{modal.tipo === 'ajuda' ? 'Ajuda com seu pedido' : `Pedido #${selecionado?.numero_pedido || ''}`}</h2></div><button className="pp-close" aria-label="Fechar" onClick={() => setModal(null)}><Icon nome="x" /></button></header>
  <div className="pp-modal-body">
   {modal.tipo === 'ajuda' ? <><label className="pp-field-label">Qual pedido precisa de atendimento?<select value={String(modal.id ?? '')} onChange={e => { const p = lista.find(x => igual(x.id_pedido, e.target.value)); setModal({ tipo: 'ajuda', id: p?.id_pedido ?? null }); setCopiado(''); }}><option value="">Selecione um pedido</option>{lista.map(p => <option key={p.id_pedido} value={p.id_pedido}>#{p.numero_pedido} · {p.loja} · {data(p.criado_em)}</option>)}</select></label>{selecionado && <div className="pp-help-order"><Foto caminho={selecionado.caminho_logo} nome={selecionado.loja} icone="loja" /><div><b>{selecionado.loja}</b><p>#{selecionado.numero_pedido} · {nomes[selecionado.situacao] || 'Situação indisponível'}</p></div><button className="pp-sec" onClick={() => void copiar(selecionado)}><Icon nome="copiar" /> Copiar nº</button></div>}<h3>Qual é o motivo do contato?</h3><div className="pp-help-topics">{temas.map(t => <button key={t.id} aria-pressed={tema === t.id} className={tema === t.id ? 'escolhido' : ''} onClick={() => setTema(t.id)}><span className="pp-tile-icon"><Icon nome={t.icon} /></span><span><b>{t.nome}</b><small>{t.desc}</small></span>{tema === t.id && <Icon nome="check" />}</button>)}</div><section className="pp-help-guidance"><h3>{temaAtual.nome}</h3><p>{temaAtual.orientacao}</p>{selecionado && tema === 'status' && <p><b>Situação atual:</b> {descricoes[selecionado.situacao] || 'Consulte a loja.'}{selecionado.agendado_para ? ` Retirada agendada: ${data(selecionado.agendado_para)}.` : ''}</p>}</section>{!selecionado ? <p className="pp-contact-note">Selecione um pedido para consultar o contato do estabelecimento.</p> : !whatsapp(selecionado, temaAtual.nome) ? <p className="pp-contact-note">A loja não informou um número de WhatsApp válido. Não há contato direto disponível para este pedido.</p> : <p className="pp-contact-note">O botão abaixo abre o WhatsApp da loja com o número do pedido e o assunto selecionado. Você poderá completar a mensagem antes de enviá-la.</p>}</> : selecionado ? <><div className="pp-help-order"><Foto caminho={selecionado.caminho_logo} nome={selecionado.loja} icone="loja"/><div><b>{selecionado.loja}</b><p>{data(selecionado.criado_em)} · Retirada no balcão</p></div><span className={`pp-status pp-status-${selecionado.situacao}`}>{aguardaPagamento(selecionado)?'Aguardando pagamento':nomes[selecionado.situacao]}</span></div>{!finalizado(selecionado) && progresso(selecionado)}<h3>Itens do pedido</h3>{itens(selecionado)}<div className="pp-detail-lines"><div><span>Forma de pagamento informada</span><b>{pagamento(selecionado)}</b></div>{selecionado.agendado_para && <div><span>Agendado para</span><b>{data(selecionado.agendado_para)}</b></div>}{selecionado.observacoes && <div><span>Observações do pedido</span><b>{selecionado.observacoes}</b></div>}<div><span>Total</span><strong>{moeda(Number(selecionado.total))}</strong></div></div></> : <p>Pedido indisponível.</p>}
   {copiado && <p role="status" className="pp-contact-note">{copiado}</p>}{aviso?.erro && modal.tipo === 'detalhes' && <div role="alert" className="pp-feedback pp-feedback-error">{aviso.texto}</div>}
  </div><footer><button className="pp-sec" onClick={() => setModal(null)}>Fechar</button>{modal.tipo === 'ajuda' ? selecionado && whatsapp(selecionado, temaAtual.nome) && <a className="pp-whatsapp" href={whatsapp(selecionado, temaAtual.nome)!} target="_blank" rel="noopener noreferrer"><Icon nome="whatsapp" /> Falar com a loja</a> : selecionado && <><button className="pp-sec" onClick={() => abrirAjuda(selecionado)}><Icon nome="ajuda" /> Ajuda</button>{finalizado(selecionado) && <button disabled={ocupado !== null} onClick={() => void repetir(selecionado)}><Icon nome="repetir" /> {ocupado !== null ? 'Adicionando...' : 'Pedir novamente'}</button>}</>}</footer></section></div>}
 </main>;
}
