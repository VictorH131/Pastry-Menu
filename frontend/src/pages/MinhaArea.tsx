import type { Area } from '../services/api';
import '../styles/cliente.css';

type Props = {
  area: Area;
  onAdmin: () => void;
};

const iniciais = (nome: string): string =>
  (nome || '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(p => p[0]?.toUpperCase())
    .join('') || '?';

export default function MinhaArea({ area, onAdmin }: Props) {

  if (!area?.usuario) {
    return (
      <main className="pm-perfil">
        <div className="pm-perfil-container">
          <p>Não foi possível carregar os dados da conta.</p>
        </div>
      </main>
    );
  }

  const { usuario } = area;

  const estabelecimentos = Array.isArray(area.estabelecimentos)
    ? area.estabelecimentos
    : [];

  const quantidade = estabelecimentos.length;

  const foto =
    'foto' in usuario && typeof usuario.foto === 'string'
      ? usuario.foto
      : null;

  return (
    <main className="pm-perfil">
      <div className="pm-perfil-container">

        {/* TÍTULO */}
        <header className="pm-perfil-titulo">
          <h1>Painel do Perfil</h1>

          <p>
            Gerencie seus dados, suas lojas e suas preferências
            em um só lugar.
          </p>
        </header>

        <div className="pm-perfil-layout">

          {/* MENU LATERAL */}
          <aside className="pm-perfil-lateral">

            {/* IDENTIDADE DO USUÁRIO */}
            <section className="pm-perfil-card pm-perfil-identidade">

              <div className="pm-perfil-pessoa">

                {foto ? (
                  <img
                    className="pm-perfil-avatar"
                    src={foto}
                    alt="Foto do perfil"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <span className="pm-perfil-avatar pm-perfil-avatar-letra">
                    {iniciais(usuario.nome)}
                  </span>
                )}

                <div className="pm-perfil-pessoa-dados">

                  <strong>{usuario.nome}</strong>

                  <small>
                    {usuario.email || 'E-mail não informado'}
                  </small>

                  <span className="pm-perfil-status">
                    ● Conta ativa
                  </span>

                </div>
              </div>

              <div className="pm-perfil-resumo">

                <div>
                  <strong>{quantidade}</strong>

                  <span>
                    {quantidade === 1 ? 'Loja' : 'Lojas'}
                  </span>
                </div>

                <div>
                  <strong>—</strong>
                  <span>Pedidos</span>
                </div>

                <div>
                  <strong>—</strong>
                  <span>Pontos</span>
                </div>

              </div>

              <p className="pm-perfil-legenda">
                Pedidos e pontos estarão disponíveis quando
                forem integrados à sua conta.
              </p>

            </section>

            {/* NAVEGAÇÃO DA CONTA */}
            <section
              className="pm-perfil-menu"
              aria-label="Navegação da conta"
            >

              <h2>NAVEGAÇÃO DA CONTA</h2>

              <div className="pm-perfil-menu-item">
                <span>♧</span>
                Notificações
                <small>Em breve</small>
              </div>

              <div className="pm-perfil-menu-item">
                <span>♙</span>
                Recompensas &amp; Cupons
                <small>Em breve</small>
              </div>

              <div className="pm-perfil-menu-item">
                <span>⌖</span>
                Endereços &amp; Pagamento
                <small>Em breve</small>
              </div>

              <div className="pm-perfil-menu-item">
                <span>▤</span>
                Pastelarias &amp; Negócio

                <small>
                  {quantidade} {quantidade === 1 ? 'loja' : 'lojas'}
                </small>
              </div>

              <div className="pm-perfil-menu-item">
                <span>⚙</span>
                Configurações Gerais
                <small>Em breve</small>
              </div>

              <div className="pm-perfil-menu-item">
                <span>◈</span>
                Central de Ajuda
                <small>Em breve</small>
              </div>

            </section>

            <div className="pm-perfil-duvidas">

              <strong>◉ Dúvidas sobre o sistema?</strong>

              <p>
                Em breve, você poderá consultar nossa central de ajuda.
              </p>

            </div>

          </aside>

          {/* CONTEÚDO PRINCIPAL */}
          <div className="pm-perfil-conteudo">

            {/* ENDEREÇOS E PAGAMENTOS */}
            <div className="pm-perfil-topo-cards">

              {/* ENDEREÇOS */}
              <section className="pm-perfil-card pm-perfil-informacao">

                <h2>
                  <span className="pm-perfil-icone">⌖</span>
                  Endereços Salvos
                  <small>Em breve</small>
                </h2>

                <div className="pm-perfil-placeholder">

                  <strong>Endereços de entrega</strong>

                  <p>
                    Você poderá salvar seus endereços de entrega aqui.
                  </p>

                </div>

                <button
                  type="button"
                  disabled
                  className="pm-perfil-botao-claro"
                >
                  ⌖ Gerenciar / Novo Endereço
                </button>

              </section>

              {/* PAGAMENTOS */}
              <section className="pm-perfil-card pm-perfil-informacao">

                <h2>
                  <span className="pm-perfil-icone">▣</span>
                  Formas de Pagamento
                  <small>Em breve</small>
                </h2>

                <div className="pm-perfil-placeholder">

                  <strong>Formas de pagamento</strong>

                  <p>
                    Suas formas de pagamento aparecerão aqui.
                  </p>

                </div>

                <button
                  type="button"
                  disabled
                  className="pm-perfil-botao-claro"
                >
                  ▤ Adicionar Novo Cartão
                </button>

              </section>

            </div>

            {/* MINHAS LOJAS */}
            <section className="pm-perfil-lojas">

              <div className="pm-perfil-secao-titulo">

                <div>

                  <h2>▤ Minha Loja &amp; Gestão de Negócio</h2>

                  <p>
                    Gerencie seus estabelecimentos cadastrados.
                  </p>

                </div>

                <span className="pm-perfil-contador">

                  {quantidade}{' '}

                  {quantidade === 1
                    ? 'loja cadastrada'
                    : 'lojas cadastradas'}

                </span>

              </div>

              {quantidade === 0 ? (

                /* USUÁRIO SEM LOJA */
                <div className="pm-perfil-vazio">

                  <div className="pm-perfil-vazio-aviso">
                    O cadastro de novos estabelecimentos está
                    temporariamente indisponível.
                  </div>

                  <div className="pm-perfil-loja-desenho">
                    ▤
                  </div>

                  <h3>
                    Você ainda não possui nenhuma loja cadastrada
                  </h3>

                  <p>
                    Atualmente, apenas estabelecimentos já
                    cadastrados podem acessar o painel administrativo.
                  </p>

                  <button
                    type="button"
                    className="pm-perfil-botao-claro"
                    disabled
                  >
                    Cadastro temporariamente indisponível
                  </button>

                  <div className="pm-perfil-beneficios">

                    <div>
                      <strong>▤ Catálogo com QR Code</strong>

                      <p>
                        Cardápio digital para mesas, balcão
                        e redes sociais.
                      </p>
                    </div>

                    <div>
                      <strong>▣ Pedidos no WhatsApp</strong>

                      <p>
                        Receba pedidos direto no WhatsApp
                        ou pelo painel.
                      </p>
                    </div>

                    <div>
                      <strong>♧ Gestão de Pedidos</strong>

                      <p>
                        Controle comandas e organize seu atendimento.
                      </p>
                    </div>

                  </div>

                </div>

              ) : (

                /* USUÁRIO COM LOJA */
                <div className="pm-perfil-lojas-lista">

                  {estabelecimentos.map(loja => (

                    <article
                      className="pm-perfil-loja"
                      key={loja.id_loja}
                    >

                      <div className="pm-perfil-loja-logo">

                        {loja.caminho_logo ? (

                          <img
                            src={loja.caminho_logo}
                            alt={`Logo de ${loja.nome}`}
                          />

                        ) : (

                          <span>
                            {iniciais(loja.nome)}
                          </span>

                        )}

                      </div>

                      <div>

                        <h3>{loja.nome}</h3>

                        <p>
                          {[loja.cidade, loja.estado]
                            .filter(Boolean)
                            .join(' - ') ||
                            'Localização não informada'}
                        </p>

                        {loja.descricao && (
                          <p>{loja.descricao}</p>
                        )}

                        <small>
                          Tempo de preparo:{' '}
                          {loja.tempo_preparo || 'Não informado'}
                        </small>

                      </div>

                    </article>

                  ))}

                  {/* BOTÃO ADMINISTRATIVO */}
                  <button
                    type="button"
                    className="pm-perfil-botao-vermelho"
                    onClick={onAdmin}
                  >
                    ▤ Acessar painel administrativo
                  </button>

                </div>

              )}

            </section>

            {/* CUPONS E VOUCHERS */}
            <section className="pm-perfil-card pm-perfil-secao">

              <div className="pm-perfil-secao-titulo">

                <div>

                  <h2>Meus Cupons &amp; Vouchers</h2>

                  <p>
                    Seus benefícios e ofertas especiais.
                  </p>

                </div>

                <span className="pm-perfil-tag">
                  Em breve
                </span>

              </div>

              <div className="pm-perfil-sem-dados">
                Seus cupons aparecerão aqui quando essa
                funcionalidade estiver disponível.
              </div>

            </section>

            {/* SEGURANÇA E PEDIDOS */}
            <div className="pm-perfil-baixo-cards">

              {/* DADOS E SEGURANÇA */}
              <section className="pm-perfil-card pm-perfil-secao">

                <h2>♧ Meus Dados &amp; Segurança</h2>

                <div className="pm-perfil-linha">

                  <span>▤ E-mail da conta</span>

                  <strong>
                    {usuario.email || 'Não informado'}
                  </strong>

                </div>

                <div className="pm-perfil-linha">

                  <span>◈ Senha de Acesso</span>

                  <small>Gerenciamento em breve</small>

                </div>

                <div className="pm-perfil-linha">

                  <span>♢ Verificação em 2 Etapas</span>

                  <small>Em breve</small>

                </div>

                <div className="pm-perfil-linha">

                  <span>▣ Avisos de Pedidos</span>

                  <small>Em breve</small>

                </div>

                <button
                  type="button"
                  className="pm-perfil-botao-claro"
                  disabled
                >
                  ♧ Gerenciar Credenciais
                </button>

              </section>

              {/* ÚLTIMOS PEDIDOS */}
              <section className="pm-perfil-card pm-perfil-secao">

                <div className="pm-perfil-secao-titulo">

                  <h2>◷ Últimos Pedidos</h2>

                  <span className="pm-perfil-tag">
                    Em breve
                  </span>

                </div>

                <div className="pm-perfil-sem-dados">
                  Seu histórico de pedidos será exibido aqui
                  quando estiver disponível.
                </div>

              </section>

            </div>

            {/* AJUDA E SUPORTE */}
            <section className="pm-perfil-card pm-perfil-secao pm-perfil-ajuda">

              <div className="pm-perfil-secao-titulo">

                <div>

                  <h2>Ajuda &amp; Suporte Pastry</h2>

                  <p>
                    Precisa de assistência? Estamos preparando
                    nossa central de suporte.
                  </p>

                </div>

                <span className="pm-perfil-tag">
                  Em breve
                </span>

              </div>

              <div className="pm-perfil-ajuda-grid">

                <div>

                  <strong>▣ Problema com Pedido</strong>

                  <p>Acompanhamento e orientações.</p>

                </div>

                <div>

                  <strong>▤ Cobrança e Reembolso</strong>

                  <p>Ajuda com pagamentos.</p>

                </div>

                <div>

                  <strong>♧ Falar com Atendente</strong>

                  <p>Atendimento e suporte.</p>

                </div>

              </div>

            </section>

          </div>

        </div>

      </div>
    </main>
  );
}