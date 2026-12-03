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
import { OAuth2Client } from 'google-auth-library';
import { promisify } from 'node:util';
import type { RowDataPacket, ResultSetHeader } from 'mysql2';
import { banco } from '../config/database.js';
import { CheckoutErro, cotar, registrar, abrirPagamento, onlineDisponivel } from './checkout.js';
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
     WHERE suspenso=FALSE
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
      id_usu: usuario.id_usu,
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
      FROM pedidos WHERE ${co} = ? AND (pagamento_momento='retirada' OR EXISTS (SELECT 1 FROM pagamentos pg WHERE pg.id_pedido=pedidos.id_pedido AND pg.situacao='aprovado'))`, [loja.id_loja]);
    indicadores = { hoje: Number(m[0].hoje), preparando: Number(m[0].preparando), prontos: Number(m[0].prontos), faturamento: Number(m[0].faturamento), ticket: Number(m[0].ticket) };
    const itens = tem('itens_pedido', 'id_pedido', 'quantidade') ? '(SELECT COALESCE(SUM(i.quantidade),0) FROM itens_pedido i WHERE i.id_pedido = p.id_pedido)' : 'NULL';
    const [lista] = await banco.execute<RowDataPacket[]>(`SELECT p.id_pedido AS id,p.numero_pedido,p.nome_cliente,p.total,p.situacao,p.criado_em,p.agendado_para,${itens} AS itens FROM pedidos p WHERE p.${co} = ? AND (p.pagamento_momento='retirada' OR EXISTS (SELECT 1 FROM pagamentos pg WHERE pg.id_pedido=p.id_pedido AND pg.situacao='aprovado')) ORDER BY p.criado_em DESC,p.id_pedido DESC`, [loja.id_loja]);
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
  const [rows] = await banco.execute<RowDataPacket[]>(`SELECT p.*,(SELECT pg.situacao FROM pagamentos pg WHERE pg.id_pedido=p.id_pedido ORDER BY pg.id_pagamento DESC LIMIT 1) pagamento_estado FROM pedidos p JOIN estabelecimentos e ON e.id_loja=p.id_loja WHERE p.id_pedido=? AND e.id_usu=? AND (p.pagamento_momento='retirada' OR EXISTS (SELECT 1 FROM pagamentos pg WHERE pg.id_pedido=p.id_pedido AND pg.situacao='aprovado'))`, [id, u.id_usu]);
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
    const [rows] = await c.execute<RowDataPacket[]>(`SELECT p.situacao,p.modalidade,p.pagamento_momento,p.id_cupom_checkout,(SELECT pg.situacao FROM pagamentos pg WHERE pg.id_pedido=p.id_pedido ORDER BY pg.id_pagamento DESC LIMIT 1) pagamento_estado FROM pedidos p JOIN estabelecimentos e ON e.id_loja=p.id_loja WHERE p.id_pedido=? AND e.id_usu=? FOR UPDATE`, [id, u.id_usu]);
    if (!rows.length) { await c.rollback(); res.status(404).json({ erro: 'Pedido não encontrado.' }); return; }
    const p = rows[0]; if(destino==='concluido'&&p.pagamento_momento==='retirada'&&p.pagamento_estado==='pendente'&&req.body?.pagamento_recebido!==true){await c.rollback();res.status(409).json({erro:'Confirme o recebimento do pagamento antes de concluir.'});return;} if(p.pagamento_momento==='online' && (p.pagamento_estado!=='aprovado'||destino==='cancelado')){await c.rollback();res.status(409).json({erro:'Pedido online exige pagamento aprovado. Cancelamento de pedido pago requer estorno e não está automatizado.'});return;} const proximos: Record<string, string[]> = { pendente: ['confirmado', 'cancelado'], confirmado: ['preparando', 'cancelado'], preparando: ['pronto', 'cancelado'], pronto: ['concluido', 'cancelado'] };
    if (req.body?.anterior !== p.situacao || !proximos[p.situacao]?.includes(destino) || ((destino === 'pronto' || destino === 'cancelado') && req.body?.confirmado !== true)) { await c.rollback(); res.status(409).json({ erro: 'Transição inválida ou pedido atualizado. Reabra o pedido.' }); return; }
    await c.execute('UPDATE pedidos SET situacao=? WHERE id_pedido=?', [destino, id]);
    if(p.pagamento_momento==='retirada'&&destino==='concluido'&&req.body?.pagamento_recebido===true)await c.execute("UPDATE pagamentos SET situacao='aprovado',pago_em=NOW() WHERE id_pedido=? AND situacao='pendente'",[id]);
    if(p.pagamento_momento==='retirada'&&destino==='cancelado'){await c.execute("UPDATE pagamentos SET situacao='cancelado' WHERE id_pedido=? AND situacao='pendente'",[id]);if(p.id_cupom_checkout)await c.execute('UPDATE cupons SET usos=GREATEST(usos-1,0) WHERE id_cupom=?',[p.id_cupom_checkout]);}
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
  const tipo = req.params.tipo; if (tipo !== 'logo' && tipo !== 'capa' && tipo !== 'produto') { res.sendStatus(400); return; }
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

// Cardápio: todas as operações são restritas à loja do usuário autenticado.
const catalogoTipos = {
  produtos: { tabela: 'produtos', chave: 'id_produto' },
  categorias: { tabela: 'categorias', chave: 'id_categoria' },
  grupos: { tabela: 'grupos_adicionais', chave: 'id_grupo' },
  adicionais: { tabela: 'adicionais', chave: 'id_adicional' }
} as const;
api.get('/admin/cardapio', asyncRoute(async (req,res) => {
  const u=await exigirUsuario(req,res); if(!u)return;
  const [ls]=await banco.execute<RowDataPacket[]>('SELECT id_loja FROM estabelecimentos WHERE id_usu=? ORDER BY id_loja DESC LIMIT 1',[u.id_usu]);
  if(!ls.length){res.sendStatus(403);return;} const id=ls[0].id_loja;
  const [categorias]=await banco.execute<RowDataPacket[]>('SELECT * FROM categorias WHERE id_loja=? ORDER BY ordem,nome',[id]);
  const [produtos]=await banco.execute<RowDataPacket[]>('SELECT * FROM produtos WHERE id_loja=? ORDER BY nome',[id]);
  const [grupos]=await banco.execute<RowDataPacket[]>('SELECT * FROM grupos_adicionais WHERE id_loja=? ORDER BY nome',[id]);
  const [adicionais]=await banco.execute<RowDataPacket[]>('SELECT a.* FROM adicionais a JOIN grupos_adicionais g ON g.id_grupo=a.id_grupo WHERE g.id_loja=? ORDER BY a.nome',[id]);
  const [vinculos]=await banco.execute<RowDataPacket[]>('SELECT id_produto,id_grupo FROM produtos_grupos_adicionais WHERE id_loja=?',[id]);
  res.json({categorias,produtos,grupos,adicionais,vinculos});
}));
const catalogoId=(v:unknown)=> typeof v==='string'||typeof v==='number' ? /^[1-9]\d{0,19}$/.test(String(v)) : false;
const catalogoInt=(v:unknown,min=0,max=2147483647)=>Number.isInteger(v)&&Number(v)>=min&&Number(v)<=max;
const catalogoPreco=(v:unknown)=> (typeof v==='string'||typeof v==='number')&&/^\d{1,8}(?:\.\d{1,2})?$/.test(String(v));
const catalogoFalha=(status:number,message:string)=>Object.assign(new Error(message),{status});
async function gravarCatalogo(req:Request,res:Response){
  const u=await exigirUsuario(req,res);if(!u)return;
  const tipo=String(req.params.tipo) as keyof typeof catalogoTipos;
  if(!Object.prototype.hasOwnProperty.call(catalogoTipos,tipo)){res.sendStatus(404);return;}
  const {tabela,chave}=catalogoTipos[tipo]; const id=req.params.id ? String(req.params.id):null;
  if((req.method!=='POST'&&!catalogoId(id))||(req.method==='POST'&&id)){res.sendStatus(400);return;}
  const c=await banco.getConnection();
  try{
    await c.beginTransaction();
    const [ls]=await c.execute<RowDataPacket[]>('SELECT id_loja FROM estabelecimentos WHERE id_usu=? ORDER BY id_loja DESC LIMIT 1 FOR UPDATE',[u.id_usu]);
    if(!ls.length)throw catalogoFalha(403,'Sem estabelecimento.'); const loja=ls[0].id_loja;
    const pertence=async(t:string,k:string,v:unknown)=>{const [r]=await c.execute<RowDataPacket[]>(`SELECT ${k} FROM ${t} WHERE ${k}=? AND id_loja=?`,[v,loja]);return r.length>0;};
    if(id){const [r]=await c.execute<RowDataPacket[]>(tipo==='adicionais'?'SELECT a.id_adicional FROM adicionais a JOIN grupos_adicionais g ON g.id_grupo=a.id_grupo WHERE a.id_adicional=? AND g.id_loja=?':`SELECT ${chave} FROM ${tabela} WHERE ${chave}=? AND id_loja=?`,[id,loja]);if(!r.length)throw catalogoFalha(404,'Registro não encontrado.');}
    if(req.method==='DELETE'){
      if(tipo==='categorias'){const [r]=await c.execute<RowDataPacket[]>('SELECT id_produto FROM produtos WHERE id_categoria=? AND id_loja=? LIMIT 1',[id,loja]);if(r.length)throw catalogoFalha(409,'Transfira os produtos antes de excluir a categoria.');}
      if(tipo==='grupos'){const [r]=await c.execute<RowDataPacket[]>('SELECT id_produto FROM produtos_grupos_adicionais WHERE id_grupo=? AND id_loja=?',[id,loja]);if(r.length)throw catalogoFalha(409,'Desvincule o grupo dos produtos antes de excluir.');}
      await c.execute(`DELETE FROM ${tabela} WHERE ${chave}=?`,[id]);
    }else{
      const d=req.body||{};const nome=texto(d.nome,tipo==='produtos'?160:tipo==='categorias'?100:120);if(!nome)throw catalogoFalha(400,'Informe um nome válido.');
      let campos:Record<string,any>={nome};let grupos:string[]=[];let produtosCategoria:string[]|null=null;
      if(tipo==='categorias'){if(!catalogoInt(d.ordem))throw catalogoFalha(400,'Ordem inválida.');if(!id)campos.ordem=d.ordem;if(d.produtos!==undefined){if(!Array.isArray(d.produtos)||d.produtos.some((x:unknown)=>!catalogoId(x)))throw catalogoFalha(400,'Produtos inválidos.');produtosCategoria=[...new Set<string>(d.produtos.map(String))];for(const p of produtosCategoria)if(!await pertence('produtos','id_produto',p))throw catalogoFalha(400,'Produto inválido.');}}
      if(tipo==='grupos'){if(!catalogoInt(d.minimo_escolhas)||!catalogoInt(d.maximo_escolhas)||d.maximo_escolhas<d.minimo_escolhas||typeof d.ativo!=='boolean')throw catalogoFalha(400,'Confira os limites do grupo.');campos={...campos,minimo_escolhas:d.minimo_escolhas,maximo_escolhas:d.maximo_escolhas,ativo:d.ativo};}
      if(tipo==='adicionais'){if(!catalogoId(d.id_grupo)||!await pertence('grupos_adicionais','id_grupo',d.id_grupo)||!catalogoPreco(d.acrescimo_preco)||typeof d.disponivel!=='boolean'||!['unico','multiplo'].includes(d.tipo)||(d.tipo==='multiplo'&&!catalogoInt(d.numero_maximo,2)))throw catalogoFalha(400,'Confira os dados do adicional.');campos={...campos,id_grupo:d.id_grupo,acrescimo_preco:d.acrescimo_preco,disponivel:d.disponivel,tipo:d.tipo,numero_maximo:d.tipo==='unico'?null:d.numero_maximo};}
      if(tipo==='produtos'){
        if((d.id_categoria!==null&&(!catalogoId(d.id_categoria)||!await pertence('categorias','id_categoria',d.id_categoria)))||!catalogoPreco(d.preco_base)||typeof d.disponivel!=='boolean'||typeof d.descricao!=='string'||d.descricao.length>10000||!Array.isArray(d.grupos)||d.grupos.length>200||d.grupos.some((x:unknown)=>!catalogoId(x)))throw catalogoFalha(400,'Confira os dados do produto.');
        grupos=[...new Set<string>(d.grupos.map(String))];for(const g of grupos)if(!await pertence('grupos_adicionais','id_grupo',g))throw catalogoFalha(400,'Grupo inválido.');
        const caminho=d.caminho_imagem;if(caminho!==null&&(typeof caminho!=='string'||caminho.length>255))throw catalogoFalha(400,'Imagem inválida.');
        campos={...campos,id_categoria:d.id_categoria,descricao:d.descricao.trim()||null,preco_base:d.preco_base,disponivel:d.disponivel,caminho_imagem:caminho,adicionais:grupos.length>0};
        if(d.precificacao!==undefined&&d.precificacao!==null){const f=typeof d.precificacao==='string'?JSON.parse(d.precificacao):d.precificacao;const num=(v:unknown)=>typeof v==='string'&&v.trim()!==''&&Number.isFinite(Number(v))&&Number(v)>=0; if(!f||!Array.isArray(f.ingredientes)||f.ingredientes.length>100||!['embalagem','fixos','vendas','taxa','imposto','margem'].every(k=>num(f[k]))||Number(f.vendas)<=0||Number(f.taxa)+Number(f.imposto)+Number(f.margem)>=100||!f.ingredientes.every((i:any)=>i&&typeof i.nome==='string'&&i.nome.trim()&&i.nome.length<=160&&['compra','quantidade','uso','perda'].every(k=>num(i[k]))&&Number(i.quantidade)>0&&Number(i.perda)<100))throw catalogoFalha(400,'Ficha de precificação inválida.');campos.precificacao=JSON.stringify(f);}

      }
      if(tipo!=='adicionais')campos.id_loja=loja;
      const ks=Object.keys(campos);let registro=id;
      if(id)await c.execute(`UPDATE ${tabela} SET ${ks.map(k=>k+'=?').join(',')} WHERE ${chave}=?`,[...Object.values(campos),id]);
      else{const [r]=await c.execute<ResultSetHeader>(`INSERT INTO ${tabela} (${ks.join(',')}) VALUES (${ks.map(()=>'?').join(',')})`,Object.values(campos));registro=String(r.insertId);}
      if(tipo==='categorias'&&produtosCategoria!==null){await c.execute('UPDATE produtos SET id_categoria=NULL WHERE id_loja=? AND id_categoria=?',[loja,registro]);for(const p of produtosCategoria)await c.execute('UPDATE produtos SET id_categoria=? WHERE id_loja=? AND id_produto=?',[registro,loja,p]);}
      if(tipo==='produtos'){await c.execute('DELETE FROM produtos_grupos_adicionais WHERE id_produto=? AND id_loja=?',[registro,loja]);for(const g of grupos)await c.execute('INSERT INTO produtos_grupos_adicionais (id_produto,id_grupo,id_loja) VALUES (?,?,?)',[registro,g,loja]);}
    }
    await c.commit();res.json({ok:true});
  }catch(e){await c.rollback();const erro=e as {status?:number;message?:string;code?:string};if(erro.status)res.status(erro.status).json({erro:erro.message});else if(erro.code==='ER_ROW_IS_REFERENCED_2')res.status(409).json({erro:'Registro vinculado a outros dados.'});else throw e;}finally{c.release();}
}
api.put('/admin/cardapio/categorias/ordem',asyncRoute(async(req,res)=>{
 const u=await exigirUsuario(req,res);if(!u)return;const ids=req.body?.ids;
 if(!Array.isArray(ids)||ids.some(x=>!catalogoId(x))||new Set(ids.map(String)).size!==ids.length){res.status(400).json({erro:'Ordem inválida.'});return;}
 const c=await banco.getConnection();try{await c.beginTransaction();const [ls]=await c.execute<RowDataPacket[]>('SELECT id_loja FROM estabelecimentos WHERE id_usu=? ORDER BY id_loja DESC LIMIT 1 FOR UPDATE',[u.id_usu]);if(!ls.length)throw catalogoFalha(403,'Sem estabelecimento.');const loja=ls[0].id_loja;const [rows]=await c.execute<RowDataPacket[]>('SELECT id_categoria FROM categorias WHERE id_loja=? FOR UPDATE',[loja]);const validos=new Set(rows.map(r=>String(r.id_categoria)));if(ids.length!==rows.length||ids.some(x=>!validos.has(String(x))))throw catalogoFalha(409,'Categorias alteradas. Atualize a página.');for(let i=0;i<ids.length;i++)await c.execute('UPDATE categorias SET ordem=? WHERE id_categoria=? AND id_loja=?',[i+1,ids[i],loja]);await c.commit();res.json({ok:true});}catch(e){await c.rollback();const err=e as {status?:number;message?:string};if(err.status)res.status(err.status).json({erro:err.message});else throw e;}finally{c.release();}
}));
api.patch('/admin/cardapio/:tipo/:id/estado',asyncRoute(async(req,res)=>{
 const u=await exigirUsuario(req,res);if(!u)return;const tipo=String(req.params.tipo),id=String(req.params.id),ativo=req.body?.ativo;if(!['produtos','grupos','adicionais'].includes(tipo)||!catalogoId(id)||typeof ativo!=='boolean'){res.status(400).json({erro:'Estado inválido.'});return;}
 const sql=tipo==='produtos'?'UPDATE produtos p JOIN estabelecimentos e ON e.id_loja=p.id_loja SET p.disponivel=? WHERE p.id_produto=? AND e.id_usu=?':tipo==='grupos'?'UPDATE grupos_adicionais g JOIN estabelecimentos e ON e.id_loja=g.id_loja SET g.ativo=? WHERE g.id_grupo=? AND e.id_usu=?':'UPDATE adicionais a JOIN grupos_adicionais g ON g.id_grupo=a.id_grupo JOIN estabelecimentos e ON e.id_loja=g.id_loja SET a.disponivel=? WHERE a.id_adicional=? AND e.id_usu=?';const [r]=await banco.execute<ResultSetHeader>(sql,[ativo,id,u.id_usu]);if(!r.affectedRows){res.status(404).json({erro:'Registro não encontrado.'});return;}res.json({ok:true});
}));
api.post('/admin/cardapio/:tipo',asyncRoute(gravarCatalogo));
api.patch('/admin/cardapio/:tipo/:id',asyncRoute(gravarCatalogo));
api.delete('/admin/cardapio/:tipo/:id',asyncRoute(gravarCatalogo));

api.get('/admin/configuracoes', asyncRoute(async(req,res)=>{
 const u=await exigirUsuario(req,res); if(!u)return;
 const [ls]=await banco.execute<RowDataPacket[]>('SELECT id_loja,nome,url,tipo_operacao,pedidos_agendados,suspenso,usar_gps,latitude,longitude,agendamento_antecedencia_min,agendamento_limite_dias,agendamento_intervalo_min,agendamento_limite_pedidos,agendamento_loja_fechada FROM estabelecimentos WHERE id_usu=? ORDER BY id_loja DESC LIMIT 1',[u.id_usu]);
 if(!ls.length){res.sendStatus(403);return;} res.json(ls[0]);
}));
api.patch('/admin/configuracoes', asyncRoute(async(req,res)=>{
 const u=await exigirUsuario(req,res);if(!u)return;const d=req.body;
 if(!['tradicional','dark_kitchen','ponto_movel'].includes(d.tipo_operacao)||typeof d.pedidos_agendados!=='boolean'||typeof d.suspenso!=='boolean'||typeof d.usar_gps!=='boolean'||(d.usar_gps&&(d.tipo_operacao!=='ponto_movel'||typeof d.latitude!=='number'||typeof d.longitude!=='number'||!Number.isFinite(d.latitude)||!Number.isFinite(d.longitude)||Math.abs(d.latitude)>90||Math.abs(d.longitude)>180))){res.status(400).json({erro:'Configurações inválidas.'});return;}
 if(!Number.isInteger(d.agendamento_antecedencia_min)||d.agendamento_antecedencia_min<1||d.agendamento_antecedencia_min>43200||!Number.isInteger(d.agendamento_limite_dias)||d.agendamento_limite_dias<1||d.agendamento_limite_dias>365||!Number.isInteger(d.agendamento_intervalo_min)||d.agendamento_intervalo_min<1||d.agendamento_intervalo_min>1440||!Number.isInteger(d.agendamento_limite_pedidos)||d.agendamento_limite_pedidos<1||d.agendamento_limite_pedidos>1000||typeof d.agendamento_loja_fechada!=='boolean'){res.status(400).json({erro:'Regras de agendamento inválidas.'});return;}
 await banco.execute('UPDATE estabelecimentos SET tipo_operacao=?,pedidos_agendados=?,suspenso=?,usar_gps=?,latitude=?,longitude=?,agendamento_antecedencia_min=?,agendamento_limite_dias=?,agendamento_intervalo_min=?,agendamento_limite_pedidos=?,agendamento_loja_fechada=?,delivery_proprio=FALSE WHERE id_usu=? ORDER BY id_loja DESC LIMIT 1',[d.tipo_operacao,d.pedidos_agendados,d.suspenso,d.usar_gps,d.usar_gps?d.latitude:null,d.usar_gps?d.longitude:null,d.agendamento_antecedencia_min,d.agendamento_limite_dias,d.agendamento_intervalo_min,d.agendamento_limite_pedidos,d.agendamento_loja_fechada,u.id_usu]);res.json({ok:true});
}));
api.delete('/admin/configuracoes',asyncRoute(async(req,res)=>{
 const u=await exigirUsuario(req,res);if(!u)return;const c=await banco.getConnection();try{await c.beginTransaction();const [ls]=await c.execute<RowDataPacket[]>('SELECT id_loja,nome FROM estabelecimentos WHERE id_usu=? ORDER BY id_loja DESC LIMIT 1 FOR UPDATE',[u.id_usu]);const l=ls[0];if(!l||req.body?.nome!==l.nome){await c.rollback();res.status(400).json({erro:'Confirmação inválida.'});return;}const [ps]=await c.execute<RowDataPacket[]>('SELECT id_pedido FROM pedidos WHERE id_loja=? LIMIT 1',[l.id_loja]);if(ps.length){await c.rollback();res.status(409).json({erro:'A loja possui histórico de pedidos. Suspenda a loja para preservar os registros.'});return;}await c.execute('DELETE FROM produtos WHERE id_loja=?',[l.id_loja]);await c.execute('DELETE FROM estabelecimentos WHERE id_loja=? AND id_usu=?',[l.id_loja,u.id_usu]);await c.commit();res.json({ok:true});}catch(e){await c.rollback();throw e;}finally{c.release();}
}));

api.post('/admin/configuracoes/acao',asyncRoute(async(req,res)=>{
 const u=await exigirUsuario(req,res);if(!u)return;
 const {acao,confirmacao}=req.body||{};
 if(!['cancelar','desativar','produtos'].includes(acao)||confirmacao!==(acao==='produtos'?'EXCLUIR PRODUTOS':'CONFIRMAR')){res.status(400).json({erro:'Confirmação inválida.'});return;}
 const c=await banco.getConnection();try{await c.beginTransaction();
 const [ls]=await c.execute<RowDataPacket[]>('SELECT id_loja FROM estabelecimentos WHERE id_usu=? ORDER BY id_loja DESC LIMIT 1 FOR UPDATE',[u.id_usu]);if(!ls.length){await c.rollback();res.status(403).json({erro:'Sem estabelecimento.'});return;}
 const id=ls[0].id_loja;let total=0;
 if(acao==='cancelar'){
 const [ps]=await c.execute<RowDataPacket[]>("SELECT id_pedido,id_cupom_checkout FROM pedidos WHERE id_loja=? AND situacao='pendente' AND pagamento_momento='retirada' FOR UPDATE",[id]);
 for(const p of ps){if(p.id_cupom_checkout)await c.execute('UPDATE cupons SET usos=GREATEST(usos-1,0) WHERE id_cupom=?',[p.id_cupom_checkout]);await c.execute("UPDATE pagamentos SET situacao='cancelado' WHERE id_pedido=? AND situacao='pendente'",[p.id_pedido]);await c.execute("UPDATE pedidos SET situacao='cancelado' WHERE id_pedido=?",[p.id_pedido]);await c.execute("INSERT INTO historico_situacoes_pedido (id_pedido,id_usu,situacao_anterior,situacao_nova) VALUES (?,?,'pendente','cancelado')",[p.id_pedido,u.id_usu]);}total=ps.length;
 }else if(acao==='desativar'){const [r]=await c.execute<ResultSetHeader>('UPDATE produtos SET disponivel=FALSE WHERE id_loja=? AND disponivel=TRUE',[id]);total=r.affectedRows;}
 else{const [r]=await c.execute<ResultSetHeader>('DELETE FROM produtos WHERE id_loja=?',[id]);total=r.affectedRows;}
 await c.commit();res.json({ok:true,total});
 }catch(e){await c.rollback();if((e as {code?:string}).code==='ER_ROW_IS_REFERENCED_2'){res.status(409).json({erro:'Existem registros vinculados. Desative os produtos para preservar o histórico.'});return;}throw e;}finally{c.release();}
}));

// Pesquisa e avisos restritos à unidade do proprietário.
api.get('/admin/busca',asyncRoute(async(req,res)=>{
 const u=await exigirUsuario(req,res);if(!u)return;
 const q=String(req.query.q||'').trim().slice(0,160);if(!q){res.json([]);return;}
 const [ls]=await banco.execute<RowDataPacket[]>('SELECT id_loja FROM estabelecimentos WHERE id_usu=? ORDER BY id_loja DESC LIMIT 1',[u.id_usu]);if(!ls.length){res.sendStatus(403);return;}const id=ls[0].id_loja;
 const consultas=[['produtos','SELECT id_produto id,nome FROM produtos WHERE id_loja=? AND LOCATE(?,nome)>0 LIMIT 15'],['categorias','SELECT id_categoria id,nome FROM categorias WHERE id_loja=? AND LOCATE(?,nome)>0 LIMIT 15'],['adicionais','SELECT a.id_adicional id,a.nome FROM adicionais a JOIN grupos_adicionais g ON g.id_grupo=a.id_grupo WHERE g.id_loja=? AND LOCATE(?,a.nome)>0 LIMIT 15'],['pedidos',"SELECT id_pedido id,CONCAT(numero_pedido,' — ',nome_cliente) nome FROM pedidos WHERE id_loja=? AND (pagamento_momento='retirada' OR EXISTS (SELECT 1 FROM pagamentos pg WHERE pg.id_pedido=pedidos.id_pedido AND pg.situacao='aprovado')) AND LOCATE(?,CONCAT(numero_pedido,' ',nome_cliente))>0 ORDER BY criado_em DESC LIMIT 15"]];
 const resultados=await Promise.all(consultas.map(async([tipo,sql])=>{const [r]=await banco.execute<RowDataPacket[]>(sql,[id,q]);return r.map(x=>({tipo,id:String(x.id),nome:x.nome}));}));res.json(resultados.flat());
}));
api.get('/admin/notificacoes',asyncRoute(async(req,res)=>{
 const u=await exigirUsuario(req,res);if(!u)return;const [ls]=await banco.execute<RowDataPacket[]>('SELECT id_loja FROM estabelecimentos WHERE id_usu=? ORDER BY id_loja DESC LIMIT 1',[u.id_usu]);if(!ls.length){res.sendStatus(403);return;}const id=ls[0].id_loja;
 const [p]=await banco.execute<RowDataPacket[]>("SELECT id_pedido,numero_pedido,situacao,agendado_para FROM pedidos WHERE id_loja=? AND (pagamento_momento='retirada' OR EXISTS (SELECT 1 FROM pagamentos pg WHERE pg.id_pedido=pedidos.id_pedido AND pg.situacao='aprovado')) AND (situacao='pendente' OR (situacao IN ('confirmado','preparando') AND agendado_para IS NOT NULL AND agendado_para<=NOW()+INTERVAL 1 HOUR)) ORDER BY criado_em DESC LIMIT 30",[id]);
 const [a]=await banco.execute<RowDataPacket[]>('SELECT id_avaliacao,nota FROM avaliacoes WHERE id_loja=? AND criado_em>=NOW()-INTERVAL 1 DAY ORDER BY criado_em DESC LIMIT 15',[id]);
 res.json([...p.map(x=>({id:'p'+x.id_pedido+':'+x.situacao,tipo:'pedidos',alvo:String(x.id_pedido),nome:'Pedido '+x.numero_pedido+' — '+(x.situacao==='pendente'?'aguardando confirmação':'retirada próxima ou vencida')})),...a.map(x=>({id:'a'+x.id_avaliacao,tipo:'avaliacoes',alvo:String(x.id_avaliacao),nome:'Nova avaliação — '+x.nota+'/5'}))]);
}));

// Home pública: somente informações comerciais da loja padrão.
api.get('/cliente/inicio', asyncRoute(async (_req,res)=>{
 const [ls]=await banco.execute<RowDataPacket[]>(`SELECT id_loja,nome,descricao,caminho_logo,caminho_capa,ativo,tempo_preparo,pedidos_agendados,logradouro,numero,bairro,cidade,estado,divulgacao FROM estabelecimentos WHERE id_loja=1 AND suspenso=FALSE LIMIT 1`);
 if(!ls.length){res.status(404).json({erro:'Loja indisponível.'});return;}
 const loja=ls[0]; const id=loja.id_loja;
 const destaques = await Promise.all((['dia','semana','mes'] as const).map(async periodo => {
  const inicio = periodo === 'dia' ? 'CURDATE()' : periodo === 'semana' ? 'DATE_SUB(CURDATE(), INTERVAL WEEKDAY(CURDATE()) DAY)' : 'DATE_SUB(CURDATE(), INTERVAL (DAYOFMONTH(CURDATE())-1) DAY)';
  const [rows] = await banco.execute<RowDataPacket[]>(`SELECT pr.id_produto,pr.nome,pr.preco_base,pr.caminho_imagem FROM itens_pedido i JOIN pedidos p ON p.id_pedido=i.id_pedido JOIN produtos pr ON pr.id_produto=i.id_produto AND pr.id_loja=p.id_loja WHERE p.id_loja=? AND p.situacao='concluido' AND pr.disponivel=TRUE AND p.criado_em>=${inicio} AND p.criado_em<CURDATE()+INTERVAL 1 DAY GROUP BY pr.id_produto,pr.nome,pr.preco_base,pr.caminho_imagem ORDER BY SUM(i.quantidade) DESC,pr.id_produto LIMIT 1`,[id]);
  return {periodo,produto:rows[0] ?? null};
 }));
 const [horarios]=await banco.execute<RowDataPacket[]>(`SELECT dia_semana,aberto,horario_abertura,horario_fechamento FROM horarios_funcionamento WHERE id_loja=? ORDER BY dia_semana`,[id]);
 const [avaliacoes]=await banco.execute<RowDataPacket[]>(`SELECT nota,comentario FROM avaliacoes WHERE id_loja=? AND comentario IS NOT NULL AND TRIM(comentario)<>'' ORDER BY criado_em DESC LIMIT 12`,[id]);
 const [r]=await banco.execute<RowDataPacket[]>(`SELECT AVG(nota) media,COUNT(*) total FROM avaliacoes WHERE id_loja=?`,[id]);
 const divulgacao=loja.divulgacao; delete loja.divulgacao;
 const [cupons]=await banco.execute<RowDataPacket[]>(`SELECT id_cupom,codigo,tipo,valor,pedido_minimo,DATE_FORMAT(validade,'%Y-%m-%d') validade FROM cupons WHERE id_loja=? AND ativo=TRUE AND (validade IS NULL OR validade>=?) AND (limite_usos IS NULL OR usos<limite_usos) ORDER BY id_cupom DESC`,[id,new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())]);
 res.set('Cache-Control','no-store');
 res.json({loja,divulgacao,destaques,horarios,avaliacoes,cupons,media:r[0].media,total:Number(r[0].total)});
}));

api.get('/admin/divulgacao',asyncRoute(async(req,res)=>{
 const u=await exigirUsuario(req,res);if(!u)return;
 const [r]=await banco.execute<RowDataPacket[]>('SELECT divulgacao FROM estabelecimentos WHERE id_usu=? ORDER BY id_loja DESC LIMIT 1',[u.id_usu]);if(!r.length){res.sendStatus(403);return;}res.json(r[0].divulgacao||{});
}));
api.patch('/admin/divulgacao',asyncRoute(async(req,res)=>{
 const u=await exigirUsuario(req,res);if(!u)return;const d=req.body;
 const textoValido=(v:unknown,n:number)=>typeof v==='string'&&v.length<=n;
 const fotoValida=(v:unknown)=>typeof v==='string'&&/^\/api\/imagens-loja\/[a-f0-9]{48}\.(png|jpg|webp)$/.test(v);
 const listaValida=(v:unknown)=>Array.isArray(v)&&v.length<=12&&v.every(fotoValida);
 const linkValido=(v:unknown)=>typeof v==='string'&&v.length<=500&&(v===''||/^https:\/\//i.test(v));
 if(!d||!textoValido(d.titulo,100)||!textoValido(d.subtitulo,240)||!listaValida(d.galeria)||!listaValida(d.promocoes)||!(d.banner===''||fotoValida(d.banner))||!['instagram','facebook','whatsapp'].every(k=>linkValido(d[k]))){res.status(400).json({erro:'Dados de divulgação inválidos.'});return;}
 const [ls]=await banco.execute<RowDataPacket[]>('SELECT id_loja FROM estabelecimentos WHERE id_usu=? ORDER BY id_loja DESC LIMIT 1',[u.id_usu]);if(!ls.length){res.sendStatus(403);return;}
 const {titulo,subtitulo,galeria,promocoes,banner,instagram,facebook,whatsapp}=d;
 await banco.execute('UPDATE estabelecimentos SET divulgacao=? WHERE id_loja=? AND id_usu=?',[JSON.stringify({titulo,subtitulo,galeria,promocoes,banner,instagram,facebook,whatsapp}),ls[0].id_loja,u.id_usu]);res.json({ok:true});
}));

api.get('/cliente/catalogo',asyncRoute(async(req,res)=>{
 const idSolicitado=Number(req.query.loja??1);if(!Number.isSafeInteger(idSolicitado)||idSolicitado<1){res.status(400).json({erro:'Loja inválida.'});return;}
 const [lojas]=await banco.execute<RowDataPacket[]>('SELECT id_loja,nome,descricao,caminho_logo,caminho_capa,ativo,tempo_preparo,tipo_operacao,pedidos_agendados,exigir_pedido_minimo,valor_pedido_minimo,logradouro,numero,bairro,cidade,estado,cep,telefone,email,divulgacao FROM estabelecimentos WHERE id_loja=? AND suspenso=FALSE',[idSolicitado]);
 if(!lojas.length){res.status(404).json({erro:'Loja indisponível.'});return;}
 const id=lojas[0].id_loja;
 const [categorias]=await banco.execute<RowDataPacket[]>('SELECT id_categoria,nome FROM categorias WHERE id_loja=? ORDER BY ordem,nome',[id]);
 const [produtos]=await banco.execute<RowDataPacket[]>('SELECT id_produto,id_categoria,nome,descricao,preco_base,caminho_imagem FROM produtos WHERE id_loja=? AND disponivel=TRUE ORDER BY nome',[id]);
 const [grupos]=await banco.execute<RowDataPacket[]>('SELECT id_grupo,nome,minimo_escolhas,maximo_escolhas FROM grupos_adicionais WHERE id_loja=? AND ativo=TRUE',[id]);
 const [adicionais]=await banco.execute<RowDataPacket[]>('SELECT a.id_adicional,a.id_grupo,a.nome,a.acrescimo_preco,a.tipo,a.numero_maximo FROM adicionais a JOIN grupos_adicionais g ON g.id_grupo=a.id_grupo WHERE g.id_loja=? AND g.ativo=TRUE AND a.disponivel=TRUE ORDER BY a.nome',[id]);
 const [vinculos]=await banco.execute<RowDataPacket[]>('SELECT id_produto,id_grupo FROM produtos_grupos_adicionais WHERE id_loja=?',[id]);
 const [horarios]=await banco.execute<RowDataPacket[]>('SELECT dia_semana,aberto,horario_abertura,horario_fechamento FROM horarios_funcionamento WHERE id_loja=? ORDER BY dia_semana',[id]);
 const [avaliacoes]=await banco.execute<RowDataPacket[]>(`SELECT a.id_avaliacao,a.nota,a.comentario,a.resposta,a.respondido_em,a.criado_em,u.nome cliente FROM avaliacoes a JOIN usuarios u ON u.id_usu=a.id_usu WHERE a.id_loja=? ORDER BY a.criado_em DESC`,[id]);
 const [pagamentos]=await banco.execute<RowDataPacket[]>('SELECT id_forma_pagamento,nome,tipo FROM formas_pagamento WHERE id_loja=? AND ativo=TRUE ORDER BY nome',[id]);
 const [populares]=await banco.execute<RowDataPacket[]>(`SELECT i.id_produto,SUM(i.quantidade) quantidade FROM itens_pedido i JOIN pedidos p ON p.id_pedido=i.id_pedido JOIN produtos pr ON pr.id_produto=i.id_produto AND pr.id_loja=p.id_loja WHERE p.id_loja=? AND p.situacao='concluido' AND pr.disponivel=TRUE GROUP BY i.id_produto ORDER BY quantidade DESC,i.id_produto LIMIT 6`,[id]);
 res.json({loja:lojas[0],categorias,produtos,grupos,adicionais,vinculos,horarios,avaliacoes,pagamentos,populares,online:onlineDisponivel(id)&&pagamentos.some(p=>p.tipo==='credito')});
}));

// Cupons exclusivos do estabelecimento autenticado.
async function lojaCupons(req:Request,res:Response){
 const u=await exigirUsuario(req,res);if(!u)return null;
 const [ls]=await banco.execute<RowDataPacket[]>('SELECT id_loja FROM estabelecimentos WHERE id_usu=? ORDER BY id_loja DESC LIMIT 1',[u.id_usu]);
 if(!ls.length){res.status(403).json({erro:'Loja não encontrada.'});return null;}return ls[0].id_loja;
}
api.get('/admin/cupons',asyncRoute(async(req,res)=>{
 const loja=await lojaCupons(req,res);if(!loja)return;
 const [rows]=await banco.execute<RowDataPacket[]>("SELECT id_cupom,codigo,tipo,valor,pedido_minimo,DATE_FORMAT(validade,'%Y-%m-%d') validade,limite_usos,usos,ativo FROM cupons WHERE id_loja=? ORDER BY id_cupom DESC",[loja]);res.json(rows);
}));
async function salvarCupom(req:Request,res:Response){
 const loja=await lojaCupons(req,res);if(!loja)return;
 const d=req.body??{}, codigo=String(d.codigo??'').trim().toUpperCase(),tipo=d.tipo,valor=Number(d.valor),minimo=Number(d.pedido_minimo),limite=d.limite_usos==null||d.limite_usos===''?null:Number(d.limite_usos),validade=d.validade||null;
 const dataValida=validade===null||(typeof validade==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(validade)&&Number.isFinite(Date.parse(validade))&&new Date(validade).toISOString().slice(0,10)===validade);
 if(!/^[A-Z0-9_-]{3,40}$/.test(codigo)||!['percentual','fixo'].includes(tipo)||!catalogoPreco(d.valor)||valor<=0||(tipo==='percentual'&&valor>100)||!catalogoPreco(d.pedido_minimo)||minimo<0||!dataValida||(limite!==null&&!catalogoInt(limite,1))||typeof d.ativo!=='boolean'){res.status(400).json({erro:'Confira os dados do cupom.'});return;}
 const campos=[codigo,tipo,valor,minimo,validade,limite,d.ativo];
 try{if(req.method==='POST'){await banco.execute('INSERT INTO cupons (id_loja,codigo,tipo,valor,pedido_minimo,validade,limite_usos,ativo) VALUES (?,?,?,?,?,?,?,?)',[loja,...campos]);}else{if(!catalogoId(req.params.id)){res.sendStatus(400);return;}const [r]=await banco.execute<ResultSetHeader>('UPDATE cupons SET codigo=?,tipo=?,valor=?,pedido_minimo=?,validade=?,limite_usos=?,ativo=? WHERE id_loja=? AND id_cupom=?',[...campos,loja,req.params.id]);if(!r.affectedRows){res.sendStatus(404);return;}}res.json({ok:true});}catch(e){if((e as {code?:string}).code==='ER_DUP_ENTRY'){res.status(409).json({erro:'Este código já existe na sua loja.'});return;}throw e;}
}
api.post('/admin/cupons',asyncRoute(salvarCupom));
api.patch('/admin/cupons/:id',asyncRoute(salvarCupom));
api.delete('/admin/cupons/:id',asyncRoute(async(req,res)=>{
 const loja=await lojaCupons(req,res);if(!loja)return;if(!catalogoId(req.params.id)){res.sendStatus(400);return;}
 const [r]=await banco.execute<ResultSetHeader>('DELETE FROM cupons WHERE id_loja=? AND id_cupom=? AND usos=0',[loja,req.params.id]);if(!r.affectedRows){res.status(409).json({erro:'Cupom inexistente ou já utilizado. Desative-o para preservar o histórico.'});return;}res.json({ok:true});
}));

// Histórico privado do cliente. Nunca consulta pedidos de outra conta.
api.get('/cliente/pedidos', asyncRoute(async(req,res)=>{
 const u=await exigirUsuario(req,res); if(!u)return;
 const [pedidos]=await banco.execute<RowDataPacket[]>(`SELECT p.id_pedido,p.id_loja,p.numero_pedido,p.situacao,p.total,p.criado_em,p.agendado_para,p.preferencia_pagamento,p.pagamento_momento,(SELECT pg.situacao FROM pagamentos pg WHERE pg.id_pedido=p.id_pedido ORDER BY pg.id_pagamento DESC LIMIT 1) pagamento_estado,p.observacoes,e.nome loja,e.telefone,e.caminho_logo,a.nota,a.comentario FROM pedidos p JOIN estabelecimentos e ON e.id_loja=p.id_loja LEFT JOIN avaliacoes a ON a.id_pedido=p.id_pedido WHERE p.id_usu=? AND p.modalidade='retirada' ORDER BY p.criado_em DESC`,[u.id_usu]);
 const [itens]=await banco.execute<RowDataPacket[]>(`SELECT i.*,pr.caminho_imagem FROM itens_pedido i JOIN pedidos p ON p.id_pedido=i.id_pedido LEFT JOIN produtos pr ON pr.id_produto=i.id_produto AND pr.id_loja=p.id_loja WHERE p.id_usu=? AND p.modalidade='retirada'`,[u.id_usu]);
 const [extras]=await banco.execute<RowDataPacket[]>(`SELECT a.* FROM adicionais_item_pedido a JOIN itens_pedido i ON i.id_item_pedido=a.id_item_pedido JOIN pedidos p ON p.id_pedido=i.id_pedido WHERE p.id_usu=? AND p.modalidade='retirada'`,[u.id_usu]);
 res.set('Cache-Control','no-store');res.json(pedidos.map(p=>({...p,itens:itens.filter(i=>String(i.id_pedido)===String(p.id_pedido)).map(i=>({...i,extras:extras.filter(a=>String(a.id_item_pedido)===String(i.id_item_pedido))}))})));
}));

// Conta: dados privados e alterações autenticadas.
api.get('/cliente/perfil', asyncRoute(async(req,res)=>{
 const u=await exigirUsuario(req,res);if(!u)return;
 const [rows]=await banco.execute<RowDataPacket[]>('SELECT nome,email,telefone,foto,senha_hash IS NOT NULL AS tem_senha, google_id IS NOT NULL AS google_vinculado, ativo, atualizado_em FROM usuarios WHERE id_usu=?',[u.id_usu]);
 res.set('Cache-Control','no-store');res.json(rows[0]);
}));
/* ==================================================
 *   CONFIRMAÇÃO DE IDENTIDADE E EDIÇÃO DE PERFIL
 * ================================================== */
const confirmacoesGoogle = new Map<string, { nonce: string; expira: number }>();
const googlePerfil = new OAuth2Client();
const prazoConfirmacao = 5 * 60 * 1000;

api.post('/cliente/confirmacao-google', limitar, asyncRoute(async (req, res) => {
  const u = await exigirUsuario(req, res);
  if (!u) return;
  if (!process.env.Auth_Google_KEY?.trim()) {
    res.status(503).json({ erro: 'Confirmação Google não configurada.' }); return;
  }
  const [rows] = await banco.execute<RowDataPacket[]>(
    'SELECT google_id FROM usuarios WHERE id_usu=? AND ativo=TRUE', [u.id_usu]);
  if (!rows[0]?.google_id) {
    res.status(403).json({ erro: 'Sua conta não possui vínculo com o Google.' }); return;
  }
  const agora = Date.now();
  for (const [chave, valor] of confirmacoesGoogle) {
    if (valor.expira <= agora) confirmacoesGoogle.delete(chave);
  }
  const nonce = randomBytes(32).toString('hex');
  confirmacoesGoogle.set(hashToken(tokenDaRequisicao(req)), { nonce, expira: agora + prazoConfirmacao });
  res.set('Cache-Control', 'no-store').json({ nonce });
}));

async function confirmarIdentidade(req: Request, conta: RowDataPacket): Promise<boolean> {
  if (conta.senha_hash) {
    const atual = req.body?.atual;
    return typeof atual === 'string' && atual.length <= 128 && await verificarSenha(atual, conta.senha_hash);
  }
  const token = req.body?.googleToken;
  const clientId = process.env.Auth_Google_KEY?.trim();
  if (!conta.google_id || !clientId || typeof token !== 'string' || !token || token.length > 8192) return false;
  const chave = hashToken(tokenDaRequisicao(req));
  const desafio = confirmacoesGoogle.get(chave);
  if (!desafio || desafio.expira <= Date.now()) return false;
  // Desafio único, restrito à sessão que solicitou a confirmação.
  confirmacoesGoogle.delete(chave);
  try {
    const ticket = await googlePerfil.verifyIdToken({ idToken: token, audience: clientId });
    const dados = ticket.getPayload();
    const nonce = (dados as ({ nonce?: string } | undefined))?.nonce;
    return !!dados && dados.sub === String(conta.google_id) && dados.email_verified === true && nonce === desafio.nonce && desafio.expira > Date.now();
  } catch { return false; }
}

api.patch('/cliente/perfil', limitar, asyncRoute(async (req, res) => {
  const u = await exigirUsuario(req, res);
  if (!u) return;
  const nome = texto(req.body?.nome, 120);
  const alterarTelefone = Object.prototype.hasOwnProperty.call(req.body || {}, 'telefone');
  const telefone = req.body?.telefone;
  if (nome.length < 2 || (alterarTelefone && telefone !== null && (typeof telefone !== 'string' || !/^[1-9]\d{9,10}$/.test(telefone)))) {
    res.status(400).json({ erro: 'Confira o nome e o telefone com DDD.' }); return;
  }
  const c = await banco.getConnection();
  try {
    await c.beginTransaction();
    const [rows] = await c.execute<RowDataPacket[]>('SELECT telefone,senha_hash,google_id FROM usuarios WHERE id_usu=? AND ativo=TRUE FOR UPDATE', [u.id_usu]);
    const conta = rows[0];
    if (!conta) { await c.rollback(); res.sendStatus(403); return; }
    const mudou = alterarTelefone && telefone !== conta.telefone;
    if (mudou && !await confirmarIdentidade(req, conta)) {
      await c.rollback(); res.status(403).json({ erro: 'Confirme sua identidade com a senha atual ou a conta Google vinculada.' }); return;
    }
    // Telefone de contato: não representa confirmação de titularidade por SMS.
    if (mudou) await c.execute('UPDATE usuarios SET nome=?,telefone=? WHERE id_usu=?', [nome, telefone, u.id_usu]);
    else await c.execute('UPDATE usuarios SET nome=? WHERE id_usu=?', [nome, u.id_usu]);
    await c.commit(); res.json({ nome, telefone: mudou ? telefone : conta.telefone });
  } catch (e) {
    await c.rollback();
    if ((e as {code?: string}).code === 'ER_DUP_ENTRY') { res.status(409).json({ erro: 'Este telefone já está associado a outra conta.' }); return; }
    throw e;
  } finally { c.release(); }
}));

api.patch('/cliente/senha', limitar, asyncRoute(async (req, res) => {
  const u = await exigirUsuario(req, res);
  if (!u) return;
  const nova = req.body?.nova;
  if (typeof nova !== 'string' || nova.length < 8 || nova.length > 128) {
    res.status(400).json({ erro: 'Senha inválida. Use de 8 a 128 caracteres.' }); return;
  }
  const c = await banco.getConnection();
  try {
    await c.beginTransaction();
    const [rows] = await c.execute<RowDataPacket[]>('SELECT senha_hash,google_id FROM usuarios WHERE id_usu=? AND ativo=TRUE FOR UPDATE', [u.id_usu]);
    if (!rows[0] || !await confirmarIdentidade(req, rows[0])) {
      await c.rollback(); res.status(403).json({ erro: 'Senha atual incorreta ou confirmação Google inválida/expirada.' }); return;
    }
    await c.execute('UPDATE usuarios SET senha_hash=? WHERE id_usu=?', [await gerarSenhaHash(nova), u.id_usu]);
    await c.execute('DELETE FROM sessoes_usuarios WHERE id_usu=? AND token_hash<>?', [u.id_usu, hashToken(tokenDaRequisicao(req))]);
    await c.commit(); res.json({ ok: true });
  } catch (e) { await c.rollback(); throw e; } finally { c.release(); }
}));

api.post('/cliente/foto', limitar, raw({type:['image/png','image/jpeg','image/webp'],limit:'5mb'}), asyncRoute(async(req,res)=>{
 const u=await exigirUsuario(req,res);if(!u)return;
 const b=req.body;if(!Buffer.isBuffer(b)||b.length<12||b.length>5*1024*1024){res.status(400).json({erro:'Imagem inválida ou maior que 5 MB.'});return;}
 const mime=b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))?'image/png':b[0]===255&&b[1]===216&&b[2]===255?'image/jpeg':b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP'?'image/webp':null;
 if(!mime||mime!==req.headers['content-type']){res.status(400).json({erro:'Formato inválido.'});return;}
 const nome=randomBytes(24).toString('hex')+'.'+(mime==='image/png'?'png':mime==='image/jpeg'?'jpg':'webp');
 await mkdir(pastaImagens,{recursive:true});await writeFile(resolve(pastaImagens,nome),b,{flag:'wx'});
 const foto='/api/imagens-loja/'+nome;await banco.execute('UPDATE usuarios SET foto=? WHERE id_usu=?',[foto,u.id_usu]);res.json({foto});
}));
api.delete('/cliente/foto',limitar,asyncRoute(async(req,res)=>{const u=await exigirUsuario(req,res);if(!u)return;await banco.execute('UPDATE usuarios SET foto=NULL WHERE id_usu=?',[u.id_usu]);res.json({foto:null});}));

// Checkout autenticado. Valores e disponibilidade são sempre validados no servidor.
api.post('/cliente/checkout/cotacao',asyncRoute(async(req,res)=>{const u=await exigirUsuario(req,res);if(!u)return;try{res.json(await cotar(req.body));}catch(e){if(e instanceof CheckoutErro){res.status(400).json({erro:e.message});return;}throw e;}}));
api.post('/cliente/checkout',asyncRoute(async(req,res)=>{const u=await exigirUsuario(req,res);if(!u)return;try{const p=await registrar(req.body,u.id_usu);res.json(p);}catch(e){if(e instanceof CheckoutErro){res.status(409).json({erro:e.message});return;}throw e;}}));
api.post('/cliente/pedidos/:id/pagamento',asyncRoute(async(req,res)=>{const u=await exigirUsuario(req,res);if(!u)return;const id=Number(req.params.id);if(!Number.isSafeInteger(id)||id<1){res.sendStatus(400);return;}try{res.json(await abrirPagamento(id,u.id_usu));}catch(e){if(e instanceof CheckoutErro){res.status(409).json({erro:e.message});return;}throw e;}}));

api.get('/cliente/checkout/confirmacao/:chave',asyncRoute(async(req,res)=>{const u=await exigirUsuario(req,res);if(!u)return;const k=String(req.params.chave);if(!/^[a-f0-9-]{36}$/.test(k)){res.sendStatus(400);return;}const c=await banco.getConnection();try{await c.beginTransaction();await c.execute('SELECT id_usu FROM usuarios WHERE id_usu=? FOR UPDATE',[u.id_usu]);const [rows]=await c.execute<RowDataPacket[]>('SELECT id_pedido FROM pedidos WHERE id_usu=? AND checkout_chave=?',[u.id_usu,k]);await c.commit();res.set('Cache-Control','no-store').json({id_pedido:rows[0]?.id_pedido??null});}catch(e){await c.rollback();throw e;}finally{c.release();}}));
