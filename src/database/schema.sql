-- Product catalog and tender history for BM Médicale.
--
-- Money is stored as INTEGER millimes (1 dinar = 1000 millimes) so totals
-- never suffer floating-point rounding.

PRAGMA foreign_keys = ON;

CREATE TABLE brands (
    id   INTEGER PRIMARY KEY,
    name TEXT NOT NULL UNIQUE
);

CREATE TABLE products (
    id                     INTEGER PRIMARY KEY,
    key                    TEXT NOT NULL UNIQUE,  -- stable slug from the seed file
    designation            TEXT NOT NULL,         -- wording as offered, usually French
    category               TEXT NOT NULL,
    -- Canonical English product type. A tender item can only match a
    -- product of the same type, which handles synonyms like Ambu = BAVU.
    product_type           TEXT NOT NULL,
    brand_id               INTEGER REFERENCES brands (id),
    manufacturer_reference TEXT,
    origin_country         TEXT,                  -- ISO 3166-1 alpha-2, e.g. TN
    packaging_unit         TEXT CHECK (packaging_unit IN ('unit', 'box', 'bag', 'can')),
    units_per_package      INTEGER CHECK (units_per_package > 0),
    description            TEXT,
    review_notes           TEXT                   -- open questions about the source data
);

-- One row per technical characteristic. The value columns mirror the
-- TechnicalRequirement schema used by the extractor, so a requirement and
-- a product attribute with the same name can be compared directly.
CREATE TABLE product_attributes (
    id         INTEGER PRIMARY KEY,
    product_id INTEGER NOT NULL REFERENCES products (id) ON DELETE CASCADE,
    name       TEXT NOT NULL,                     -- snake_case, e.g. needle_gauge
    value_type TEXT NOT NULL CHECK (value_type IN ('number', 'range', 'boolean', 'text')),
    value_num  REAL,
    min_value  REAL,
    max_value  REAL,
    value_bool INTEGER CHECK (value_bool IN (0, 1)),
    value_text TEXT,
    unit       TEXT,
    -- Where the value comes from: parsed from the product name, stated in
    -- the tender we declared compliance with, read from a datasheet, or
    -- confirmed by the owner in the matching page.
    source     TEXT NOT NULL CHECK (source IN ('designation', 'tender_spec', 'datasheet', 'owner')),
    CHECK (
        (value_type = 'number'  AND value_num IS NOT NULL)
     OR (value_type = 'range'   AND min_value IS NOT NULL AND max_value IS NOT NULL
                                AND min_value <= max_value)
     OR (value_type = 'boolean' AND value_bool IS NOT NULL)
     OR (value_type = 'text'    AND value_text IS NOT NULL)
    ),
    UNIQUE (product_id, name, source)
);

CREATE TABLE buyers (
    id   INTEGER PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    city TEXT
);

CREATE TABLE tenders (
    id                             INTEGER PRIMARY KEY,
    key                            TEXT NOT NULL UNIQUE,
    buyer_id                       INTEGER NOT NULL REFERENCES buyers (id),
    reference                      TEXT NOT NULL,
    title                          TEXT NOT NULL,  -- original wording, often Arabic
    submission_deadline            TEXT,           -- ISO 8601 local time
    provisional_guarantee_millimes INTEGER CHECK (provisional_guarantee_millimes >= 0),
    source_document                TEXT,
    UNIQUE (buyer_id, reference)
);

CREATE TABLE tender_items (
    id          INTEGER PRIMARY KEY,
    tender_id   INTEGER NOT NULL REFERENCES tenders (id) ON DELETE CASCADE,
    item_number INTEGER NOT NULL,
    designation TEXT NOT NULL,                     -- wording as written in the tender
    unit        TEXT,
    quantity    INTEGER NOT NULL CHECK (quantity > 0),
    UNIQUE (tender_id, item_number)
);

CREATE TABLE offers (
    id                          INTEGER PRIMARY KEY,
    tender_id                   INTEGER NOT NULL REFERENCES tenders (id) ON DELETE CASCADE,
    bidder                      TEXT NOT NULL,
    signed_on                   TEXT,
    -- Totals exactly as written in the bid, kept to verify the arithmetic.
    declared_total_ht_millimes  INTEGER,
    declared_total_vat_millimes INTEGER,
    declared_total_ttc_millimes INTEGER,
    UNIQUE (tender_id, bidder)
);

CREATE TABLE offer_lines (
    id                             INTEGER PRIMARY KEY,
    offer_id                       INTEGER NOT NULL REFERENCES offers (id) ON DELETE CASCADE,
    tender_item_id                 INTEGER NOT NULL REFERENCES tender_items (id),
    product_id                     INTEGER NOT NULL REFERENCES products (id),
    unit_price_ht_millimes         INTEGER NOT NULL CHECK (unit_price_ht_millimes >= 0),
    vat_rate                       INTEGER NOT NULL CHECK (vat_rate BETWEEN 0 AND 100),
    declared_unit_price_ttc_millimes INTEGER,
    declared_line_total_ttc_millimes INTEGER,
    source_page                    INTEGER,
    review_notes                   TEXT,
    UNIQUE (offer_id, tender_item_id)
);

-- Offer lines with computed prices. VAT-inclusive unit prices are rounded
-- to the millime first and then multiplied, as the bids themselves do.
CREATE VIEW v_offer_lines AS
SELECT
    t.key                                         AS tender_key,
    b.name                                        AS buyer,
    ti.item_number,
    ti.quantity,
    p.key                                         AS product_key,
    p.designation,
    p.product_type,
    br.name                                       AS brand,
    p.origin_country,
    ol.unit_price_ht_millimes,
    ol.vat_rate,
    CAST(ROUND(ol.unit_price_ht_millimes * (100 + ol.vat_rate) / 100.0) AS INTEGER)
                                                  AS unit_price_ttc_millimes,
    ti.quantity * ol.unit_price_ht_millimes       AS line_total_ht_millimes,
    ti.quantity * CAST(ROUND(ol.unit_price_ht_millimes * (100 + ol.vat_rate) / 100.0) AS INTEGER)
                                                  AS line_total_ttc_millimes,
    ol.declared_unit_price_ttc_millimes,
    ol.declared_line_total_ttc_millimes
FROM offer_lines ol
JOIN offers o        ON o.id = ol.offer_id
JOIN tenders t       ON t.id = o.tender_id
JOIN buyers b        ON b.id = t.buyer_id
JOIN tender_items ti ON ti.id = ol.tender_item_id
JOIN products p      ON p.id = ol.product_id
LEFT JOIN brands br  ON br.id = p.brand_id;
