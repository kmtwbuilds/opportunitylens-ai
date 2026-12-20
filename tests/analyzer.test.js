import test from "node:test";
import assert from "node:assert";
import { reason } from "../src/analyzer.js";
const now = new Date("2026-12-20T00:00:00Z");
test("expired is NO-GO", () => assert.equal(reason("Deadline December 1, 2026. $100 worldwide. AI allowed.", now).verdict, "NO-GO"));
test("clean is GO", () => assert.equal(reason("Deadline 2027-06-01. Pay $400 USDT worldwide. AI-assisted allowed.", now).verdict, "GO"));
test("hidden cost is HOLD", () => assert.equal(reason("Deadline March 1, 2027. $100 USDC worldwide. Deposit bond required. AI allowed.", now).verdict, "HOLD"));
