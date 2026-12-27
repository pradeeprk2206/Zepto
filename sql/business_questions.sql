-- M3: All 12 Business Questions (Zippto Night Owl)

-- Q1: Delivered orders after cleaning (all 16 weeks)
SELECT COUNT(*) AS delivered_orders FROM orders_clean;

-- Q2: Net GMV by city since launch
SELECT ROW_NUMBER() OVER (ORDER BY SUM(net_gmv) DESC) AS city_rank,
       city, COUNT(*) AS orders, ROUND(SUM(net_gmv), 2) AS net_gmv
FROM orders_clean WHERE since_launch = 1 GROUP BY city ORDER BY net_gmv DESC;

-- Q3: Night order share since launch (%)
SELECT SUM(CASE WHEN is_night = 1 THEN 1 ELSE 0 END) AS night_orders,
       COUNT(*) AS total_orders,
       ROUND(100.0 * SUM(CASE WHEN is_night = 1 THEN 1 ELSE 0 END) / COUNT(*), 2) AS night_share_pct
FROM orders_clean WHERE since_launch = 1;

-- Q4: AOV night vs day since launch
SELECT CASE WHEN is_night = 1 THEN 'Night' ELSE 'Day' END AS band,
       ROUND(AVG(gmv), 2) AS aov
FROM orders_clean WHERE since_launch = 1 GROUP BY is_night;

-- Q5: On-time % night vs day since launch
SELECT CASE WHEN is_night = 1 THEN 'Night' ELSE 'Day' END AS band,
       ROUND(100.0 * AVG(on_time), 2) AS on_time_pct
FROM orders_clean WHERE since_launch = 1 GROUP BY is_night;

-- Q6: Contribution margin/order night vs day (including 0-order store-nights)
WITH oa AS (
    SELECT is_night, COUNT(*) AS orders, SUM(net_revenue) AS nr, SUM(rider_cost) AS rc, SUM(packaging_cost) AS pc
    FROM orders_clean WHERE since_launch = 1 GROUP BY is_night
), fs AS (SELECT COALESCE(SUM(fixed_store_cost), 0) AS sc FROM store_nights)
SELECT CASE WHEN oa.is_night = 1 THEN 'Night' ELSE 'Day' END AS band,
       ROUND((oa.nr - oa.rc - oa.pc - CASE WHEN oa.is_night = 1 THEN fs.sc ELSE 0 END) / oa.orders, 2) AS cm_per_order
FROM oa CROSS JOIN fs;

-- Q7: Most negative night CM/order city
WITH co AS (
    SELECT city, COUNT(*) AS n, SUM(net_revenue) AS nr, SUM(rider_cost) AS rc, SUM(packaging_cost) AS pc
    FROM orders_clean WHERE since_launch = 1 AND is_night = 1 GROUP BY city
), cs AS (SELECT city, SUM(fixed_store_cost) AS sc FROM store_nights GROUP BY city)
SELECT co.city, ROUND((co.nr - co.rc - co.pc - cs.sc) / co.n, 2) AS cm_per_night_order
FROM co JOIN cs ON co.city = cs.city ORDER BY cm_per_night_order ASC;

-- Q8: Night repeat rate
WITH cn AS (
    SELECT customer_id, COUNT(*) AS cnt FROM orders_clean
    WHERE since_launch = 1 AND is_night = 1 GROUP BY customer_id
)
SELECT ROUND(100.0 * SUM(CASE WHEN cnt >= 2 THEN 1 ELSE 0 END) / COUNT(*), 2) AS repeat_rate_pct FROM cn;

-- Q9: Refund rate night vs day since launch
SELECT CASE WHEN is_night = 1 THEN 'Night' ELSE 'Day' END AS band,
       ROUND(100.0 * ABS(SUM(refund_gmv)) / SUM(gmv), 2) AS refund_rate_pct
FROM orders_clean WHERE since_launch = 1 GROUP BY is_night;

-- Q10: Duplicate rows removed
SELECT duplicate_rows_removed FROM orders_raw_summary;

-- Q11: Raw rows stamped in UTC
SELECT utc_raw_rows FROM orders_raw_summary;

-- Q12: Experiment night orders/assigned user & % lift
SELECT e.experiment_group,
       COUNT(DISTINCT e.customer_id) AS assigned_users,
       COUNT(o.order_id) AS night_orders,
       ROUND(1.0 * COUNT(o.order_id) / COUNT(DISTINCT e.customer_id), 4) AS orders_per_user
FROM experiment_assignment e
LEFT JOIN orders_clean o ON e.customer_id = o.customer_id AND o.since_launch = 1 AND o.is_night = 1
GROUP BY e.experiment_group;
