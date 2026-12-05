-- 001_schema.sql
-- Modelo relacional do PIN (RFC 0003).
-- Nomes em inglês; o mapeamento dos campos dos JSONs é feito em scripts/seed.ts (RFC 0004).

CREATE TABLE sectors (
  id          VARCHAR(8)  PRIMARY KEY,            -- 'S07'
  name        TEXT        NOT NULL,
  group_name  TEXT        NOT NULL
);

CREATE TABLE companies (
  cnpj        CHAR(14)    PRIMARY KEY,            -- somente dígitos; sem validação de dígito verificador
  legal_name  TEXT        NOT NULL,
  state       CHAR(2)     NOT NULL,               -- UF
  sector_id   VARCHAR(8)  NOT NULL REFERENCES sectors (id),
  size        TEXT        NOT NULL                -- porte
);

CREATE TABLE foreign_trade (
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  year             SMALLINT      NOT NULL,
  month            SMALLINT      NOT NULL CHECK (month BETWEEN 1 AND 12),
  cnpj             CHAR(14)      NOT NULL REFERENCES companies (cnpj),
  state            CHAR(2)       NOT NULL,        -- repetido da empresa, para agregar sem JOIN
  sector_id        VARCHAR(8)    NOT NULL REFERENCES sectors (id),
  partner_country  TEXT          NOT NULL,
  flow             VARCHAR(10)   NOT NULL CHECK (flow IN ('export', 'import')),
  fob_value_usd    NUMERIC(18,2) NOT NULL CHECK (fob_value_usd >= 0),
  weight_kg        NUMERIC(18,3) NOT NULL CHECK (weight_kg >= 0)
);

CREATE TABLE supply_chain (
  origin_sector_id       VARCHAR(8)   NOT NULL REFERENCES sectors (id),
  destination_sector_id  VARCHAR(8)   NOT NULL REFERENCES sectors (id),
  intensity              NUMERIC(4,3) NOT NULL CHECK (intensity BETWEEN 0 AND 1),
  PRIMARY KEY (origin_sector_id, destination_sector_id)
);