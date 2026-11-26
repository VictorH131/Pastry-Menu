USE pastry_menu;

-- USUARIOS

INSERT INTO usuarios (
    id_usu, nome, email, telefone,
    senha_hash, google_id, foto, ativo
) VALUES
(1, 'Victor Hernandez', 'victornado21@gmail.com', '19999999999', NULL, NULL, 'usuarios/victor.png', TRUE),
(2, 'Gabriel Oliveira', 'gabriel@example.com', '19000000001', NULL, NULL, NULL, TRUE),
(3, 'Mariana Santos', 'mariana@example.com', '19000000002', NULL, NULL, NULL, TRUE),
(4, 'Lucas Ferreira', 'lucas@example.com', '19000000003', NULL, NULL, NULL, TRUE),
(5, 'Beatriz Almeida', 'beatriz@example.com', '19000000004', NULL, NULL, NULL, TRUE),
(6, 'Rafael Ribeiro', 'rafael@example.com', '19000000005', NULL, NULL, NULL, TRUE),
(7, 'Juliana Costa', 'juliana@example.com', '19000000006', NULL, NULL, NULL, TRUE),
(8, 'Pedro Martins', 'pedro@example.com', '19000000007', NULL, NULL, NULL, TRUE),
(9, 'Camila Rodrigues', 'camila@example.com', '19000000008', NULL, NULL, NULL, TRUE),
(10, 'Felipe Souza', 'felipe@example.com', '19000000009', NULL, NULL, NULL, TRUE),
(11, 'Amanda Lima', 'amanda@example.com', '19000000010', NULL, NULL, NULL, TRUE);


-- ESTABELECIMENTO

INSERT INTO estabelecimentos (
    id_loja,
    id_usu,
    nome,
    razao_social,
    cpf_cnpj,
    email,
    telefone,
    url,
    descricao,
    caminho_logo,
    caminho_capa,
    tipo_operacao,
    cep,
    logradouro,
    numero,
    complemento,
    bairro,
    cidade,
    estado,
    retirada_balcao,
    pedidos_agendados,
    delivery_proprio,
    abertura_automatica,
    tempo_preparo,
    exigir_pedido_minimo,
    valor_pedido_minimo,
    ativo
) VALUES (
    1,
    1,
    'Pastelaria Estrela',
    'Pastelaria Estrela LTDA',
    '12.345.678/0001-90',
    'contato@pastelariadoteste.com.br',
    '19988888888',
    'pastelaria-estrela',
    'Pastéis artesanais e bebidas',
    'lojas/pastelaria-estrela/logo.png',
    'lojas/pastelaria-estrela/capa.png',
    'tradicional',
    '13970-000',
    'Rua das Flores',
    '150',
    NULL,
    'Centro',
    'Itapira',
    'SP',
    TRUE,
    FALSE,
    TRUE,
    FALSE,
    '30 - 50 minutos',
    TRUE,
    25.00,
    TRUE
);


-- CATEGORIAS

INSERT INTO categorias (
    id_categoria, id_loja, nome, ordem
) VALUES
(1, 1, 'Pastéis salgados', 1),
(2, 1, 'Pastéis especiais', 2),
(3, 1, 'Pastéis doces', 3),
(4, 1, 'Porções', 4),
(5, 1, 'Bebidas', 5);


-- PRODUTOS

INSERT INTO produtos (
    id_produto, id_loja, id_categoria,
    nome, descricao, preco_base,
    caminho_imagem, disponivel, adicionais
) VALUES
(1, 1, 1, 'Pastel de Carne', 'Carne moída temperada.', 12.00, NULL, TRUE, TRUE),
(2, 1, 1, 'Pastel de Queijo', 'Queijo muçarela derretido.', 11.00, NULL, TRUE, TRUE),
(3, 1, 1, 'Pastel de Frango', 'Frango desfiado temperado.', 12.00, NULL, TRUE, TRUE),
(4, 1, 1, 'Pastel de Pizza', 'Muçarela, tomate e orégano.', 13.00, NULL, TRUE, TRUE),
(5, 1, 1, 'Pastel de Presunto e Queijo', 'Presunto e muçarela.', 13.00, NULL, TRUE, TRUE),
(6, 1, 1, 'Pastel de Calabresa', 'Calabresa acebolada.', 13.00, NULL, TRUE, TRUE),

