import Carrinho, { type CarrinhoProps } from "../components/Carrinho";

export default function Checkout(props: CarrinhoProps) {
  return <main className="pm-checkout"><Carrinho {...props} paginaCheckout /></main>;
}
