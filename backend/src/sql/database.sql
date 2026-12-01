-- Pastry Menu | MySQL 8.0.16+ | Estrutura sem dados ficticios
CREATE DATABASE IF NOT EXISTS pastry_menu;
USE pastry_menu;

CREATE TABLE usuarios (
 id_usu BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 nome VARCHAR(120) NOT NULL,
 email VARCHAR(190) UNIQUE,
 telefone VARCHAR(20) UNIQUE,
 senha_hash VARCHAR(255) NULL,
 google_id VARCHAR(255) NULL UNIQUE,
 foto VARCHAR(255) NULL,
 ativo BOOLEAN NOT NULL DEFAULT TRUE,
 criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 atualizado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE estabelecimentos (
    id_loja BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    id_usu BIGINT UNSIGNED NOT NULL,
    nome VARCHAR(150) NOT NULL,
    razao_social VARCHAR(180),
    cpf_cnpj VARCHAR(18),
    email VARCHAR(190),
    telefone VARCHAR(20),
    url VARCHAR(160) NOT NULL UNIQUE,
    descricao VARCHAR(160),
    caminho_logo VARCHAR(255),
    caminho_capa VARCHAR(255),
    suspenso BOOLEAN NOT NULL DEFAULT FALSE,

    tipo_operacao ENUM('tradicional', 'dark_kitchen', 'ponto_movel') NOT NULL,

    cep VARCHAR(9),
    logradouro VARCHAR(160),
    numero VARCHAR(20),
    complemento VARCHAR(100),
    bairro VARCHAR(100),
    cidade VARCHAR(100),
    estado CHAR(2),

    retirada_balcao BOOLEAN NOT NULL DEFAULT TRUE,
    pedidos_agendados BOOLEAN NOT NULL DEFAULT FALSE,
    delivery_proprio BOOLEAN NOT NULL DEFAULT FALSE,

    abertura_automatica BOOLEAN NOT NULL DEFAULT FALSE,
    manual_ate DATETIME NULL DEFAULT NULL,

    tempo_preparo VARCHAR(50) NOT NULL DEFAULT '20 - 30 minutos',

    exigir_pedido_minimo BOOLEAN NOT NULL DEFAULT FALSE,
    valor_pedido_minimo DECIMAL(10,2) NOT NULL DEFAULT 1.00,

    ativo BOOLEAN NOT NULL DEFAULT TRUE,
    criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    atualizado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    FOREIGN KEY (id_usu) REFERENCES usuarios(id_usu)
);

ALTER TABLE estabelecimentos
    ADD COLUMN usar_gps BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN latitude DECIMAL(10,7) NULL,
    ADD COLUMN longitude DECIMAL(10,7) NULL;

ALTER TABLE estabelecimentos
    ADD COLUMN agendamento_antecedencia_min INT UNSIGNED NOT NULL DEFAULT 60,
    ADD COLUMN agendamento_limite_dias INT UNSIGNED NOT NULL DEFAULT 7,
    ADD COLUMN agendamento_intervalo_min INT UNSIGNED NOT NULL DEFAULT 30,
    ADD COLUMN agendamento_limite_pedidos INT UNSIGNED NOT NULL DEFAULT 5,
    ADD COLUMN agendamento_loja_fechada BOOLEAN NOT NULL DEFAULT TRUE;





ALTER TABLE estabelecimentos ADD COLUMN divulgacao JSON NULL;

ALTER TABLE pedidos
 ADD COLUMN pagamento_momento ENUM('retirada','online') NOT NULL DEFAULT 'retirada',
 ADD COLUMN checkout_chave CHAR(36) NULL,
 ADD COLUMN checkout_hash CHAR(64) NULL,
 ADD COLUMN id_cupom_checkout BIGINT UNSIGNED NULL,
 ADD UNIQUE KEY uq_checkout_usuario (id_usu, checkout_chave);

CREATE TABLE cupons (
 id_cupom BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 id_loja BIGINT UNSIGNED NOT NULL,
 codigo VARCHAR(40) NOT NULL,
 tipo ENUM('percentual','fixo') NOT NULL,
 valor DECIMAL(10,2) NOT NULL,
 pedido_minimo DECIMAL(10,2) NOT NULL DEFAULT 0,
 validade DATE NULL,
 limite_usos INT UNSIGNED NULL,
 usos INT UNSIGNED NOT NULL DEFAULT 0,
 ativo BOOLEAN NOT NULL DEFAULT TRUE,
 criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 UNIQUE KEY uq_cupom_loja (id_loja,codigo),
 FOREIGN KEY (id_loja) REFERENCES estabelecimentos(id_loja) ON DELETE CASCADE,
 CHECK (valor > 0 AND (tipo='fixo' OR valor<=100)),
 CHECK (pedido_minimo>=0), CHECK (limite_usos IS NULL OR limite_usos>0)
);


CREATE TABLE sessoes_usuarios (
  token_hash CHAR(64) PRIMARY KEY,
  id_usu BIGINT UNSIGNED NOT NULL,
  expira_em DATETIME NOT NULL,
  criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_sessoes_usuario (id_usu),
  FOREIGN KEY (id_usu) REFERENCES usuarios(id_usu) ON DELETE CASCADE
);


CREATE TABLE categorias (
    id_categoria BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    id_loja BIGINT UNSIGNED NOT NULL,

    nome VARCHAR(100) NOT NULL,
    ordem INT NOT NULL DEFAULT 0,

    UNIQUE KEY uq_categoria_estabelecimento (id_categoria, id_loja),

    FOREIGN KEY (id_loja)
        REFERENCES estabelecimentos(id_loja)
        ON DELETE CASCADE
);

CREATE TABLE produtos (
    id_produto BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    id_loja BIGINT UNSIGNED NOT NULL,
    id_categoria BIGINT UNSIGNED NULL,

    nome VARCHAR(160) NOT NULL,
    descricao TEXT,
    preco_base DECIMAL(10,2) NOT NULL,
    precificacao JSON NULL,
    caminho_imagem VARCHAR(255),
    disponivel BOOLEAN NOT NULL DEFAULT TRUE,
    adicionais BOOLEAN NOT NULL DEFAULT FALSE,

    criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    UNIQUE KEY uq_produto_estabelecimento (id_produto, id_loja),

    CHECK (preco_base >= 0),

    FOREIGN KEY (id_loja)
        REFERENCES estabelecimentos(id_loja),

    FOREIGN KEY (id_categoria, id_loja)
        REFERENCES categorias(id_categoria, id_loja)
);



CREATE TABLE grupos_adicionais (
    id_grupo BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    id_loja BIGINT UNSIGNED NOT NULL,

    nome VARCHAR(120) NOT NULL,
    minimo_escolhas INT UNSIGNED NOT NULL DEFAULT 0,
    maximo_escolhas INT UNSIGNED NOT NULL DEFAULT 1,
    ativo BOOLEAN NOT NULL DEFAULT TRUE,

    CHECK (maximo_escolhas >= minimo_escolhas),

    UNIQUE KEY uq_grupo_estabelecimento (id_grupo, id_loja),

    FOREIGN KEY (id_loja)
        REFERENCES estabelecimentos(id_loja)
        ON DELETE CASCADE
);

CREATE TABLE adicionais (
    id_adicional BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    id_grupo BIGINT UNSIGNED NOT NULL,

    nome VARCHAR(120) NOT NULL,
    acrescimo_preco DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    disponivel BOOLEAN NOT NULL DEFAULT TRUE,

    tipo ENUM('unico', 'multiplo') NOT NULL DEFAULT 'unico',
    numero_maximo INT UNSIGNED NULL,

    CHECK (acrescimo_preco >= 0),

    CHECK (
        (tipo = 'unico' AND numero_maximo IS NULL)
        OR
        (tipo = 'multiplo' AND numero_maximo IS NOT NULL AND numero_maximo >= 2)
    ),

    FOREIGN KEY (id_grupo)
        REFERENCES grupos_adicionais(id_grupo)
        ON DELETE CASCADE
);


CREATE TABLE produtos_grupos_adicionais (
    id_produto BIGINT UNSIGNED NOT NULL,
    id_grupo BIGINT UNSIGNED NOT NULL,
    id_loja BIGINT UNSIGNED NOT NULL,

    PRIMARY KEY (id_produto, id_grupo),

    FOREIGN KEY (id_produto, id_loja)
        REFERENCES produtos(id_produto, id_loja)
        ON DELETE CASCADE,

    FOREIGN KEY (id_grupo, id_loja)
        REFERENCES grupos_adicionais(id_grupo, id_loja)
        ON DELETE CASCADE
);



CREATE TABLE enderecos_usuarios (
    id_endereco BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    id_usu BIGINT UNSIGNED NOT NULL,

    apelido VARCHAR(60),
    cep VARCHAR(9),
    logradouro VARCHAR(160) NOT NULL,
    numero VARCHAR(20),
    complemento VARCHAR(100),
    bairro VARCHAR(100),
    cidade VARCHAR(100) NOT NULL,
    estado CHAR(2) NOT NULL,
    principal BOOLEAN NOT NULL DEFAULT FALSE,

    FOREIGN KEY (id_usu)
        REFERENCES usuarios(id_usu)
        ON DELETE CASCADE
);

CREATE TABLE formas_pagamento (
    id_forma_pagamento BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    id_loja BIGINT UNSIGNED NOT NULL,

    nome VARCHAR(100) NOT NULL,
    tipo ENUM('pix', 'credito', 'debito', 'dinheiro', 'outro') NOT NULL,
    ativo BOOLEAN NOT NULL DEFAULT TRUE,

    criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    atualizado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    FOREIGN KEY (id_loja)
        REFERENCES estabelecimentos(id_loja)
        ON DELETE CASCADE
);

CREATE TABLE pedidos (
    id_pedido BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    id_loja BIGINT UNSIGNED NOT NULL,
    id_usu BIGINT UNSIGNED NULL,

    numero_pedido VARCHAR(30) NOT NULL,
    nome_cliente VARCHAR(120) NOT NULL,
    celular_cliente VARCHAR(20),

    origem ENUM(
        'cardapio',
        'balcao',
        'administrativo',
        'integracao'
    ) NOT NULL DEFAULT 'cardapio',

    situacao ENUM(
        'pendente',
        'confirmado',
        'preparando',
        'pronto',
        'em_entrega',
        'concluido',
        'cancelado'
    ) NOT NULL DEFAULT 'pendente',

    modalidade ENUM(
        'retirada',
        'entrega',
        'consumo_local'
    ) NOT NULL DEFAULT 'retirada',

    preferencia_pagamento ENUM(
        'dinheiro',
        'pix',
        'credito',
        'debito',
        'outro'
    ) NULL,

    observacoes TEXT,
    agendado_para DATETIME NULL,

    subtotal DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    taxa_entrega DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    desconto DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    total DECIMAL(10,2) NOT NULL DEFAULT 0.00,

    criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    atualizado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    UNIQUE KEY uq_numero_pedido (id_loja, numero_pedido),
    UNIQUE KEY uq_pedido_estabelecimento (id_pedido, id_loja),

    CHECK (
        subtotal >= 0
        AND taxa_entrega >= 0
        AND desconto >= 0
        AND total >= 0
    ),

    FOREIGN KEY (id_loja)
        REFERENCES estabelecimentos(id_loja),

    FOREIGN KEY (id_usu)
        REFERENCES usuarios(id_usu)
        ON DELETE SET NULL
);


CREATE TABLE pagamentos (
    id_pagamento BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    id_pedido BIGINT UNSIGNED NOT NULL,
    id_forma_pagamento BIGINT UNSIGNED NULL,

    valor DECIMAL(10,2) NOT NULL,

    situacao ENUM(
        'pendente',
        'aprovado',
        'recusado',
        'cancelado',
        'estornado'
    ) NOT NULL DEFAULT 'pendente',

    referencia_transacao VARCHAR(190),
    pago_em DATETIME NULL,

    criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (id_pedido)
        REFERENCES pedidos(id_pedido),

    FOREIGN KEY (id_forma_pagamento)
        REFERENCES formas_pagamento(id_forma_pagamento)
        ON DELETE SET NULL
);



CREATE TABLE itens_pedido (
    id_item_pedido BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    id_pedido BIGINT UNSIGNED NOT NULL,
    id_produto BIGINT UNSIGNED NULL,

    nome_produto VARCHAR(160) NOT NULL,
    quantidade INT UNSIGNED NOT NULL,
    preco_unitario DECIMAL(10,2) NOT NULL,
    total_item DECIMAL(10,2) NOT NULL,
    observacoes VARCHAR(500),

    CHECK (
        quantidade > 0
        AND preco_unitario >= 0
        AND total_item >= 0
    ),

    FOREIGN KEY (id_pedido)
        REFERENCES pedidos(id_pedido)
        ON DELETE CASCADE,

    FOREIGN KEY (id_produto)
        REFERENCES produtos(id_produto)
        ON DELETE SET NULL
);


CREATE TABLE adicionais_item_pedido (
    id_adicional_item BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    id_item_pedido BIGINT UNSIGNED NOT NULL,
    id_adicional BIGINT UNSIGNED NULL,

    nome_adicional VARCHAR(120) NOT NULL,
    quantidade INT UNSIGNED NOT NULL DEFAULT 1,
    acrescimo_unitario DECIMAL(10,2) NOT NULL,

    CHECK (
        quantidade > 0
        AND acrescimo_unitario >= 0
    ),

    FOREIGN KEY (id_item_pedido)
        REFERENCES itens_pedido(id_item_pedido)
        ON DELETE CASCADE,

    FOREIGN KEY (id_adicional)
        REFERENCES adicionais(id_adicional)
        ON DELETE SET NULL
);

CREATE TABLE historico_situacoes_pedido (
    id_historico BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    id_pedido BIGINT UNSIGNED NOT NULL,
    id_usu BIGINT UNSIGNED NULL,

    situacao_anterior ENUM(
        'pendente',
        'confirmado',
        'preparando',
        'pronto',
        'em_entrega',
        'concluido',
        'cancelado'
    ) NULL,

    situacao_nova ENUM(
        'pendente',
        'confirmado',
        'preparando',
        'pronto',
        'em_entrega',
        'concluido',
        'cancelado'
    ) NOT NULL,

    observacao VARCHAR(500),

    criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (id_pedido)
        REFERENCES pedidos(id_pedido)
        ON DELETE CASCADE,

    FOREIGN KEY (id_usu)
        REFERENCES usuarios(id_usu)
        ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS avaliacoes (
    id_avaliacao BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    id_loja BIGINT UNSIGNED NOT NULL,
    id_usu BIGINT UNSIGNED NOT NULL,
    id_pedido BIGINT UNSIGNED NOT NULL,
    nota TINYINT UNSIGNED NOT NULL,
    classificacao ENUM('positiva', 'negativa') NOT NULL,
    comentario TEXT NULL,
    resposta TEXT NULL,
    respondido_em DATETIME NULL,
    criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CHECK (nota BETWEEN 1 AND 5),

    UNIQUE KEY uq_avaliacao_pedido (id_pedido),
    INDEX idx_avaliacoes_loja (id_loja),

    FOREIGN KEY (id_pedido, id_loja)
        REFERENCES pedidos(id_pedido, id_loja),

    FOREIGN KEY (id_usu)
        REFERENCES usuarios(id_usu)
);


CREATE TABLE horarios_funcionamento (
    id_horario BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    id_loja BIGINT UNSIGNED NOT NULL,
    dia_semana TINYINT UNSIGNED NOT NULL,
    aberto BOOLEAN NOT NULL DEFAULT TRUE,
    horario_abertura TIME NULL,
    horario_fechamento TIME NULL,

    CHECK (dia_semana BETWEEN 0 AND 6),

    UNIQUE KEY uq_horario_loja_dia (id_loja, dia_semana),

    FOREIGN KEY (id_loja)
        REFERENCES estabelecimentos(id_loja)
        ON DELETE CASCADE
);

CREATE TABLE imagens_estabelecimentos (
 id_imagem CHAR(48) PRIMARY KEY,
 id_loja BIGINT UNSIGNED NOT NULL,
 tipo ENUM('logo','capa') NOT NULL,
 mime ENUM('image/png','image/jpeg','image/webp') NOT NULL,
 conteudo MEDIUMBLOB NOT NULL,
 criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY (id_loja) REFERENCES estabelecimentos(id_loja) ON DELETE CASCADE
);

/* ================== Não testado e não Implementado ainda ==================*/



CREATE TABLE recuperacao_senha (
    id_recu int(11) NOT NULL AUTO_INCREMENT,
    id_usu BIGINT UNSIGNED NOT NULL,
    codigo varchar(10) NOT NULL,
    expira_em datetime NOT NULL,
    usado tinyint(4) DEFAULT 0,
    criado_em timestamp NOT NULL DEFAULT current_timestamp(),
    PRIMARY KEY (`id_recu`),
    KEY `id_usu` (`id_usu`),
    CONSTRAINT `recuperacao_senha_ibfk_1` FOREIGN KEY (`id_usu`) REFERENCES `usuarios` (`id_usu`)
);