(7, 1, 2, 'Pastel de Frango com Catupiry', 'Frango com requeijão cremoso.', 16.00, NULL, TRUE, TRUE),
(8, 1, 2, 'Pastel de Carne com Queijo', 'Carne moída com muçarela.', 15.00, NULL, TRUE, TRUE),
(9, 1, 2, 'Pastel de Bacon', 'Bacon crocante com muçarela.', 17.00, NULL, TRUE, TRUE),
(10, 1, 2, 'Pastel de Quatro Queijos', 'Combinação de quatro queijos.', 18.00, NULL, TRUE, TRUE),
(11, 1, 2, 'Pastel Estrela', 'Carne, bacon, queijo, ovo e tomate.', 22.00, NULL, TRUE, TRUE),
(12, 1, 2, 'Pastel de Costela', 'Costela bovina desfiada.', 20.00, NULL, FALSE, TRUE),

(13, 1, 3, 'Pastel de Chocolate', 'Chocolate ao leite derretido.', 12.00, NULL, TRUE, TRUE),
(14, 1, 3, 'Pastel de Banana', 'Banana com açúcar e canela.', 11.00, NULL, TRUE, TRUE),
(15, 1, 3, 'Pastel Romeu e Julieta', 'Goiabada com queijo.', 13.00, NULL, TRUE, TRUE),
(16, 1, 3, 'Pastel de Doce de Leite', 'Recheio cremoso de doce de leite.', 13.00, NULL, TRUE, TRUE),

(17, 1, 4, 'Batata Frita', 'Porção de batatas fritas crocantes.', 22.00, NULL, TRUE, TRUE),
(18, 1, 4, 'Batata com Bacon e Cheddar', 'Batata frita com bacon e cheddar.', 32.00, NULL, TRUE, TRUE),
(19, 1, 4, 'Mini Pastéis', 'Porção com 10 mini pastéis.', 35.00, NULL, TRUE, TRUE),
(20, 1, 4, 'Mandioca Frita', 'Porção de mandioca frita.', 25.00, NULL, TRUE, TRUE),

(21, 1, 5, 'Coca-Cola 350 ml', 'Refrigerante em lata.', 6.00, NULL, TRUE, FALSE),
(22, 1, 5, 'Guaraná Antarctica 350 ml', 'Refrigerante em lata.', 6.00, NULL, TRUE, FALSE),
(23, 1, 5, 'Coca-Cola 2 Litros', 'Refrigerante de dois litros.', 14.00, NULL, TRUE, FALSE),
(24, 1, 5, 'Suco de Laranja', 'Suco natural de laranja 500 ml.', 10.00, NULL, TRUE, FALSE),
(25, 1, 5, 'Água Mineral', 'Água mineral sem gás 500 ml.', 3.50, NULL, TRUE, FALSE);


-- GRUPOS DE ADICIONAIS

INSERT INTO grupos_adicionais (
    id_grupo, id_loja, nome,
    minimo_escolhas, maximo_escolhas, ativo
) VALUES
(1, 1, 'Molhos', 0, 4, TRUE),
(2, 1, 'Ingredientes extras', 0, 4, TRUE),
(3, 1, 'Utensílios', 0, 4, TRUE),
(4, 1, 'Complementos doces', 0, 4, TRUE);


-- ADICIONAIS

