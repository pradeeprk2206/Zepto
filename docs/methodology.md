# Zippto Night Owl – Analytical Methodology

1. **Timezone Standardization**: `legacy_pos` records stamped in UTC (`Z`) are converted to `Asia/Kolkata` (+05:30) before classifying Night (`00:00–03:59 IST`) vs Day (`04:00–23:59 IST`) and Post-Launch (`>= 2026-09-28 00:00 IST`).
2. **Deduplication & Test Filtering**: Deduplicated on canonical `order_id` after timestamp/city normalization (`3,702` duplicate rows removed). Synthetic QA orders (`is_test = True`, `900` orders) are excluded.
3. **Refund Attribution**: `REFUNDED` rows (`-R` suffix) are timestamped +6 hours after the parent order. We strip `-R` to link every refund directly to its parent `DELIVERED` order so night vs day refund rates are attributed accurately.
4. **Order-Level Unit Economics**: `CM_i = 0.22 * (GMV_i - discount_i) + delivery_fee_i - rider_cost_h - 7.0 - store_night_cost_alloc`. All 896 post-launch store-nights (`16 night-enabled stores × 56 nights × ₹2,300`) are included.
5. **Experiment ITT**: Evaluated at the `customer_id` level across all `42,000` assigned users (including zero-order users), with two-proportion z-tests, Welch t-tests, 95% confidence intervals, and pre-launch randomization balance checks.
