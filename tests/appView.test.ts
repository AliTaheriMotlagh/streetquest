import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { activeTab, APP_TABS, layerShown, parseView } from "@/lib/appView";

describe("the app's tabs and screens", () => {
  it("opens Search unless the Map was chosen (the old game view and nothing saved open Search)", () => {
    assert.equal(parseView("map"), "map");
    assert.equal(parseView("list"), "list");
    assert.equal(parseView("game"), "list");
    assert.equal(parseView(null), "list");
    assert.equal(parseView("shop"), "list");
  });
  it("has five tabs, ＋ Post in the middle", () => {
    assert.deepEqual(APP_TABS.map((v) => v.key), ["find", "map", "post", "3d", "me"]);
  });
  it("lights the open sheet's tab, then the 3D city, then the screen", () => {
    assert.equal(activeTab("list", {}), "find");
    assert.equal(activeTab("map", {}), "map");
    assert.equal(activeTab("map", { drive: true }), "3d");
    assert.equal(activeTab("list", { post: true, drive: true }), "post");
    assert.equal(activeTab("map", { me: true }), "me");
  });
  it("never shows the old game's layers; stores, places and real businesses stay", () => {
    for (const l of ["money", "jobs", "players"]) assert.equal(layerShown(l), false, l);
    for (const l of ["places", "torob", "biz", "divar"]) assert.equal(layerShown(l), true, l);
  });
});