INSERT INTO adicionais (
    id_adicional, id_grupo, nome,
    acrescimo_preco, disponivel,
    tipo, numero_maximo
) VALUES
(1, 1, 'Maionese extra', 0.00, TRUE, 'multiplo', 5),
(2, 1, 'Ketchup extra', 0.00, TRUE, 'multiplo', 5),
(3, 1, 'Mostarda extra', 0.00, TRUE, 'multiplo', 3),
(4, 1, 'Molho especial da casa', 1.50, TRUE, 'multiplo', 3),

(5, 2, 'Bacon extra', 4.00, TRUE, 'multiplo', 3),
(6, 2, 'Queijo extra', 3.00, TRUE, 'multiplo', 3),
(7, 2, 'Catupiry extra', 4.00, TRUE, 'multiplo', 3),
(8, 2, 'Ovo extra', 2.00, TRUE, 'multiplo', 2),

(9, 3, 'Talheres descartáveis', 0.00, TRUE, 'multiplo', 5),
(10, 3, 'Guardanapos extras', 0.00, TRUE, 'multiplo', 10),
(11, 3, 'Prato descartável', 0.00, TRUE, 'multiplo', 5),
(12, 3, 'Embalagem separada', 0.00, TRUE, 'unico', NULL),

(13, 4, 'Chocolate extra', 3.00, TRUE, 'multiplo', 3),
(14, 4, 'Leite condensado', 2.50, TRUE, 'multiplo', 3),
(15, 4, 'Doce de leite extra', 3.00, TRUE, 'multiplo', 3),
(16, 4, 'Canela extra', 0.00, TRUE, 'unico', NULL);


-- ASSOCIACAO DOS PRODUTOS COM OS GRUPOS

INSERT INTO produtos_grupos_adicionais (
    id_produto, id_grupo, id_loja
) VALUES
(1, 1, 1), (1, 2, 1), (1, 3, 1),
(2, 1, 1), (2, 2, 1), (2, 3, 1),
(3, 1, 1), (3, 2, 1), (3, 3, 1),
(4, 1, 1), (4, 2, 1), (4, 3, 1),
(5, 1, 1), (5, 2, 1), (5, 3, 1),
(6, 1, 1), (6, 2, 1), (6, 3, 1),

(7, 1, 1), (7, 2, 1), (7, 3, 1),
(8, 1, 1), (8, 2, 1), (8, 3, 1),
(9, 1, 1), (9, 2, 1), (9, 3, 1),
(10, 1, 1), (10, 2, 1), (10, 3, 1),
(11, 1, 1), (11, 2, 1), (11, 3, 1),
(12, 1, 1), (12, 2, 1), (12, 3, 1),

(13, 3, 1), (13, 4, 1),
(14, 3, 1), (14, 4, 1),
(15, 3, 1), (15, 4, 1),
(16, 3, 1), (16, 4, 1),

(17, 1, 1), (17, 2, 1), (17, 3, 1),
(18, 1, 1), (18, 2, 1), (18, 3, 1),
(19, 1, 1), (19, 2, 1), (19, 3, 1),
(20, 1, 1), (20, 3, 1);


-- ENDERECOS DOS USUARIOS

