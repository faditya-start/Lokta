-- New anomaly kinds reported by couriers (own migration: a new enum value cannot be used
-- in the same transaction that adds it).
alter type public.anomaly_type add value if not exists 'compartment_broken';
alter type public.anomaly_type add value if not exists 'parcel_too_big';
