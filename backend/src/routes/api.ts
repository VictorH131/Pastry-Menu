import {
  Router,
  raw,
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
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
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
  const [hs] = await banco.execute<RowDataPacket[]>('SELECT dia_semana,horario_abertura,horario_fechamento FROM horarios_funcionamento WHERE id_loja=? AND aberto=TRUE', [lojas[0].id_loja]);
  const { dia, hora } = relogioLoja(); const seg = (v: string) => v.split(':').reduce((n, x) => n * 60 + Number(x), 0);
  const proximos = hs.flatMap(h => [h.horario_abertura, h.horario_fechamento].map(v => { const d = ((Number(h.dia_semana) - dia + 7) % 7) * 86400 + seg(String(v)) - seg(hora); return d <= 0 ? d + 604800 : d; })).filter(Number.isFinite);
  const duracao = proximos.length ? Math.min(...proximos) : 86400;
  await banco.execute('UPDATE estabelecimentos SET ativo=?, manual_ate=IF(abertura_automatica, TIMESTAMPADD(SECOND,?,UTC_TIMESTAMP()),NULL) WHERE id_loja=? AND id_usu=?', [req.body.ativo, duracao, lojas[0].id_loja, usuario.id_usu]);
  const [estado] = await banco.execute<RowDataPacket[]>('SELECT abertura_automatica FROM estabelecimentos WHERE id_loja=?', [lojas[0].id_loja]); res.json({ ativo: req.body.ativo, abertura_automatica: !!estado[0].abertura_automatica });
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
  const u = await exigirUsuario(req, res); if (!u) return;
  const [lojas] = await banco.execute<RowDataPacket[]>('SELECT id_loja FROM estabelecimentos WHERE id_usu=? ORDER BY id_loja DESC LIMIT 1', [u.id_usu]);
  if (!lojas.length) { res.status(403).json({ erro: 'Acesso negado.' }); return; }
  const id = lojas[0].id_loja;
  const [rows] = await banco.execute<RowDataPacket[]>(`SELECT CAST(a.id_avaliacao AS CHAR) id,a.nota,a.classificacao,a.comentario,a.resposta,a.respondido_em,a.criado_em,u.nome cliente,u.foto,p.numero_pedido FROM avaliacoes a JOIN usuarios u ON u.id_usu=a.id_usu JOIN pedidos p ON p.id_pedido=a.id_pedido AND p.id_loja=a.id_loja WHERE a.id_loja=? ORDER BY a.criado_em DESC,a.id_avaliacao DESC`, [id]);
  const [itens] = await banco.execute<RowDataPacket[]>(`SELECT CAST(a.id_avaliacao AS CHAR) id,i.nome_produto,i.quantidade FROM avaliacoes a JOIN itens_pedido i ON i.id_pedido=a.id_pedido WHERE a.id_loja=? ORDER BY i.id_item_pedido`, [id]);
  const produtos = new Map<string, string[]>();
  for (const i of itens) { const lista = produtos.get(i.id) || []; lista.push(`${i.quantidade} × ${i.nome_produto}`); produtos.set(i.id, lista); }
  res.json({ total: rows.length, media: rows.length ? rows.reduce((s, a) => s + Number(a.nota), 0) / rows.length : 0, avaliacoes: rows.map(a => ({ ...a, produtos: produtos.get(a.id) || [] })) });
}));
api.patch('/admin/avaliacoes/:id/resposta', asyncRoute(async (req, res) => {
  const u = await exigirUsuario(req, res); if (!u) return;
  const id = String(req.params.id), resposta = typeof req.body?.resposta === 'string' ? req.body.resposta.trim() : '';
  if (!/^\d{1,20}$/.test(id) || !resposta || resposta.length > 2000) { res.status(400).json({ erro: 'Informe uma resposta válida de até 2000 caracteres.' }); return; }
  const [lojas] = await banco.execute<RowDataPacket[]>('SELECT id_loja FROM estabelecimentos WHERE id_usu=? ORDER BY id_loja DESC LIMIT 1', [u.id_usu]);
  if (!lojas.length) { res.status(403).json({ erro: 'Acesso negado.' }); return; }
  const [r] = await banco.execute<ResultSetHeader>(`UPDATE avaliacoes a JOIN estabelecimentos e ON e.id_loja=a.id_loja SET a.resposta=?,a.respondido_em=NOW() WHERE a.id_avaliacao=? AND a.id_loja=? AND e.id_usu=?`, [resposta, id, lojas[0].id_loja, u.id_usu]);
  if (!r.affectedRows) { res.status(404).json({ erro: 'Avaliação não encontrada.' }); return; }
  const [rows] = await banco.execute<RowDataPacket[]>('SELECT resposta,respondido_em FROM avaliacoes WHERE id_avaliacao=? AND id_loja=?', [id, lojas[0].id_loja]); res.json(rows[0]);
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
api.get('/admin/pedidos/:id', asyncRoute(async (req, res) => {
  const u = await exigirUsuario(req, res); if (!u) return;
  const id = String(req.params.id); if (!/^\d+$/.test(id)) { res.status(400).json({ erro: 'Pedido inválido.' }); return; }
  const [rows] = await banco.execute<RowDataPacket[]>(`SELECT p.* FROM pedidos p JOIN estabelecimentos e ON e.id_loja=p.id_loja WHERE p.id_pedido=? AND e.id_usu=?`, [id, u.id_usu]);
  if (!rows.length) { res.status(404).json({ erro: 'Pedido não encontrado.' }); return; }
  const [itens] = await banco.execute<RowDataPacket[]>(`SELECT * FROM itens_pedido WHERE id_pedido=? ORDER BY id_item_pedido`, [id]);
  const [adicionais] = await banco.execute<RowDataPacket[]>(`SELECT a.* FROM adicionais_item_pedido a JOIN itens_pedido i ON i.id_item_pedido=a.id_item_pedido WHERE i.id_pedido=?`, [id]);
  res.json({ pedido: rows[0], itens: itens.map(i => ({ ...i, adicionais: adicionais.filter(a => String(a.id_item_pedido) === String(i.id_item_pedido)) })) });
}));
api.patch('/admin/pedidos/:id/status', asyncRoute(async (req, res) => {
  const u = await exigirUsuario(req, res); if (!u) return;
  const id = String(req.params.id), destino = req.body?.situacao;
  if (!/^\d+$/.test(id) || typeof destino !== 'string') { res.status(400).json({ erro: 'Dados inválidos.' }); return; }
  const c = await banco.getConnection();
  try {
    await c.beginTransaction();
    const [rows] = await c.execute<RowDataPacket[]>(`SELECT p.situacao,p.modalidade FROM pedidos p JOIN estabelecimentos e ON e.id_loja=p.id_loja WHERE p.id_pedido=? AND e.id_usu=? FOR UPDATE`, [id, u.id_usu]);
    if (!rows.length) { await c.rollback(); res.status(404).json({ erro: 'Pedido não encontrado.' }); return; }
    const p = rows[0]; const proximos: Record<string, string[]> = { pendente: ['confirmado', 'cancelado'], confirmado: ['preparando', 'cancelado'], preparando: ['pronto', 'cancelado'], pronto: ['concluido', 'cancelado'] };
    if (req.body?.anterior !== p.situacao || !proximos[p.situacao]?.includes(destino) || ((destino === 'pronto' || destino === 'cancelado') && req.body?.confirmado !== true)) { await c.rollback(); res.status(409).json({ erro: 'Transição inválida ou pedido atualizado. Reabra o pedido.' }); return; }
    await c.execute('UPDATE pedidos SET situacao=? WHERE id_pedido=?', [destino, id]);
    await c.execute('INSERT INTO historico_situacoes_pedido (id_pedido,id_usu,situacao_anterior,situacao_nova) VALUES (?,?,?,?)', [id, u.id_usu, p.situacao, destino]);
    await c.commit(); res.json({ situacao: destino });
  } catch (e) { await c.rollback(); throw e; } finally { c.release(); }
}));

const limitesPersonalizacao: Record<string, number> = { nome: 150, descricao: 160, caminho_logo: 255, caminho_capa: 255, razao_social: 180, cpf_cnpj: 18, telefone: 20, email: 190, cep: 9, logradouro: 160, numero: 20, complemento: 100, bairro: 100, cidade: 100, estado: 2, tempo_preparo: 50 };
api.get('/admin/personalizacao', asyncRoute(async (req, res) => {
  const u = await exigirUsuario(req, res); if (!u) return;
  const [lojas] = await banco.execute<RowDataPacket[]>('SELECT * FROM estabelecimentos WHERE id_usu=? ORDER BY id_loja DESC LIMIT 1', [u.id_usu]); const l = lojas[0]; if (!l) { res.sendStatus(403); return; }
  const [hs] = await banco.execute<RowDataPacket[]>('SELECT * FROM horarios_funcionamento WHERE id_loja=?', [l.id_loja]);
  const campos = Object.fromEntries([...Object.keys(limitesPersonalizacao), 'valor_pedido_minimo'].map(k => [k, String(l[k] ?? '')]));
  res.json({ campos, ativo: !!l.ativo, dia_atual: relogioLoja().dia, abertura_automatica: !!l.abertura_automatica, exigir_pedido_minimo: !!l.exigir_pedido_minimo, pedidos_agendados: !!l.pedidos_agendados, horarios: Array.from({ length: 7 }, (_, i) => { const h = hs.find(x => Number(x.dia_semana) === i); return { dia_semana: i, aberto: !!h?.aberto, horario_abertura: String(h?.horario_abertura ?? '18:00').slice(0, 5), horario_fechamento: String(h?.horario_fechamento ?? '22:00').slice(0, 5) } }) });
}));
api.patch('/admin/personalizacao', asyncRoute(async (req, res) => {
  const u = await exigirUsuario(req, res); if (!u) return; const d = req.body; const campos = d?.campos; const chaves = Object.keys(limitesPersonalizacao); const flags = ['abertura_automatica', 'exigir_pedido_minimo', 'pedidos_agendados']; const hora = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
  if (!campos || chaves.some(k => typeof campos[k] !== 'string' || campos[k].trim().length > limitesPersonalizacao[k]) || !campos.nome.trim() || !campos.tempo_preparo.trim() || (campos.email && !emailValido(campos.email)) || flags.some(k => typeof d[k] !== 'boolean') || typeof campos.valor_pedido_minimo !== 'string' || !/^\d{1,8}(?:\.\d{1,2})?$/.test(campos.valor_pedido_minimo) || !Array.isArray(d.horarios) || d.horarios.length !== 7 || new Set(d.horarios.map((h: any) => h?.dia_semana)).size !== 7 || d.horarios.some((h: any) => !h || !Number.isInteger(h.dia_semana) || h.dia_semana < 0 || h.dia_semana > 6 || typeof h.aberto !== 'boolean' || (h.aberto && (!hora.test(h.horario_abertura) || !hora.test(h.horario_fechamento) || h.horario_abertura >= h.horario_fechamento)))) { res.status(400).json({ erro: 'Confira os dados e horários. O fechamento deve ser posterior à abertura no mesmo dia.' }); return; }
  const c = await banco.getConnection(); try {
    await c.beginTransaction(); const [ls] = await c.execute<RowDataPacket[]>('SELECT id_loja FROM estabelecimentos WHERE id_usu=? ORDER BY id_loja DESC LIMIT 1 FOR UPDATE', [u.id_usu]); if (!ls.length) { await c.rollback(); res.sendStatus(403); return; } const id = ls[0].id_loja;
    await c.execute(`UPDATE estabelecimentos SET ${[...chaves, 'valor_pedido_minimo', ...flags].map(k => k + '=?').join(',')}, manual_ate=NULL WHERE id_loja=? AND id_usu=?`, [...chaves.map(k => campos[k].trim() || null), campos.valor_pedido_minimo, ...flags.map(k => d[k]), id, u.id_usu]);
    for (const h of d.horarios) await c.execute('INSERT INTO horarios_funcionamento (id_loja,dia_semana,aberto,horario_abertura,horario_fechamento) VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE aberto=?,horario_abertura=?,horario_fechamento=?', [id, h.dia_semana, h.aberto, h.aberto ? h.horario_abertura : null, h.aberto ? h.horario_fechamento : null, h.aberto, h.aberto ? h.horario_abertura : null, h.aberto ? h.horario_fechamento : null]); await c.commit();
  } catch (e) { await c.rollback(); throw e; } finally { c.release(); }
  await cicloHorarios(); res.json({ ok: true });

}));

// Horário de Brasília, independente do fuso do servidor.
function relogioLoja() {
  const partes = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', weekday: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
  const v = (k: string) => partes.find(p => p.type === k)?.value ?? '';
  return { dia: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(v('weekday')), hora: `${v('hour')}:${v('minute')}:${v('second')}` };
}
async function sincronizarHorarios() {
  const { dia, hora } = relogioLoja();
  await banco.execute(`UPDATE estabelecimentos e LEFT JOIN horarios_funcionamento h ON h.id_loja=e.id_loja AND h.dia_semana=?
    SET e.ativo=IF(h.aberto=TRUE AND h.horario_abertura<=? AND h.horario_fechamento>?,TRUE,FALSE)
    WHERE e.abertura_automatica=TRUE AND (e.manual_ate IS NULL OR e.manual_ate<=UTC_TIMESTAMP()) AND e.ativo<>IF(h.aberto=TRUE AND h.horario_abertura<=? AND h.horario_fechamento>?,TRUE,FALSE)`, [dia, hora, hora, hora, hora]);
}
let sincronizando = false;
async function cicloHorarios() { if (sincronizando) return; sincronizando = true; try { await sincronizarHorarios(); } catch (e) { console.error('Falha na automação de horários:', e); } finally { sincronizando = false; } }
void cicloHorarios();
setInterval(() => void cicloHorarios(), 15000).unref();
api.get('/admin/operacao', asyncRoute(async (req, res) => {
  const u = await exigirUsuario(req, res); if (!u) return;
  const [ls] = await banco.execute<RowDataPacket[]>('SELECT ativo,abertura_automatica FROM estabelecimentos WHERE id_usu=? ORDER BY id_loja DESC LIMIT 1', [u.id_usu]);
  if (!ls.length) { res.sendStatus(403); return; } res.json({ ativo: !!ls[0].ativo, abertura_automatica: !!ls[0].abertura_automatica });
}));
// Configure UPLOAD_DIR para um diretório persistente em produção.
const pastaImagens = resolve(process.env.UPLOAD_DIR || 'uploads');
api.post('/admin/personalizacao/imagem/:tipo', raw({ type: ['image/png', 'image/jpeg', 'image/webp'], limit: '5mb' }), asyncRoute(async (req, res) => {
  const u = await exigirUsuario(req, res); if (!u) return;
  const tipo = req.params.tipo; if (tipo !== 'logo' && tipo !== 'capa') { res.sendStatus(400); return; }
  const b = req.body; if (!Buffer.isBuffer(b) || b.length < 12 || b.length > 5 * 1024 * 1024) { res.status(400).json({ erro: 'Selecione uma imagem PNG, JPEG ou WebP de até 5 MB.' }); return; }
  const mime = b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ? 'image/png' : b[0] === 255 && b[1] === 216 && b[2] === 255 ? 'image/jpeg' : b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP' ? 'image/webp' : null;
  if (!mime || mime !== req.headers['content-type']) { res.status(400).json({ erro: 'Formato de imagem inválido.' }); return; }
  const [ls] = await banco.execute<RowDataPacket[]>('SELECT id_loja FROM estabelecimentos WHERE id_usu=? ORDER BY id_loja DESC LIMIT 1', [u.id_usu]); if (!ls.length) { res.sendStatus(403); return; }
  const id = randomBytes(24).toString('hex');
  const extensao = mime === 'image/png' ? 'png' : mime === 'image/jpeg' ? 'jpg' : 'webp';
  const nome = `${id}.${extensao}`;
  await mkdir(pastaImagens, { recursive: true });
  await writeFile(resolve(pastaImagens, nome), b, { flag: 'wx' });
  res.status(201).json({ caminho: `/api/imagens-loja/${nome}` });
}));
api.get('/imagens-loja/:id', asyncRoute(async (req, res) => {
  const id = String(req.params.id);
  const arquivo = /^([a-f0-9]{48})\.(png|jpg|webp)$/.exec(id);
  if (arquivo) {
    try {
      const conteudo = await readFile(resolve(pastaImagens, id));
      res.set({ 'Content-Type': arquivo[2] === 'png' ? 'image/png' : arquivo[2] === 'jpg' ? 'image/jpeg' : 'image/webp', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'public, max-age=86400' }).send(conteudo);
    } catch (e) { if ((e as NodeJS.ErrnoException).code === 'ENOENT') { res.sendStatus(404); return; } throw e; }
    return;
  }
  if (!/^[a-f0-9]{48}$/.test(id)) { res.sendStatus(404); return; }
  const [rows] = await banco.execute<RowDataPacket[]>('SELECT mime,conteudo FROM imagens_estabelecimentos WHERE id_imagem=?', [id]); if (!rows.length) { res.sendStatus(404); return; }
  res.set({ 'Content-Type': rows[0].mime, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'public, max-age=86400' }).send(rows[0].conteudo);
}));