INSERT INTO enderecos_usuarios (
    id_endereco, id_usu, apelido, cep,
    logradouro, numero, complemento,
    bairro, cidade, estado, principal
) VALUES
(1, 2, 'Minha casa', '13970-000', 'Rua Exemplo A', '120', NULL, 'Centro', 'Itapira', 'SP', TRUE),
(2, 3, 'Minha casa', '13970-000', 'Rua Exemplo B', '250', 'Casa 2', 'Centro', 'Itapira', 'SP', TRUE),
(3, 4, 'Minha casa', '13970-000', 'Rua Exemplo C', '35', NULL, 'Centro', 'Itapira', 'SP', TRUE),
(4, 5, 'Trabalho', '13970-000', 'Rua Exemplo D', '80', 'Sala 3', 'Centro', 'Itapira', 'SP', TRUE),
(5, 6, 'Minha casa', '13970-000', 'Rua Exemplo E', '150', NULL, 'Centro', 'Itapira', 'SP', TRUE),
(6, 7, 'Minha casa', '13970-000', 'Rua Exemplo F', '180', NULL, 'Centro', 'Itapira', 'SP', TRUE),
(7, 8, 'Minha casa', '13970-000', 'Rua Exemplo G', '210', NULL, 'Centro', 'Itapira', 'SP', TRUE),
(8, 9, 'Minha casa', '13970-000', 'Rua Exemplo H', '320', NULL, 'Centro', 'Itapira', 'SP', TRUE),
(9, 10, 'Minha casa', '13970-000', 'Rua Exemplo I', '45', NULL, 'Centro', 'Itapira', 'SP', TRUE),
(10, 11, 'Minha casa', '13970-000', 'Rua Exemplo J', '90', NULL, 'Centro', 'Itapira', 'SP', TRUE),
(11, 2, 'Trabalho', '13970-000', 'Rua Exemplo K', '75', 'Sala 1', 'Centro', 'Itapira', 'SP', FALSE),
(12, 3, 'Casa da mãe', '13970-000', 'Rua Exemplo L', '160', NULL, 'Centro', 'Itapira', 'SP', FALSE);


-- FORMAS DE PAGAMENTO

INSERT INTO formas_pagamento (
    id_forma_pagamento, id_loja, nome, tipo, ativo
) VALUES
(1, 1, 'Pix', 'pix', TRUE),
(2, 1, 'Cartão de crédito', 'credito', TRUE),
(3, 1, 'Cartão de débito', 'debito', TRUE),
(4, 1, 'Dinheiro', 'dinheiro', TRUE),
(5, 1, 'Vale-alimentação', 'outro', FALSE);


-- PEDIDOS

INSERT INTO pedidos (
    id_pedido, id_loja, id_usu,
    numero_pedido, nome_cliente, celular_cliente,
    origem, situacao, modalidade,
    preferencia_pagamento, observacoes, agendado_para,
    subtotal, taxa_entrega, desconto, total
) VALUES
(1, 1, 2, '000001', 'Gabriel Oliveira', '19000000001',
'cardapio', 'pendente', 'retirada', 'pix', NULL, NULL,
30.00, 0.00, 0.00, 30.00),

(2, 1, 3, '000002', 'Mariana Santos', '19000000002',
'cardapio', 'confirmado', 'entrega', 'credito', NULL, NULL,
40.00, 5.00, 0.00, 45.00),

(3, 1, 4, '000003', 'Lucas Ferreira', '19000000003',
'cardapio', 'preparando', 'retirada', 'pix', NULL, NULL,
30.00, 0.00, 0.00, 30.00),

(4, 1, 5, '000004', 'Beatriz Almeida', '19000000004',
'cardapio', 'pronto', 'retirada', 'dinheiro', NULL, NULL,
33.00, 0.00, 0.00, 33.00),

(5, 1, 6, '000005', 'Rafael Ribeiro', '19000000005',
'cardapio', 'em_entrega', 'entrega', 'debito', NULL, NULL,
41.00, 6.00, 0.00, 47.00),

(6, 1, 7, '000006', 'Juliana Costa', '19000000006',
'cardapio', 'concluido', 'retirada', 'pix', NULL, NULL,
35.00, 0.00, 0.00, 35.00),

(7, 1, 8, '000007', 'Pedro Martins', '19000000007',
'cardapio', 'concluido', 'entrega', 'credito', NULL, NULL,
48.00, 5.00, 3.00, 50.00),

(8, 1, 9, '000008', 'Camila Rodrigues', '19000000008',
'cardapio', 'cancelado', 'retirada', 'pix', NULL, NULL,
26.00, 0.00, 0.00, 26.00),

(9, 1, NULL, '000009', 'Cliente do balcão', NULL,
'balcao', 'concluido', 'consumo_local', 'dinheiro', NULL, NULL,
19.00, 0.00, 0.00, 19.00),

