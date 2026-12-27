-- M2 Unit Economics & Night Profitability SQL
-- Order-level formula: CM_i = NR_i - R_i - P_i - S_i
-- Where NR_i = 0.22 * (GMV_i - discount_i) + delivery_fee_i

SELECT
    city,
    hour_ist,
    COUNT(*) AS night_orders,
    ROUND(SUM(gmv), 2) AS night_gmv,
    ROUND(SUM(net_revenue), 2) AS net_revenue,
    ROUND(SUM(rider_cost), 2) AS rider_cost,
    ROUND(SUM(packaging_cost), 2) AS packaging_cost,
    ROUND(SUM(night_store_cost), 2) AS store_cost,
    ROUND(SUM(contribution_margin), 2) AS total_cm,
    ROUND(AVG(contribution_margin), 2) AS cm_per_order
FROM orders_clean
WHERE since_launch = 1 AND is_night = 1
GROUP BY city, hour_ist
ORDER BY city, hour_ist;
