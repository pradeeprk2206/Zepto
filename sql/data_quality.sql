-- M1 Data Quality Audit Queries
SELECT
    raw_rows,
    utc_raw_rows,
    city_variant_rows,
    duplicate_rows_removed,
    test_orders_excluded,
    cancelled_orders_excluded,
    refund_rows_linked,
    delivered_orders_clean
FROM orders_raw_summary;

-- Verify zero duplicate order_ids remain
SELECT COUNT(*) - COUNT(DISTINCT order_id) AS remaining_duplicates
FROM orders_clean;

-- Verify canonical city names (only 4 cities)
SELECT city, COUNT(*) AS delivered_orders
FROM orders_clean
GROUP BY city
ORDER BY delivered_orders DESC;
