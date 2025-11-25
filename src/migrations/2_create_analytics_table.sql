-- Создаем таблицу transfers в базе данных NA_KOLENKE_CHAIN
CREATE TABLE IF NOT EXISTS NA_KOLENKE_CHAIN.transfers (
    contract_address String,
    transfer_type    String,
    block_number     UInt64,
    timestamp        DateTime64(3, "UTC"),
    tx_hash          String,
    from             String,
    to               String,
    value            Float64,
    symbol           String,
    gas_used         UInt64,
    gas_price        UInt64,
    fee_eth          Float64
)
ENGINE = MergeTree()
PARTITION BY toYYYYMMDD(timestamp)
ORDER BY (contract_address, block_number, tx_hash);

-- Создаем буферную таблицу transfers_buffer в базе данных NA_KOLENKE_CHAIN
CREATE TABLE IF NOT EXISTS NA_KOLENKE_CHAIN.transfers_buffer
AS NA_KOLENKE_CHAIN.transfers
ENGINE = Buffer(
    NA_KOLENKE_CHAIN,         -- база данных
    transfers,                -- основная таблица
    16,                       -- max_parts
    10,                       -- min_time (сек) перед сбросом
    60,                       -- max_time (сек) перед сбросом
    10000,                    -- min_rows
    100000,                   -- max_rows
    0,                        -- min_bytes
    1000000                   -- max_bytes
);
