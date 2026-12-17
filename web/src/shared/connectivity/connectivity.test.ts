import { describe, expect, it, afterEach } from "vitest";

import { connectivityManager } from "@/shared/connectivity/connectivity";

afterEach(() => {
  // Restore to online so tests don't leak offline state into each other.
  window.dispatchEvent(new Event("online"));
});

describe("connectivityManager", () => {
  it("reflects window online/offline events (no init() needed)", () => {
    window.dispatchEvent(new Event("offline"));
    expect(connectivityManager.isOnline()).toBe(false);
    expect(connectivityManager.getState()).toBe("offline");

    window.dispatchEvent(new Event("online"));
    expect(connectivityManager.isOnline()).toBe(true);
    expect(connectivityManager.getState()).toBe("online");
  });

  it("drives both subscribe(state) and onChange(online) from one event", () => {
    const states: string[] = [];
    const flags: boolean[] = [];
    const offState = connectivityManager.subscribe((s) => states.push(s));
    const offFlag = connectivityManager.onChange((o) => flags.push(o));

    window.dispatchEvent(new Event("offline"));
    window.dispatchEvent(new Event("online"));

    expect(states).toEqual(["offline", "online"]);
    expect(flags).toEqual([false, true]);

    offState();
    offFlag();
  });

  it("does not re-notify when state is unchanged", () => {
    let calls = 0;
    const off = connectivityManager.onChange(() => {
      calls += 1;
    });
    window.dispatchEvent(new Event("online")); // already online
    expect(calls).toBe(0);
    off();
  });
});
