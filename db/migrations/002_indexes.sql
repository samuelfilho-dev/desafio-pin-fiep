-- 002_indexes.sql
-- Índices coerentes com os filtros da Visão geral e da Cadeia produtiva (RFC 0003).
-- Igualdade antes de intervalo: (flow, state) antes de year.
-- INCLUDE permite index-only scan nas agregações.

-- Filtro principal: fluxo + intervalo de anos (sem UF)
CREATE INDEX idx_ft_flow_year
  ON foreign_trade (flow, year)
  INCLUDE (month, state, sector_id, cnpj, fob_value_usd);

-- Com filtro de UF
CREATE INDEX idx_ft_flow_state_year
  ON foreign_trade (flow, state, year)
  INCLUDE (month, sector_id, cnpj, fob_value_usd);

-- Filtro cruzado por setor na série mensal
CREATE INDEX idx_ft_flow_sector_year
  ON foreign_trade (flow, sector_id, year)
  INCLUDE (month, state, cnpj, fob_value_usd);

-- Chaves estrangeiras usadas em joins e contagens
CREATE INDEX idx_companies_sector ON companies (sector_id);
CREATE INDEX idx_ft_cnpj          ON foreign_trade (cnpj);
CREATE INDEX idx_sc_destination   ON supply_chain (destination_sector_id);
-- supply_chain (origin_sector_id, ...) já é coberto pela chave primária.