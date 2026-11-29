import {
  Router,
  type Request,
  type Response,
  type NextFunction
} from 'express';
import {
  randomBytes,
  createHash,
  scrypt as scryptCallback,
  timingSafeEqual
} from 'node:crypto';
import { promisify } from 'node:util';
import type { RowDataPacket, ResultSetHeader } from 'mysql2';
import { banco } from '../config/database.js';
const scrypt = promisify(scryptCallback);
export const api = Router();
/* CONFIGURAÇÕES DE SESSÃO */
const COOKIE = 'pm_sessao';
const DURACAO = 7 * 24 * 60 * 60 * 1000;
const PRODUCAO = process.env.NODE_ENV === 'production';
/* LIMITAÇÃO DE TENTATIVAS */
const LIMITE_TENTATIVAS = 15;
const JANELA_TENTATIVAS = 15 * 60 * 1000;
const tentativas = new Map<string, {
  quantidade: number;
  ate: number;
}>();
/* TIPAGENS */
interface Usuario extends RowDataPacket {
  id_usu: number;
  nome: string;
  email: string;
  senha_hash: string | null;
}
interface Sessao extends RowDataPacket {
  id_usu: number;
  nome: string;
  email: string;
}
interface ContagemCatalogo extends RowDataPacket {
  produtos: number;
  disponiveis: number;
  indisponiveis: number;
}
interface ContagemCategorias extends RowDataPacket {
  total: number;
}
/* VALIDAÇÕES */
function texto(valor: unknown, maximo: number): string {
  if (typeof valor !== 'string') return '';
  const resultado = valor.trim();
  return resultado.length <= maximo ? resultado : '';
}
function emailValido(email: string): boolean {
  return (
    email.length <= 190 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  );
}
/* TRATAMENTO DE ERROS ASSÍNCRONOS */
function asyncRoute(
  funcao: (req: Request, res: Response) => Promise<void>
) {
  return (
    req: Request,
    res: Response,
    next: NextFunction
  ): void => {
    Promise.resolve(funcao(req, res)).catch(next);
  };
}
/* SEGURANÇA DOS TOKENS */
function hashToken(token: string): string {
  return createHash('sha256')
    .update(token)
    .digest('hex');
}
function criarCookie(token: string, duracao: number): string {
  const atributos = [
    `${COOKIE}=${token}`,
    'Path=/api',
    'HttpOnly',
    'SameSite=Strict',
    `Max-Age=${Math.floor(duracao / 1000)}`
  ];
  if (PRODUCAO) {
    atributos.push('Secure');
  }
  return atributos.join('; ');
}
function tokenDaRequisicao(req: Request): string {
  const cookies = req.headers.cookie?.split(';') ?? [];
  const sessao = cookies.find(valor =>
    valor.trim().startsWith(`${COOKIE}=`)
  );
  return sessao
    ? sessao.trim().slice(COOKIE.length + 1)
    : '';
}
/* SEGURANÇA DAS SENHAS */
async function gerarSenhaHash(senha: string): Promise<string> {
  const sal = randomBytes(16).toString('hex');
  const hash = await scrypt(senha, sal, 64) as Buffer;
  return `scrypt:${sal}:${hash.toString('hex')}`;
}
async function verificarSenha(
  senha: string,
  armazenada: string
): Promise<boolean> {
  const partes = armazenada.split(':');
  if (partes.length !== 3) return false;
  const [algoritmo, sal, hash] = partes;
  if (
    algoritmo !== 'scrypt' ||
    !/^[a-f0-9]{32}$/.test(sal) ||
    !/^[a-f0-9]{128}$/.test(hash)
  ) {
    return false;
  }
  const calculado = await scrypt(senha, sal, 64) as Buffer;
  const esperado = Buffer.from(hash, 'hex');
  return timingSafeEqual(calculado, esperado);
}
/* GERENCIAMENTO DE SESSÕES */
async function iniciarSessao(
  res: Response,
  usuarioId: number
): Promise<void> {
  const token = randomBytes(32).toString('hex');
  await banco.execute(
    `INSERT INTO sessoes_usuarios (
        id_usu,
        token_hash,
        expira_em
     )
     VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 7 DAY))`,
    [usuarioId, hashToken(token)]
  );
  res.setHeader(
    'Set-Cookie',
    criarCookie(token, DURACAO)
  );
}
async function usuarioAtual(
  req: Request
): Promise<Sessao | null> {
  const token = tokenDaRequisicao(req);
  if (!/^[a-f0-9]{64}$/.test(token)) {
    return null;
  }
  const [usuarios] = await banco.execute<Sessao[]>(
    `SELECT
        u.id_usu,
        u.nome,
        u.email
     FROM sessoes_usuarios AS s
     INNER JOIN usuarios AS u
        ON u.id_usu = s.id_usu
     WHERE s.token_hash = ?
       AND s.expira_em > NOW()
       AND u.ativo = TRUE
     LIMIT 1`,
    [hashToken(token)]
  );
  return usuarios[0] ?? null;
}
async function exigirUsuario(
  req: Request,
  res: Response
): Promise<Sessao | null> {
  const usuario = await usuarioAtual(req);
  if (!usuario) {
    res.status(401).json({
      erro: 'Autenticação necessária'
    });
    return null;
  }
  return usuario;
}
/* LIMITAÇÃO DE REQUISIÇÕES */
function limitar(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const chave = req.ip ?? 'desconhecido';
  const agora = Date.now();
  const registro = tentativas.get(chave);
  if (!registro || agora >= registro.ate) {
    tentativas.set(chave, {
      quantidade: 1,
      ate: agora + JANELA_TENTATIVAS
    });
    next();
    return;
  }
  if (registro.quantidade >= LIMITE_TENTATIVAS) {
    res.setHeader(
      'Retry-After',
      String(Math.ceil((registro.ate - agora) / 1000))
    );
    res.status(429).json({
      erro: 'Muitas tentativas. Tente novamente mais tarde.'
    });
    return;
  }
  registro.quantidade++;
  next();
}
/* PROTEÇÃO CONTRA OUTRAS ORIGENS */
const origensPermitidas = new Set([
  'http://127.0.0.1:5174',
  'http://localhost:5174'
]);
api.use((req, res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    next();
    return;
  }
  const origem = req.headers.origin;
  const host = req.headers.host;
  if (origem) {
    try {
      const url = new URL(origem);
      const mesmaOrigem =
        url.host === host &&
        (
          url.protocol === 'http:' ||
          url.protocol === 'https:'
        );
      const frontendLocalPermitido =
        !PRODUCAO &&
        origensPermitidas.has(url.origin) &&
        (
          host === '127.0.0.1:5173' ||
          host === 'localhost:5173'
        );
      if (mesmaOrigem || frontendLocalPermitido) {
        next();
        return;
      }
    } catch {
      // Origem inválida
    }
    res.status(403).json({
      erro: 'Origem não permitida'
    });
    return;
  }
  if (req.headers['sec-fetch-site'] === 'cross-site') {
    res.status(403).json({
      erro: 'Origem não permitida'
    });
    return;
  }
  next();
});
/* ==================================================*
*   CADASTRO DE USUÁRIO*
================================================== */
api.post('/cadastro', limitar, asyncRoute(async (req, res) => {
  const nome = texto(req.body?.nome, 120);
  const email = texto(
    req.body?.email,
    190
  ).toLowerCase();
  const senha = req.body?.senha;
  if (
    !nome ||
    !emailValido(email) ||
    typeof senha !== 'string' ||
    senha.length < 8 ||
    senha.length > 128
  ) {
    res.status(400).json({
      erro: 'Dados de cadastro inválidos'
    });
    return;
  }
  const hash = await gerarSenhaHash(senha);
  try {
    const [resultado] = await banco.execute<ResultSetHeader>(
      `INSERT INTO usuarios (
          nome,
          email,
          senha_hash
       )
       VALUES (?, ?, ?)`,
      [nome, email, hash]
    );
    await iniciarSessao(res, resultado.insertId);
    res.status(201).json({
      usuario: {
        id_usu: resultado.insertId,
        nome,
        email
      }
    });
  } catch (erro) {
    if ((erro as { code?: string }).code === 'ER_DUP_ENTRY') {
      res.status(409).json({
        erro: 'E-mail já cadastrado'
      });
      return;
    }
    throw erro;
  }
}));
/* ==================================================*
*   LOGIN*
================================================== */
api.post('/entrar', limitar, asyncRoute(async (req, res) => {
  const email = texto(
    req.body?.email,
    190
  ).toLowerCase();
  const senha = req.body?.senha;
  if (
    !emailValido(email) ||
    typeof senha !== 'string' ||
    !senha ||
    senha.length > 128
  ) {
    res.status(400).json({
      erro: 'Credenciais inválidas'
    });
    return;
  }
  const [usuarios] = await banco.execute<Usuario[]>(
    `SELECT
        id_usu,
        nome,
        email,
        senha_hash
     FROM usuarios
     WHERE email = ?
       AND ativo = TRUE
     LIMIT 1`,
    [email]
  );
  const usuario = usuarios[0];
  if (
    !usuario ||
    !usuario.senha_hash ||
    !(await verificarSenha(senha, usuario.senha_hash))
  ) {
    res.status(401).json({
      erro: 'E-mail ou senha incorretos'
    });
    return;
  }
  await iniciarSessao(res, usuario.id_usu);
  res.json({
    usuario: {
      id_usu: usuario.id_usu,
      nome: usuario.nome,
      email: usuario.email
    }
  });
}));
/* ==================================================*
*   LOGOUT*
================================================== */
const sairDaConta = asyncRoute(async (req, res) => {
  const token = tokenDaRequisicao(req);
  if (/^[a-f0-9]{64}$/.test(token)) {
    await banco.execute(
      `DELETE FROM sessoes_usuarios
       WHERE token_hash = ?`,
      [hashToken(token)]
    );
  }
  res.setHeader(
    'Set-Cookie',
    criarCookie('', 0)
  );
  res.json({
    mensagem: 'Sessão encerrada'
  });
});
api.post('/sair', sairDaConta);
api.post('/auth/sair', sairDaConta);
/* ==================================================*
*   CONSULTA DA SESSÃO*
================================================== */
api.get('/sessao', asyncRoute(async (req, res) => {
  const usuario = await exigirUsuario(req, res);
  if (!usuario) return;
  res.json({
    usuario
  });
}));
/* ==================================================*
*   LISTAGEM PÚBLICA DE ESTABELECIMENTOS*
================================================== */
api.get('/estabelecimentos', asyncRoute(async (_req, res) => {
  const [estabelecimentos] = await banco.execute<RowDataPacket[]>(
    `SELECT
        id_loja,
        nome,
        descricao,
        cidade,
        estado,
        tempo_preparo,
        caminho_logo,
        caminho_capa, ativo
     FROM estabelecimentos
     ORDER BY criado_em DESC`
  );
  res.json(estabelecimentos);
}));
/* ==================================================*
*   MINHA ÁREA*
================================================== */
api.get('/minha-area', asyncRoute(async (req, res) => {
  const usuario = await exigirUsuario(req, res);
  if (!usuario) return;
  const [estabelecimentos] = await banco.execute<RowDataPacket[]>(
    `SELECT
        id_loja,
        nome,
        url,
        descricao,
        cidade,
        estado,
        tempo_preparo,
        tipo_operacao,
        caminho_logo,
        caminho_capa,
        ativo
     FROM estabelecimentos
     WHERE id_usu = ?
     ORDER BY id_loja DESC
     LIMIT 100`,
    [usuario.id_usu]
  );
  res.json({
    usuario: {
      nome: usuario.nome,
      email: usuario.email
    },
    estabelecimentos
  });
}));
/* ==================================================*
*   PAINEL ADMINISTRATIVO*
================================================== */
api.get('/admin/loja', asyncRoute(async (req, res) => {
  const usuario = await exigirUsuario(req, res);
  if (!usuario) return;
  const [lojas] = await banco.execute<RowDataPacket[]>(
    'SELECT * FROM estabelecimentos WHERE id_usu = ? ORDER BY id_loja DESC LIMIT 1', [usuario.id_usu]);
  const loja = lojas[0];
  if (!loja) { res.json({ possui_loja: false, loja: null }); return; }
  const [colunas] = await banco.execute<RowDataPacket[]>(
    `SELECT TABLE_NAME AS tabela, COLUMN_NAME AS coluna FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('produtos','categorias','pedidos','itens_pedido')`);
  const tem = (t: string, ...cs: string[]) => cs.every(c => colunas.some(x => String(x.tabela).toLowerCase() === t && String(x.coluna).toLowerCase() === c));
  const chave = (t: string) => tem(t, 'id_loja') ? 'id_loja' : tem(t, 'estabelecimento_id') ? 'estabelecimento_id' : null;
  const cp = chave('produtos'), cc = chave('categorias'), co = chave('pedidos');
  let catalogo = null;
  if (cp && cc && tem('produtos', 'disponivel')) {
    const [p] = await banco.execute<RowDataPacket[]>(`SELECT COUNT(*) AS produtos, COUNT(CASE WHEN disponivel = TRUE THEN 1 END) AS disponiveis FROM produtos WHERE ${cp} = ?`, [loja.id_loja]);
    const [c] = await banco.execute<RowDataPacket[]>(`SELECT COUNT(*) AS total FROM categorias WHERE ${cc} = ?`, [loja.id_loja]);
    catalogo = { produtos: Number(p[0].produtos), disponiveis: Number(p[0].disponiveis), indisponiveis: Number(p[0].produtos) - Number(p[0].disponiveis), categorias: Number(c[0].total) };
  }
  let indicadores = null;
  let pedidos = null;
  if (co && tem('pedidos', 'id_pedido', 'numero_pedido', 'nome_cliente', 'total', 'situacao', 'criado_em')) {
    const [m] = await banco.execute<RowDataPacket[]>(`SELECT
      COUNT(CASE WHEN criado_em >= CURDATE() AND criado_em < CURDATE() + INTERVAL 1 DAY THEN 1 END) AS hoje,
      COUNT(CASE WHEN situacao = 'preparando' THEN 1 END) AS preparando,
      COUNT(CASE WHEN situacao = 'pronto' THEN 1 END) AS prontos,
      COALESCE(SUM(CASE WHEN situacao = 'concluido' AND criado_em >= CURDATE() AND criado_em < CURDATE() + INTERVAL 1 DAY THEN total END),0) AS faturamento,
      COALESCE(AVG(CASE WHEN situacao = 'concluido' AND criado_em >= CURDATE() AND criado_em < CURDATE() + INTERVAL 1 DAY THEN total END),0) AS ticket
      FROM pedidos WHERE ${co} = ?`, [loja.id_loja]);
    indicadores = { hoje: Number(m[0].hoje), preparando: Number(m[0].preparando), prontos: Number(m[0].prontos), faturamento: Number(m[0].faturamento), ticket: Number(m[0].ticket) };
    const itens = tem('itens_pedido', 'id_pedido', 'quantidade') ? '(SELECT COALESCE(SUM(i.quantidade),0) FROM itens_pedido i WHERE i.id_pedido = p.id_pedido)' : 'NULL';
    const [lista] = await banco.execute<RowDataPacket[]>(`SELECT p.id_pedido AS id,p.numero_pedido,p.nome_cliente,p.total,p.situacao,p.criado_em,${itens} AS itens FROM pedidos p WHERE p.${co} = ? ORDER BY p.criado_em DESC,p.id_pedido DESC`, [loja.id_loja]);
    pedidos = lista;
  }
  res.json({ possui_loja: true, loja: { ...loja, ativo: Boolean(loja.ativo) }, catalogo, indicadores, pedidos });
}));
// Acrescente estas rotas ao mesmo api.ts.
api.patch('/admin/operacao', asyncRoute(async (req, res) => {
  const usuario = await exigirUsuario(req, res); if (!usuario) return;
  if (typeof req.body?.ativo !== 'boolean') { res.status(400).json({ erro: 'Informe ativo como booleano.' }); return; }
  const [lojas] = await banco.execute<RowDataPacket[]>('SELECT id_loja FROM estabelecimentos WHERE id_usu=? ORDER BY id_loja DESC LIMIT 1', [usuario.id_usu]);
  if (!lojas.length) { res.status(403).json({ erro: 'Sem estabelecimento.' }); return; }
  await banco.execute('UPDATE estabelecimentos SET ativo=? WHERE id_loja=? AND id_usu=?', [req.body.ativo, lojas[0].id_loja, usuario.id_usu]);
  res.json({ ativo: req.body.ativo });
}));
api.get('/admin/vendas', asyncRoute(async (req, res) => {
  const usuario = await exigirUsuario(req, res); if (!usuario) return;
  const periodo = req.query.periodo; if (periodo !== 'dia' && periodo !== 'semana' && periodo !== 'mes') { res.status(400).json({ erro: 'Período inválido.' }); return; }
  const [lojas] = await banco.execute<RowDataPacket[]>('SELECT id_loja FROM estabelecimentos WHERE id_usu=? ORDER BY id_loja DESC LIMIT 1', [usuario.id_usu]); if (!lojas.length) { res.sendStatus(403); return; }
  const [cols] = await banco.execute<RowDataPacket[]>("SELECT TABLE_NAME t,COLUMN_NAME c FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('pedidos','itens_pedido')");
  const tem = (t: string, ...cs: string[]) => cs.every(c => cols.some(r => String(r.t).toLowerCase() === t && String(r.c).toLowerCase() === c));
  const chave = tem('pedidos', 'id_loja') ? 'id_loja' : tem('pedidos', 'estabelecimento_id') ? 'estabelecimento_id' : null;
  if (!chave || !tem('pedidos', 'id_pedido', 'situacao', 'criado_em') || !tem('itens_pedido', 'id_pedido', 'nome_produto', 'quantidade', 'total_item')) { res.status(503).json({ erro: 'Banco sem as tabelas ou colunas necessárias: pedidos (id_pedido, situacao, criado_em, id_loja ou estabelecimento_id) e itens_pedido (id_pedido, nome_produto, quantidade).' }); return; }
  const inicio = periodo === 'dia' ? 'CURDATE()' : periodo === 'semana' ? 'DATE_SUB(CURDATE(), INTERVAL WEEKDAY(CURDATE()) DAY)' : 'DATE_SUB(CURDATE(), INTERVAL (DAYOFMONTH(CURDATE())-1) DAY)';
  const grupo = periodo === 'dia' ? 'HOUR(p.criado_em)' : 'DATEDIFF(DATE(p.criado_em), ' + inicio + ')';
  const [cal] = await banco.execute<RowDataPacket[]>(`SELECT DAY(LAST_DAY(CURDATE())) dias`);
  const n = periodo === 'dia' ? 24 : periodo === 'semana' ? 7 : Number(cal[0].dias);
  const rotulos = Array.from({ length: n }, (_, i) => periodo === 'dia' ? `${String(i).padStart(2, '0')}h` : periodo === 'semana' ? ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'][i] : String(i + 1));
  const [rows] = await banco.execute<RowDataPacket[]>(`WITH vendas AS (SELECT i.nome_produto nome, ${grupo} faixa, SUM(i.quantidade) qtd, SUM(i.total_item) receita FROM itens_pedido i JOIN pedidos p ON p.id_pedido=i.id_pedido WHERE p.${chave}=? AND p.situacao='concluido' AND p.criado_em>=${inicio} AND p.criado_em<CURDATE()+INTERVAL 1 DAY GROUP BY i.nome_produto,faixa), top5 AS (SELECT nome,SUM(qtd) total FROM vendas GROUP BY nome ORDER BY total DESC,nome LIMIT 5) SELECT v.* FROM vendas v JOIN top5 t ON t.nome=v.nome ORDER BY t.total DESC,t.nome,v.faixa`, [lojas[0].id_loja]);
  const series = new Map<string, { valores: number[]; receitas: number[] }>();
  for (const r of rows) {
    if (!series.has(r.nome)) series.set(r.nome, { valores: Array(n).fill(0), receitas: Array(n).fill(0) });
    const i = Number(r.faixa);
    if (i >= 0 && i < n) { const s = series.get(r.nome)!; s.valores[i] = Number(r.qtd); s.receitas[i] = Number(r.receita); }
  }
  res.json({ rotulos, series: Array.from(series, ([nome, dados]) => ({ nome, ...dados })) });
}));
api.get('/admin/avaliacoes', asyncRoute(async (req, res) => {
  const usuario = await exigirUsuario(req, res); if (!usuario) return;
  const [lojas] = await banco.execute<RowDataPacket[]>('SELECT id_loja FROM estabelecimentos WHERE id_usu=? ORDER BY id_loja DESC LIMIT 1', [usuario.id_usu]); if (!lojas.length) { res.sendStatus(403); return; }
  const [cols] = await banco.execute<RowDataPacket[]>("SELECT COLUMN_NAME c FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='avaliacoes'");
  const tem = (c: string) => cols.some(r => String(r.c).toLowerCase() === c); const chave = tem('id_loja') ? 'id_loja' : tem('estabelecimento_id') ? 'estabelecimento_id' : null; const id = tem('id_avaliacao') ? 'id_avaliacao' : tem('id') ? 'id' : null;
  if (!chave || !id || !tem('nota') || !tem('comentario')) { res.status(503).json({ erro: 'A tabela avaliacoes ou suas colunas necessárias não existem no banco conectado.' }); return; }
  const [m] = await banco.execute<RowDataPacket[]>(`SELECT COUNT(*) total,AVG(nota) media FROM avaliacoes WHERE ${chave}=?`, [lojas[0].id_loja]);
  const [avaliacoes] = await banco.execute<RowDataPacket[]>(`SELECT ${id} id,nota,comentario FROM avaliacoes WHERE ${chave}=? ORDER BY ${id} DESC LIMIT 100`, [lojas[0].id_loja]); res.json({ total: Number(m[0].total), media: Number(m[0].media), avaliacoes });
}));
/* ==================================================*
*   CADASTRO DE ESTABELECIMENTO BLOQUEADO*
================================================== */
api.post('/estabelecimentos', asyncRoute(async (req, res) => {
  const usuario = await exigirUsuario(req, res);
  if (!usuario) return;
  res.status(403).json({
    erro: 'O cadastro de novos estabelecimentos está temporariamente indisponível.'
  });
}));
// Detalhes e transições de pedidos, restritos ao proprietário.
api.get('/admin/pedidos/:id', asyncRoute(async (req,res)=>{
  const u=await exigirUsuario(req,res); if(!u)return;
  const id=String(req.params.id); if(!/^\d+$/.test(id)){res.status(400).json({erro:'Pedido inválido.'});return;}
  const [rows]=await banco.execute<RowDataPacket[]>(`SELECT p.* FROM pedidos p JOIN estabelecimentos e ON e.id_loja=p.id_loja WHERE p.id_pedido=? AND e.id_usu=?`,[id,u.id_usu]);
  if(!rows.length){res.status(404).json({erro:'Pedido não encontrado.'});return;}
  const [itens]=await banco.execute<RowDataPacket[]>(`SELECT * FROM itens_pedido WHERE id_pedido=? ORDER BY id_item_pedido`,[id]);
  const [adicionais]=await banco.execute<RowDataPacket[]>(`SELECT a.* FROM adicionais_item_pedido a JOIN itens_pedido i ON i.id_item_pedido=a.id_item_pedido WHERE i.id_pedido=?`,[id]);
  res.json({pedido:rows[0],itens:itens.map(i=>({...i,adicionais:adicionais.filter(a=>String(a.id_item_pedido)===String(i.id_item_pedido))}))});
}));
api.patch('/admin/pedidos/:id/status',asyncRoute(async(req,res)=>{
  const u=await exigirUsuario(req,res);if(!u)return;
  const id=String(req.params.id), destino=req.body?.situacao;
  if(!/^\d+$/.test(id)||typeof destino!=='string'){res.status(400).json({erro:'Dados inválidos.'});return;}
  const c=await banco.getConnection();
  try{
    await c.beginTransaction();
    const [rows]=await c.execute<RowDataPacket[]>(`SELECT p.situacao,p.modalidade FROM pedidos p JOIN estabelecimentos e ON e.id_loja=p.id_loja WHERE p.id_pedido=? AND e.id_usu=? FOR UPDATE`,[id,u.id_usu]);
    if(!rows.length){await c.rollback();res.status(404).json({erro:'Pedido não encontrado.'});return;}
    const p=rows[0]; const proximos:Record<string,string[]>={pendente:['confirmado','cancelado'],confirmado:['preparando','cancelado'],preparando:['pronto','cancelado'],pronto:['concluido','cancelado']};
    if(req.body?.anterior!==p.situacao||!proximos[p.situacao]?.includes(destino)||((destino==='pronto'||destino==='cancelado')&&req.body?.confirmado!==true)){await c.rollback();res.status(409).json({erro:'Transição inválida ou pedido atualizado. Reabra o pedido.'});return;}
    await c.execute('UPDATE pedidos SET situacao=? WHERE id_pedido=?',[destino,id]);
    await c.execute('INSERT INTO historico_situacoes_pedido (id_pedido,id_usu,situacao_anterior,situacao_nova) VALUES (?,?,?,?)',[id,u.id_usu,p.situacao,destino]);
    await c.commit();res.json({situacao:destino});
  }catch(e){await c.rollback();throw e;}finally{c.release();}
}));
