-- PREVIEW database only: remove the orders left behind by the automatic check.
DELETE FROM payments WHERE request_id IN (SELECT id FROM requests WHERE area LIKE 'Smoke test%');
DELETE FROM order_extra WHERE request_id IN (SELECT id FROM requests WHERE area LIKE 'Smoke test%');
DELETE FROM seen WHERE request_id IN (SELECT id FROM requests WHERE area LIKE 'Smoke test%');
DELETE FROM declines WHERE request_id IN (SELECT id FROM requests WHERE area LIKE 'Smoke test%');
DELETE FROM requests WHERE area LIKE 'Smoke test%';
DELETE FROM attempts;
