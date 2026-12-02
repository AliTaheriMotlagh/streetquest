// Deliveries and rides pay in toman at the handover (lib/jobPay.ts).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { JOB_MAX_TOMAN, JOB_MIN_TOMAN, currencyOfJob, suggestDeliveryToman, suggestRideToman } from "../src/lib/jobPay";

const A = { lat: 35.7, lng: 51.4 };
const B = { lat: 35.79, lng: 51.4 }; // ~10 km north

describe("job pay", () => {
  it("old requests are coins, new ones toman", () => {
    assert.equal(currencyOfJob(null), "coins");
    assert.equal(currencyOfJob("coins"), "coins");
    assert.equal(currencyOfJob("toman"), "toman");
  });
  it("suggests a fare that grows with the distance, rounded to 5,000", () => {
    const near = suggestRideToman(A, A);
    const far = suggestRideToman(A, B);
    assert.equal(near, 40_000);
    assert.ok(far > near && far % 5_000 === 0, `far ${far}`);
    assert.ok(suggestDeliveryToman(A, B) < far, "a parcel costs less than a ride");
  });
  it("stays within the limits", () => {
    assert.ok(suggestRideToman(A, { lat: 10, lng: 10 }) <= JOB_MAX_TOMAN);
    assert.ok(suggestDeliveryToman(A, A) >= JOB_MIN_TOMAN);
  });
});
