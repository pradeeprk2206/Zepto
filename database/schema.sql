-- Zippto Night Owl Analytical Database Schema (PostgreSQL / SQLite compatible)

CREATE TABLE IF NOT EXISTS customers (
    customer_id VARCHAR(32) PRIMARY KEY,
    city VARCHAR(32) NOT NULL,
    signup_date DATE NOT NULL
);

CREATE TABLE IF NOT EXISTS stores (
    store_id VARCHAR(32) PRIMARY KEY,
    city VARCHAR(32) NOT NULL,
    night_enabled BOOLEAN NOT NULL
);

CREATE TABLE IF NOT EXISTS riders (
    rider_id VARCHAR(32) PRIMARY KEY,
    city VARCHAR(32) NOT NULL
);

CREATE TABLE IF NOT EXISTS experiment_assignment (
    customer_id VARCHAR(32) PRIMARY KEY REFERENCES customers(customer_id),
    experiment_group VARCHAR(32) NOT NULL,
    assigned_at DATE NOT NULL
);

CREATE TABLE IF NOT EXISTS cost_rider_by_hour (
    hour INTEGER PRIMARY KEY,
    rider_cost_per_order NUMERIC(10, 2) NOT NULL
);

CREATE TABLE IF NOT EXISTS store_nights (
    store_id VARCHAR(32) NOT NULL REFERENCES stores(store_id),
    city VARCHAR(32) NOT NULL,
    date_ist DATE NOT NULL,
    fixed_store_cost NUMERIC(10, 2) NOT NULL,
    store_night_orders INTEGER NOT NULL DEFAULT 0,
    allocated_cost_per_order NUMERIC(10, 4) NOT NULL DEFAULT 0,
    PRIMARY KEY (store_id, date_ist)
);

CREATE TABLE IF NOT EXISTS orders_clean (
    order_id VARCHAR(32) PRIMARY KEY,
    customer_id VARCHAR(32) NOT NULL REFERENCES customers(customer_id),
    store_id VARCHAR(32) NOT NULL REFERENCES stores(store_id),
    rider_id VARCHAR(32) NOT NULL REFERENCES riders(rider_id),
    city VARCHAR(32) NOT NULL,
    created_at_ist TIMESTAMP NOT NULL,
    date_ist DATE NOT NULL,
    hour_ist INTEGER NOT NULL,
    day_of_week VARCHAR(16) NOT NULL,
    day_of_week_num INTEGER NOT NULL,
    week_num INTEGER NOT NULL,
    is_night INTEGER NOT NULL,
    since_launch INTEGER NOT NULL,
    source_system VARCHAR(32) NOT NULL,
    was_utc INTEGER NOT NULL,
    status VARCHAR(16) NOT NULL,
    gmv NUMERIC(12, 2) NOT NULL,
    discount NUMERIC(12, 2) NOT NULL,
    delivery_fee NUMERIC(12, 2) NOT NULL,
    promo_code VARCHAR(32),
    promised_minutes INTEGER NOT NULL,
    delivered_minutes NUMERIC(10, 2) NOT NULL,
    on_time INTEGER NOT NULL,
    refund_gmv NUMERIC(12, 2) NOT NULL DEFAULT 0,
    net_gmv NUMERIC(12, 2) NOT NULL,
    net_revenue NUMERIC(12, 2) NOT NULL,
    rider_cost NUMERIC(10, 2) NOT NULL,
    packaging_cost NUMERIC(10, 2) NOT NULL,
    night_store_cost NUMERIC(10, 4) NOT NULL DEFAULT 0,
    total_cost NUMERIC(12, 4) NOT NULL,
    contribution_margin NUMERIC(12, 4) NOT NULL,
    experiment_group VARCHAR(32)
);

CREATE TABLE IF NOT EXISTS refunds_clean (
    order_id VARCHAR(32) PRIMARY KEY,
    parent_order_id VARCHAR(32) NOT NULL REFERENCES orders_clean(order_id),
    customer_id VARCHAR(32) NOT NULL,
    store_id VARCHAR(32) NOT NULL,
    city VARCHAR(32) NOT NULL,
    source_system VARCHAR(32) NOT NULL,
    refund_gmv NUMERIC(12, 2) NOT NULL,
    created_at_ist TIMESTAMP NOT NULL
);

CREATE TABLE IF NOT EXISTS orders_raw_summary (
    raw_rows INTEGER NOT NULL,
    utc_raw_rows INTEGER NOT NULL,
    city_variant_rows INTEGER NOT NULL,
    duplicate_rows_removed INTEGER NOT NULL,
    test_orders_excluded INTEGER NOT NULL,
    cancelled_orders_excluded INTEGER NOT NULL,
    refund_rows_linked INTEGER NOT NULL,
    delivered_orders_clean INTEGER NOT NULL
);