(10, 1, NULL, '000010', 'Cliente presencial', NULL,
'balcao', 'preparando', 'consumo_local', 'debito', NULL, NULL,
17.00, 0.00, 0.00, 17.00),

(11, 1, 10, '000011', 'Felipe Souza', '19000000009',
'cardapio', 'concluido', 'retirada', 'pix', NULL, NULL,
47.00, 0.00, 0.00, 47.00),

(12, 1, 11, '000012', 'Amanda Lima', '19000000010',
'cardapio', 'concluido', 'entrega', 'credito', NULL, NULL,
50.00, 5.00, 0.00, 55.00),

(13, 1, 2, '000013', 'Gabriel Oliveira', '19000000001',
'cardapio', 'pendente', 'retirada', 'pix', NULL, NULL,
36.00, 0.00, 0.00, 36.00),

(14, 1, 3, '000014', 'Mariana Santos', '19000000002',
'cardapio', 'confirmado', 'entrega', 'dinheiro', NULL, NULL,
32.00, 5.00, 0.00, 37.00),

(15, 1, 4, '000015', 'Lucas Ferreira', '19000000003',
'cardapio', 'concluido', 'retirada', 'debito', NULL, NULL,
39.00, 0.00, 0.00, 39.00);


-- ITENS DOS PEDIDOS

INSERT INTO itens_pedido (
    id_item_pedido, id_pedido, id_produto,
    nome_produto, quantidade, preco_unitario,
    total_item, observacoes
) VALUES
(1, 1, 1, 'Pastel de Carne', 2, 12.00, 24.00, NULL),
(2, 1, 21, 'Coca-Cola 350 ml', 1, 6.00, 6.00, NULL),

(3, 2, 11, 'Pastel Estrela', 1, 22.00, 26.00, NULL),
(4, 2, 23, 'Coca-Cola 2 Litros', 1, 14.00, 14.00, NULL),

(5, 3, 3, 'Pastel de Frango', 2, 12.00, 24.00, NULL),
(6, 3, 21, 'Coca-Cola 350 ml', 1, 6.00, 6.00, NULL),

(7, 4, 2, 'Pastel de Queijo', 3, 11.00, 33.00, NULL),

(8, 5, 18, 'Batata com Bacon e Cheddar', 1, 32.00, 35.00, NULL),
(9, 5, 22, 'Guaraná Antarctica 350 ml', 1, 6.00, 6.00, NULL),

(10, 6, 19, 'Mini Pastéis', 1, 35.00, 35.00, NULL),

(11, 7, 10, 'Pastel de Quatro Queijos', 2, 18.00, 42.00, NULL),
(12, 7, 21, 'Coca-Cola 350 ml', 1, 6.00, 6.00, NULL),

(13, 8, 4, 'Pastel de Pizza', 2, 13.00, 26.00, NULL),

(14, 9, 6, 'Pastel de Calabresa', 1, 13.00, 13.00, NULL),
(15, 9, 21, 'Coca-Cola 350 ml', 1, 6.00, 6.00, NULL),

(16, 10, 9, 'Pastel de Bacon', 1, 17.00, 17.00, NULL),

(17, 11, 11, 'Pastel Estrela', 2, 22.00, 47.00, NULL),

(18, 12, 7, 'Pastel de Frango com Catupiry', 2, 16.00, 40.00, NULL),
(19, 12, 24, 'Suco de Laranja', 1, 10.00, 10.00, NULL),

(20, 13, 1, 'Pastel de Carne', 3, 12.00, 36.00, NULL),

(21, 14, 18, 'Batata com Bacon e Cheddar', 1, 32.00, 32.00, NULL),

(22, 15, 15, 'Pastel Romeu e Julieta', 3, 13.00, 39.00, NULL);


-- ADICIONAIS DOS ITENS DOS PEDIDOS

