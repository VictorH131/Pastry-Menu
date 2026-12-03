
import { app } from './app.js';
import { banco } from './config/database.js';
import { verificarPagamentos } from './routes/checkout.js';
import { logger } from './utils/logger.js';

// Define e valida a porta do backend
const port = Number(process.env.BACKEND_PORT ?? 3001);

if (!Number.isSafeInteger(port) || port < 1 || port > 65535) {
  throw new Error('BACKEND_PORT inválida');
}

// Verifica a conexão com o banco de dados
async function verificarBanco(): Promise<void> {
  try {
    const conexao = await banco.getConnection();
    conexao.release();

    await logger.info('MySQL conectado com sucesso.');
  } catch (erro) {
    const mensagem = erro instanceof Error
      ? erro.message
      : String(erro);

    await logger.erro(`Falha na conexão com MySQL: ${mensagem}`);

    throw erro;
  }
}

// Inicializa o backend
async function iniciarServidor(): Promise<void> {
  try {
    await verificarBanco();

    app.listen(port, process.env.HOST ?? '127.0.0.1', () => {
      void logger.info(`API disponível na porta ${port}`);
      const conferir=()=>void verificarPagamentos().catch(()=>void logger.erro('Falha ao reconciliar pagamentos online.'));
      conferir();setInterval(conferir,30000).unref();
    });
  } catch (erro) {
    await logger.erro('Não foi possível iniciar o backend.');
    process.exitCode = 1;
  }
}

void iniciarServidor();
