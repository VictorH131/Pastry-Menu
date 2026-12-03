import type {
    RowDataPacket,
    ResultSetHeader
} from 'mysql2';

import { banco } from '../config/database.js';

export interface Produto extends RowDataPacket {
    id_produto: number;
    id_loja: number;
    id_categoria: number | null;
    nome: string;
    descricao: string | null;
    preco_base: string;
    caminho_imagem: string | null;
    disponivel: boolean;
    adicionais: boolean;
}

export class ProductDAO {

    // Lista os produtos de um estabelecimento
    public async listar(
        estabelecimentoId: number
    ): Promise<Produto[]> {

        const [produtos] = await banco.execute<Produto[]>(
            `SELECT
                id_produto,
                id_loja,
                id_categoria,
                nome,
                descricao,
                preco_base,
                caminho_imagem,
                disponivel,
                adicionais
             FROM produtos
             WHERE id_loja = ?
             ORDER BY nome`,
            [estabelecimentoId]
        );

        return produtos;
    }

    // Busca um produto pelo ID e estabelecimento
    public async buscar(
        id: number,
        estabelecimentoId: number
    ): Promise<Produto | null> {

        const [produtos] = await banco.execute<Produto[]>(
            `SELECT
                id_produto,
                id_loja,
                id_categoria,
                nome,
                descricao,
                preco_base,
                caminho_imagem,
                disponivel,
                adicionais
             FROM produtos
             WHERE id_produto = ?
               AND id_loja = ?
             LIMIT 1`,
            [id, estabelecimentoId]
        );

        return produtos[0] ?? null;
    }

    // Cadastra um produto
    public async criar(
        estabelecimentoId: number,
        nome: string,
        preco: string
    ): Promise<number> {

        const [resultado] =
            await banco.execute<ResultSetHeader>(
                `INSERT INTO produtos (
                    id_loja,
                    nome,
                    preco_base
                 )
                 VALUES (?, ?, ?)`,
                [
                    estabelecimentoId,
                    nome,
                    preco
                ]
            );

        return resultado.insertId;
    }

    // Exclui um produto do estabelecimento
    public async excluir(
        id: number,
        estabelecimentoId: number
    ): Promise<boolean> {

        const [resultado] =
            await banco.execute<ResultSetHeader>(
                `DELETE FROM produtos
                 WHERE id_produto = ?
                   AND id_loja = ?`,
                [id, estabelecimentoId]
            );

        return resultado.affectedRows > 0;
    }
}