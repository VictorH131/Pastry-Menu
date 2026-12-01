import { useCallback, useEffect, useState } from 'react';

import { setPageTitle } from './utils/TituloPagina';

import Header from './components/HeaderCliente';
import Footer from './components/FooterCliente';
import Home from './pages/Home';
import Pedidos from './pages/Pedidos';
import Catalogo, {type ItemSacola} from './pages/Catalogo';
import MinhaArea from './pages/MinhaArea';
import Admin from './pages/Admin';
import LoginModal from './components/LoginModal';
import NotificationModal from './components/NotificationModal';

import { useNotifications } from './context/NotificationContext';
import { requisicao, type Area } from './services/api';

import './styles/cliente.css';
import './styles/admin.css';
import './styles/modals.css';
import './styles/auth.css';

type AuthView = 'entrar' | 'cadastrar' | 'telefone' | 'verificar' | null;

type Pagina = 'inicio' | 'area' | 'admin' | 'catalogo' | 'pedidos';



export default function App() {

  /* AUTENTICAÇÃO */
  const [auth, setAuth] = useState<AuthView>(null);
  const [area, setArea] = useState<Area | null>(null);

  /* NAVEGAÇÃO */
  const [pagina, setPagina] = useState<Pagina>('inicio');
  const [telaArea, setTelaArea] = useState<'home'|'help'>('home');
  const [carregando, setCarregando] = useState(true);

  /* TÍTULO DA ABA */
  useEffect(() => {
    const titulos: Record<Pagina, string> = {
      inicio: 'Início',
      catalogo: 'Cardápio',
      pedidos: 'Meus Pedidos',
      area: 'Minha Página',
      admin: 'Administração',
    };
    setPageTitle(titulos[pagina]);
  }, [pagina]);

  /* CARRINHO */
  const [cartItems, setCartItems] = useState<ItemSacola[]>([]);

  const cartCount = cartItems.reduce(
    (total, item) => total + item.quantidade,
    0
  );

  /* NOTIFICAÇÕES */
  const { notify } = useNotifications();

  const logged = area !== null;

  /* VERIFICAR SE POSSUI ESTABELECIMENTO */
  const possuiLoja =
    Array.isArray(area?.estabelecimentos) &&
    area.estabelecimentos.length > 0;

  /* ATUALIZAR ÁREA */
  const atualizarArea = useCallback(async () => {
    const dados = await requisicao<Area>('/minha-area');

    setArea(dados);

    return dados;
  }, []);

  /* VERIFICAR SESSÃO */
  useEffect(() => {
    let ativo = true;

    requisicao<Area>('/minha-area')
      .then(dados => {
        if (ativo) {
          setArea(dados);
        }
      })
      .catch(() => {
        if (ativo) {
          setArea(null);
        }
      })
      .finally(() => {
        if (ativo) {
          setCarregando(false);
        }
      });

    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAuth(null);
      }
    };

    window.addEventListener('keydown', esc);

    return () => {
      ativo = false;

      window.removeEventListener('keydown', esc);
    };
  }, []);

  /* AUTENTICAÇÃO */
  function goAuth(view: AuthView) {
    setAuth(view);
  }

  /* AUTENTICAÇÃO CONCLUÍDA */
  const onAuthenticated = useCallback(async () => {
    await atualizarArea();

    setAuth(null);
    setPagina('area');
  }, [atualizarArea]);

  /* RECURSOS INDISPONÍVEIS */
  function unavailable(feature: string) {
    notify(
      'info',
      'Em desenvolvimento',
      `${feature} estará disponível quando as demais páginas forem implementadas.`
    );
  }

  /* ABRIR MINHA ÁREA */
  async function abrirArea(tela: "home" | "help" = "home") {
    try {
      await atualizarArea();
      setTelaArea(tela);
      setPagina('area');
    } catch {
      if (logged) {
        notify('error', 'Erro', 'Não foi possível atualizar os dados da conta.');
        return;
      }
      setArea(null);
      setAuth('entrar');
    }
  }

  /* ABRIR PAINEL ADMINISTRATIVO */
  function abrirAdmin() {

    if (!logged) {
      setAuth('entrar');
      return;
    }

    if (!possuiLoja) {
      notify(
        'error',
        'Acesso restrito',
        'Você não possui nenhum estabelecimento cadastrado.'
      );

      return;
    }

    setAuth(null);
    setPagina('admin');
  }

  /* SAIR DA CONTA */
  async function sair() {
    try {
      await requisicao('/auth/sair', {
        method: 'POST'
      });

      setArea(null);
      setCartItems([]);
      setPagina('inicio');
      setAuth(null);

      notify(
        'success',
        'Até logo',
        'Sessão encerrada.'
      );

    } catch {

      notify(
        'error',
        'Erro',
        'Não foi possível encerrar a sessão no servidor.'
      );

    }
  }

  /* TROCAR DE CONTA */
  async function trocarConta() {
    try {
      await requisicao('/auth/sair', {
        method: 'POST'
      });

      setArea(null);
      setCartItems([]);
      setPagina('inicio');
      setAuth('entrar');

    } catch {

      notify(
        'error',
        'Erro',
        'Não foi possível trocar de conta.'
      );

    }
  }

  /* RENDERIZAÇÃO DO PAINEL ADMINISTRATIVO */
  if (pagina === 'admin' && logged && possuiLoja) {
    return (
      <>
        <Admin />

        <NotificationModal />
      </>
    );
  }

  /* RENDERIZAÇÃO DO CLIENTE */
  return (
    <>
      <Header
        logged={logged}
        usuario={area?.usuario}
        cartCount={cartCount}
        cartItems={cartItems}
        onRemoverItem={i=>setCartItems(old=>old.filter((_,j)=>i!==j))}
        goAuth={goAuth}
        unavailable={unavailable}
        notify={notify}
        pagina={pagina}
        onCatalogo={() => setPagina('catalogo')}
        onPedidos={() => setPagina('pedidos')}
        onHome={() => setPagina('inicio')}
        onArea={() => void abrirArea()}
        onLogout={() => void sair()}
        onSwitchAccount={() => void trocarConta()}
      />

      {carregando ? (

        <main>
          <p>Carregando...</p>
        </main>

      ) : pagina === 'inicio' ? (

        <Home onCatalogo={() => setPagina('catalogo')} />

      ) : pagina === 'catalogo' ? (
        <Catalogo logged={logged} onLogin={()=>goAuth('entrar')} onAdicionar={item=>{setCartItems(old=>[...old,item]);notify('success','Sacola','Produto adicionado.')}} />
      ) : pagina === 'pedidos' ? (
        <Pedidos logged={logged} usuario={area?.usuario} onLogin={()=>goAuth('entrar')} onCatalogo={()=>setPagina('catalogo')} onAjuda={()=>void abrirArea("help")} onRepetir={itens=>{setCartItems(old=>[...old,...itens]);notify('success','Sacola','Pedido anterior adicionado à sacola.')}} />

      ) : pagina === 'area' && area ? (

        <MinhaArea
          area={area}
          telaInicial={telaArea}
          onAdmin={abrirAdmin}
          onPedidos={() => setPagina("pedidos")}
          onSair={() => void sair()}
        />

      ) : (

        <main>

          <p>Entre na sua conta para continuar.</p>

          <button
            type="button"
            onClick={() => goAuth('entrar')}
          >
            Entrar
          </button>

        </main>

      )}

      <Footer onHome={() => setPagina('inicio')} onCatalogo={() => setPagina('catalogo')} />

      <NotificationModal />

      <LoginModal
        auth={auth}
        setAuth={setAuth}
        goAuth={goAuth}
        notify={notify}
        onAuthenticated={onAuthenticated}
      />
    </>
  );
}