INSERT INTO adicionais_item_pedido (
    id_adicional_item, id_item_pedido, id_adicional,
    nome_adicional, quantidade, acrescimo_unitario
) VALUES
(1, 1, 1, 'Maionese extra', 3, 0.00),
(2, 1, 9, 'Talheres descartáveis', 1, 0.00),

(3, 3, 5, 'Bacon extra', 1, 4.00),
(4, 3, 2, 'Ketchup extra', 2, 0.00),

(5, 5, 1, 'Maionese extra', 2, 0.00),

(6, 7, 10, 'Guardanapos extras', 2, 0.00),

(7, 8, 6, 'Queijo extra', 1, 3.00),

(8, 10, 2, 'Ketchup extra', 3, 0.00),
(9, 10, 9, 'Talheres descartáveis', 2, 0.00),

(10, 11, 6, 'Queijo extra', 1, 3.00),

(11, 14, 1, 'Maionese extra', 2, 0.00),

(12, 16, 9, 'Talheres descartáveis', 1, 0.00),

(13, 17, 4, 'Molho especial da casa', 1, 1.50),
(14, 18, 7, 'Catupiry extra', 1, 4.00),

(15, 20, 1, 'Maionese extra', 2, 0.00),
(16, 21, 2, 'Ketchup extra', 3, 0.00),
(17, 22, 16, 'Canela extra', 1, 0.00);


-- PAGAMENTOS

INSERT INTO pagamentos (
    id_pagamento, id_pedido, id_forma_pagamento,
    valor, situacao, referencia_transacao, pago_em
) VALUES
(1, 1, 1, 30.00, 'pendente', NULL, NULL),
(2, 2, 2, 45.00, 'aprovado', 'TESTE-002', NOW()),
(3, 3, 1, 30.00, 'aprovado', 'TESTE-003', NOW()),
(4, 4, 4, 33.00, 'pendente', NULL, NULL),
(5, 5, 3, 47.00, 'aprovado', 'TESTE-005', NOW()),
(6, 6, 1, 35.00, 'aprovado', 'TESTE-006', NOW()),
(7, 7, 2, 50.00, 'aprovado', 'TESTE-007', NOW()),
(8, 8, 1, 26.00, 'cancelado', NULL, NULL),
(9, 9, 4, 19.00, 'aprovado', NULL, NOW()),
(10, 10, 3, 17.00, 'aprovado', 'TESTE-010', NOW()),
(11, 11, 1, 47.00, 'aprovado', 'TESTE-011', NOW()),
(12, 12, 2, 55.00, 'aprovado', 'TESTE-012', NOW()),
(13, 13, 1, 36.00, 'pendente', NULL, NULL),
(14, 14, 4, 37.00, 'pendente', NULL, NULL),
(15, 15, 3, 39.00, 'aprovado', 'TESTE-015', NOW());


-- HISTORICO DAS SITUACOES DOS PEDIDOS

INSERT INTO historico_situacoes_pedido (
    id_historico, id_pedido, id_usu,
    situacao_anterior, situacao_nova, observacao
) VALUES
(1, 1, 2, NULL, 'pendente', 'Pedido realizado.'),

(2, 2, 3, NULL, 'pendente', 'Pedido realizado.'),
(3, 2, 1, 'pendente', 'confirmado', 'Pedido aceito.'),

(4, 3, 4, NULL, 'pendente', 'Pedido realizado.'),
(5, 3, 1, 'pendente', 'confirmado', 'Pedido aceito.'),
(6, 3, 1, 'confirmado', 'preparando', 'Preparação iniciada.'),

(7, 4, 5, NULL, 'pendente', 'Pedido realizado.'),
(8, 4, 1, 'pendente', 'confirmado', 'Pedido aceito.'),
(9, 4, 1, 'confirmado', 'preparando', 'Preparação iniciada.'),
(10, 4, 1, 'preparando', 'pronto', 'Aguardando retirada.'),

