-- M4 Experiment ITT User-Level Analysis
SELECT
    e.experiment_group,
    COUNT(DISTINCT e.customer_id) AS assigned_users,
    COUNT(DISTINCT o.customer_id) AS converting_users,
    COUNT(o.order_id) AS night_orders,
    ROUND(100.0 * COUNT(DISTINCT o.customer_id) / COUNT(DISTINCT e.customer_id), 2) AS conversion_rate_pct,
    ROUND(1.0 * COUNT(o.order_id) / COUNT(DISTINCT e.customer_id), 4) AS orders_per_user,
    ROUND(AVG(o.gmv), 2) AS avg_order_value,
    ROUND(COALESCE(SUM(o.contribution_margin), 0) / COUNT(DISTINCT e.customer_id), 2) AS cm_per_user
FROM experiment_assignment e
LEFT JOIN orders_clean o
  ON e.customer_id = o.customer_id
 AND o.since_launch = 1
 AND o.is_night = 1
GROUP BY e.experiment_group;
