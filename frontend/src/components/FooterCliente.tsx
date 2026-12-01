type Props = { onHome: () => void; onCatalogo: () => void; onAjuda?: () => void };
const logos = import.meta.glob<string>('../img/logos/logoFoo.png', { eager: true, query: '?url', import: 'default' });
export default function FooterCliente({onHome,onCatalogo,onAjuda}: Props) {
 const logo = logos['../img/logos/logoFoo.png'] || `${import.meta.env.BASE_URL}logoFoo.png`;
 return <footer className="ph-footer pf-renovado"><div className="ph-wrap pf-wrap"><div className="pf-grid">
 <section className="pf-brand"><img src={logo} alt="Pastry Menu"/><p>Encontre seus sabores favoritos, faça seu pedido online e retire diretamente no estabelecimento.</p></section>
 <section><h2>Navegação e atendimento</h2><nav aria-label="Links do rodapé"><button type="button" onClick={onHome}>Início</button><button type="button" onClick={onCatalogo}>Cardápio</button>{onAjuda && <button type="button" onClick={onAjuda}>Central de ajuda</button>}</nav></section>
 <section><h2>Pagamento e retirada</h2><p>Consulte as formas de pagamento disponíveis na loja durante a finalização.</p><div className="pf-tags"><span>Pagamento na retirada</span><span>Online, quando disponível</span></div><p>Retire seu pedido no estabelecimento.</p></section>
 </div><div className="pf-bottom"><small>© {new Date().getFullYear()} Pastry Menu. Todos os direitos reservados.</small><span>Seu próximo sabor começa aqui.</span></div></div></footer>;
}