(11, 5, 6, NULL, 'pendente', 'Pedido realizado.'),
(12, 5, 1, 'pendente', 'confirmado', 'Pedido aceito.'),
(13, 5, 1, 'confirmado', 'preparando', 'Preparação iniciada.'),
(14, 5, 1, 'preparando', 'pronto', 'Pedido pronto.'),
(15, 5, 1, 'pronto', 'em_entrega', 'Pedido saiu para entrega.'),

(16, 6, 7, NULL, 'pendente', 'Pedido realizado.'),
(17, 6, 1, 'pendente', 'confirmado', 'Pedido aceito.'),
(18, 6, 1, 'confirmado', 'preparando', 'Preparação iniciada.'),
(19, 6, 1, 'preparando', 'pronto', 'Pedido pronto.'),
(20, 6, 1, 'pronto', 'concluido', 'Pedido retirado.'),

(21, 7, 8, NULL, 'pendente', 'Pedido realizado.'),
(22, 7, 1, 'pendente', 'confirmado', 'Pedido aceito.'),
(23, 7, 1, 'confirmado', 'preparando', 'Preparação iniciada.'),
(24, 7, 1, 'preparando', 'pronto', 'Pedido pronto.'),
(25, 7, 1, 'pronto', 'em_entrega', 'Pedido saiu para entrega.'),
(26, 7, 1, 'em_entrega', 'concluido', 'Pedido entregue.'),

(27, 8, 9, NULL, 'pendente', 'Pedido realizado.'),
(28, 8, 9, 'pendente', 'cancelado', 'Cancelado pelo cliente.'),

(29, 9, 1, NULL, 'pendente', 'Pedido registrado no balcão.'),
(30, 9, 1, 'pendente', 'confirmado', 'Pedido aceito.'),
(31, 9, 1, 'confirmado', 'preparando', 'Preparação iniciada.'),
(32, 9, 1, 'preparando', 'pronto', 'Pedido pronto.'),
(33, 9, 1, 'pronto', 'concluido', 'Pedido entregue no balcão.'),

(34, 10, 1, NULL, 'pendente', 'Pedido registrado no balcão.'),
(35, 10, 1, 'pendente', 'confirmado', 'Pedido aceito.'),
(36, 10, 1, 'confirmado', 'preparando', 'Preparação iniciada.'),

(37, 11, 10, NULL, 'pendente', 'Pedido realizado.'),
(38, 11, 1, 'pendente', 'confirmado', 'Pedido aceito.'),
(39, 11, 1, 'confirmado', 'preparando', 'Preparação iniciada.'),
(40, 11, 1, 'preparando', 'pronto', 'Pedido pronto.'),
(41, 11, 1, 'pronto', 'concluido', 'Pedido retirado.'),

(42, 12, 11, NULL, 'pendente', 'Pedido realizado.'),
(43, 12, 1, 'pendente', 'confirmado', 'Pedido aceito.'),
(44, 12, 1, 'confirmado', 'preparando', 'Preparação iniciada.'),
(45, 12, 1, 'preparando', 'pronto', 'Pedido pronto.'),
(46, 12, 1, 'pronto', 'em_entrega', 'Pedido saiu para entrega.'),
(47, 12, 1, 'em_entrega', 'concluido', 'Pedido entregue.'),

(48, 13, 2, NULL, 'pendente', 'Pedido realizado.'),

(49, 14, 3, NULL, 'pendente', 'Pedido realizado.'),
(50, 14, 1, 'pendente', 'confirmado', 'Pedido aceito.'),

(51, 15, 4, NULL, 'pendente', 'Pedido realizado.'),
(52, 15, 1, 'pendente', 'confirmado', 'Pedido aceito.'),
(53, 15, 1, 'confirmado', 'preparando', 'Preparação iniciada.'),
(54, 15, 1, 'preparando', 'pronto', 'Pedido pronto.'),
(55, 15, 1, 'pronto', 'concluido', 'Pedido retirado.');