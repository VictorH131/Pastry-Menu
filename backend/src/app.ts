
import express, { type ErrorRequestHandler } from 'express';
import helmet from 'helmet';
import { logger } from './utils/logger.js';
import authRoutes from './routes/auth.js';
import { api } from './routes/api.js';
import { webhookStripe, CheckoutErro } from './routes/checkout.js';

// Inicializa o Express
export const app = express();

// Configurações de segurança
app.disable('x-powered-by');
app.use(helmet());
// A Stripe assina os bytes originais, antes do parser JSON.
app.post('/api/pagamentos/stripe/webhook/:loja',express.raw({type:'application/json',limit:'256kb'}),async(req,res)=>{
  const loja=Number(req.params.loja);const sig=req.get('stripe-signature')||'';
  if(!Number.isSafeInteger(loja)||loja<1){res.sendStatus(400);return;}
  try{await webhookStripe(loja,req.body,sig);res.sendStatus(200);}catch(e){res.sendStatus(e instanceof CheckoutErro && /Assinatura inválida|Sessão inválida|Webhook indisponível/.test(e.message)?400:503);}
});
app.use(express.json({ limit: '16kb' }));

// Rotas de autenticação Google
app.use('/api/auth', authRoutes);

// Rotas existentes do Pastry Menu
app.use('/api', api);

// Trata rotas inexistentes
app.use((_request, response) => {
  response.status(404).json({
    erro: 'Rota não encontrada'
  });
});

// Centraliza o tratamento de erros
const errorHandler: ErrorRequestHandler = (
  error,
  request,
  response,
  next
) => {
  const mensagem = error instanceof Error
    ? error.message
    : 'Erro desconhecido';

  void logger.erro(`${request.method} ${request.path}: ${mensagem}`);

  if (response.headersSent) {
    next(error);
    return;
  }

  response.status(500).json({
    erro: 'Erro interno do servidor'
  });
};

app.use(errorHandler);
